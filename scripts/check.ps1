<#!
.SYNOPSIS
    Runs Scuderia static verification across contracts, backend, and frontend.
#>
param(
    [switch]$SkipTests
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $RepoRoot "backend"
$FrontendDir = Join-Path $RepoRoot "frontend"

function Invoke-Step {
    param([string]$Title, [scriptblock]$Command)
    Write-Host "`n==> $Title" -ForegroundColor Cyan
    & $Command
    if ($LASTEXITCODE -ne 0) {
        throw "Step failed: $Title (exit code $LASTEXITCODE)"
    }
}

Invoke-Step "Validate canonical contracts & JSON Schemas" {
    Push-Location $BackendDir
    try {
        uv run python (Join-Path $RepoRoot "scripts\validate_contracts.py")
    }
    finally {
        Pop-Location
    }
}

Invoke-Step "Backend lint (ruff check)" {
    Push-Location $BackendDir
    try {
        uv run ruff check app tests ../contracts/python
    }
    finally {
        Pop-Location
    }
}

Invoke-Step "Backend typecheck (mypy)" {
    Push-Location $BackendDir
    try {
        uv run mypy ../contracts/python/scuderia_contracts
        if (Test-Path "app\__init__.py") {
            uv run mypy app
        }
    }
    finally {
        Pop-Location
    }
}

Invoke-Step "Frontend typecheck (tsc --noEmit)" {
    Push-Location $FrontendDir
    try {
        npm run typecheck
    }
    finally {
        Pop-Location
    }
}

Invoke-Step "Frontend lint (eslint)" {
    Push-Location $FrontendDir
    try {
        npm run lint
    }
    finally {
        Pop-Location
    }
}

if (-not $SkipTests) {
    if (Get-ChildItem -Path (Join-Path $BackendDir "tests") -Filter "test_*.py" -Recurse -ErrorAction SilentlyContinue) {
        Invoke-Step "Backend tests (pytest)" {
            Push-Location $BackendDir
            try {
                uv run pytest
            }
            finally {
                Pop-Location
            }
        }
    }

    if (Get-ChildItem -Path (Join-Path $FrontendDir "src") -Filter "*.test.*" -Recurse -ErrorAction SilentlyContinue) {
        Invoke-Step "Frontend unit tests (vitest)" {
            Push-Location $FrontendDir
            try {
                npm run test
            }
            finally {
                Pop-Location
            }
        }
    }
}

Write-Host "`nAll Scuderia foundation & quality checks passed." -ForegroundColor Green
