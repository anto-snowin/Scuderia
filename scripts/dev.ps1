<#!
.SYNOPSIS
    Starts Scuderia local development services (frontend and optional backend runtime).
.EXAMPLE
    .\scripts\dev.ps1 -Mode hybrid
    .\scripts\dev.ps1 -Mode host
#>
param(
    [ValidateSet("hybrid", "runtime", "host")]
    [string]$Mode = "hybrid"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$FrontendDir = Join-Path $RepoRoot "frontend"
$BackendDir = Join-Path $RepoRoot "backend"

Write-Host "Starting Scuderia in '$Mode' execution mode..." -ForegroundColor Cyan

$jobs = @()

try {
    if ($Mode -ne "host") {
        if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
            throw "uv is required to start the backend runtime. Install uv or run in -Mode host."
        }
        Write-Host "Launching Scuderia backend runtime on http://127.0.0.1:8000..." -ForegroundColor Green
        $backendJob = Start-Job -ScriptBlock {
            param($Dir)
            Set-Location $Dir
            uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
        } -ArgumentList $BackendDir
        $jobs += $backendJob
    }

    Write-Host "Launching Scuderia frontend on http://127.0.0.1:3000..." -ForegroundColor Green
    Set-Location $FrontendDir
    npm run dev
}
finally {
    foreach ($job in $jobs) {
        if ($job.State -eq "Running") {
            Stop-Job $job
        }
        Remove-Job $job -Force -ErrorAction SilentlyContinue
    }
}
