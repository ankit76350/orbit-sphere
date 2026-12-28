# Starts the whole project for development: backend, api tester and web app, each in its own
# window so the logs stay readable and closing one does not stop the others.
#
#   .\dev-start-windows.ps1            start all three
#   .\dev-start-windows.ps1 -NoBrowser start all three without opening the web app in the browser
#
# On a Mac use dev-start-mac.command instead.
#
# Backend     http://localhost:3456   (Spring Boot, mvn spring-boot:run)
# API tester  http://localhost:1400   (Vite)
# Web app     http://localhost:1500   (Vite)

param(
    [switch]$NoBrowser
)

$root = $PSScriptRoot

function Test-PortBusy([int]$port) {
    $null -ne (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Start-InWindow([string]$title, [string]$folder, [string]$command) {
    # -NoExit keeps the window open after the process ends, so an error can still be read.
    $script = "`$host.UI.RawUI.WindowTitle = '$title'; Set-Location '$folder'; $command"
    Start-Process powershell -ArgumentList '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', $script
}

function Install-NpmIfMissing([string]$folder) {
    if (-not (Test-Path (Join-Path $folder 'node_modules'))) {
        Write-Host "Installing packages in $folder (first run only)..."
        Push-Location $folder
        npm install --no-audit --no-fund
        Pop-Location
    }
}

# A port already in use usually means a copy is running from an earlier window.
foreach ($pair in @(@('Backend', 3456), @('API tester', 1400), @('Web app', 1500))) {
    if (Test-PortBusy $pair[1]) {
        Write-Warning "$($pair[0]) port $($pair[1]) is already in use. Is it running from another window?"
    }
}

Install-NpmIfMissing (Join-Path $root 'new-api-tester')
Install-NpmIfMissing (Join-Path $root 'web')

if (-not (Test-Path (Join-Path $root 'web\.env'))) {
    Write-Warning "web\.env is missing: copy web\.env.example to web\.env and fill in VITE_PLATFORM_ACCESS_KEY."
}

Start-InWindow 'Orbit Sphere - Backend (3456)'    (Join-Path $root 'backend')        'mvn spring-boot:run'
Start-InWindow 'Orbit Sphere - API tester (1400)' (Join-Path $root 'new-api-tester') 'npm run dev'
Start-InWindow 'Orbit Sphere - Web (1500)'        (Join-Path $root 'web')            'npm run dev'

Write-Host ''
Write-Host 'Started three windows:'
Write-Host '  Backend     http://localhost:3456'
Write-Host '  API tester  http://localhost:1400'
Write-Host '  Web app     http://localhost:1500'
Write-Host ''
Write-Host 'Close a window, or press Ctrl+C in it, to stop that one.'

if (-not $NoBrowser) {
    # The backend takes a few seconds; the web app is up almost at once and works without it
    # until a screen calls the API.
    Start-Sleep -Seconds 4
    Start-Process 'http://localhost:1500'
}
