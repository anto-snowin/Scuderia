from __future__ import annotations

from typing import Any


class ScuderiaError(Exception):
    def __init__(
        self,
        message: str,
        *,
        code: str = "SCUDERIA_ERROR",
        status_code: int = 400,
        retryable: bool = False,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.retryable = retryable
        self.details = details or {}


class NotFoundError(ScuderiaError):
    def __init__(self, resource: str, identifier: str) -> None:
        super().__init__(
            f"{resource} '{identifier}' was not found.",
            code="RESOURCE_NOT_FOUND",
            status_code=404,
            retryable=False,
            details={"resource": resource, "id": identifier},
        )


class ConflictError(ScuderiaError):
    def __init__(self, message: str, *, code: str = "CONFLICT") -> None:
        super().__init__(message, code=code, status_code=409, retryable=False)


class InvalidStateTransitionError(ScuderiaError):
    def __init__(self, entity: str, current: str, target: str) -> None:
        super().__init__(
            f"Cannot transition {entity} from '{current}' to '{target}'.",
            code="INVALID_STATE_TRANSITION",
            status_code=409,
            retryable=False,
            details={"entity": entity, "current": current, "target": target},
        )


class CycleDetectedError(ScuderiaError):
    def __init__(self, message: str = "Workflow dependency graph contains a cycle.") -> None:
        super().__init__(message, code="WORKFLOW_CYCLE_DETECTED", status_code=422, retryable=False)


class ValidationDomainError(ScuderiaError):
    def __init__(self, message: str, *, details: dict[str, Any] | None = None) -> None:
        super().__init__(
            message,
            code="DOMAIN_VALIDATION_ERROR",
            status_code=422,
            retryable=False,
            details=details,
        )


class UnauthorizedError(ScuderiaError):
    def __init__(self, message: str = "Authentication required.") -> None:
        super().__init__(message, code="UNAUTHORIZED", status_code=401, retryable=False)


class ForbiddenError(ScuderiaError):
    def __init__(self, message: str = "Insufficient permissions.") -> None:
        super().__init__(message, code="FORBIDDEN", status_code=403, retryable=False)


class RateLimitedError(ScuderiaError):
    def __init__(self) -> None:
        super().__init__(
            "Rate limit exceeded. Retry shortly.",
            code="RATE_LIMIT_EXCEEDED",
            status_code=429,
            retryable=True,
        )
