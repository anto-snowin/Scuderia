from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends, Header

from app.core.config import Settings, get_settings
from app.core.exceptions import UnauthorizedError

SCRYPT_N = 2**14
SCRYPT_R = 8
SCRYPT_P = 1


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
    )
    return f"scrypt${base64.b64encode(salt).decode()}${base64.b64encode(derived).decode()}"


def verify_password(password: str, stored_hash: str) -> bool:
    parts = stored_hash.split("$")
    if len(parts) != 3 or parts[0] != "scrypt":
        return False
    salt = base64.b64decode(parts[1])
    expected = base64.b64decode(parts[2])
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
    )
    return hmac.compare_digest(derived, expected)


def create_access_token(
    subject: str,
    *,
    role: str = "operator",
    settings: Settings | None = None,
) -> str:
    cfg = settings or get_settings()
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "sub": subject,
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=cfg.access_token_ttl_minutes)).timestamp()),
    }
    return jwt.encode(payload, cfg.secret_key, algorithm="HS256")


def decode_access_token(token: str, *, settings: Settings | None = None) -> dict[str, Any]:
    cfg = settings or get_settings()
    try:
        decoded: dict[str, Any] = jwt.decode(token, cfg.secret_key, algorithms=["HS256"])
        return decoded
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired authentication token.") from exc


@dataclass(frozen=True)
class Principal:
    user_id: str
    role: str
    authenticated: bool


def get_current_principal(
    authorization: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> Principal:
    if not settings.auth_enabled:
        return Principal(user_id="local-dev", role="admin", authenticated=False)

    if not authorization or not authorization.lower().startswith("bearer "):
        raise UnauthorizedError("Bearer token required.")

    token = authorization.split(" ", 1)[1].strip()
    payload = decode_access_token(token, settings=settings)
    sub = str(payload.get("sub", ""))
    if not sub:
        raise UnauthorizedError("Token missing subject claim.")
    return Principal(user_id=sub, role=str(payload.get("role", "operator")), authenticated=True)


def _derive_fernet_key(settings: Settings) -> bytes:
    if settings.credentials_key:
        raw = settings.credentials_key.encode("utf-8")
        if len(raw) == 44:
            return raw
    digest = hashlib.sha256(settings.secret_key.encode("utf-8")).digest()
    return base64.urlsafe_b64encode(digest)


def encrypt_secret(plaintext: str, *, settings: Settings | None = None) -> str:
    cfg = settings or get_settings()
    return Fernet(_derive_fernet_key(cfg)).encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str, *, settings: Settings | None = None) -> str:
    cfg = settings or get_settings()
    try:
        return Fernet(_derive_fernet_key(cfg)).decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise UnauthorizedError("Unable to decrypt stored secret.") from exc


def resolve_credential_ref(credential_ref: str | None) -> str | None:
    """Resolve safe credential references (`env://VAR_NAME`) server-side only."""
    if not credential_ref:
        return None
    if credential_ref.startswith("env://"):
        var_name = credential_ref.removeprefix("env://").strip()
        if var_name:
            return os.environ.get(var_name)
    return None


class SlidingWindowRateLimiter:
    def __init__(self, max_requests_per_minute: int) -> None:
        self._limit = max_requests_per_minute
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str) -> bool:
        if self._limit <= 0:
            return True
        now = time.monotonic()
        cutoff = now - 60.0
        bucket = self._buckets[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= self._limit:
            return False
        bucket.append(now)
        return True
