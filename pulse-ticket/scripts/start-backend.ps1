param(
    [switch]$Bench
)

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
. "$scriptDir\use-jdk21.ps1"

$profiles = if ($Bench) { "dev,bench" } else { "dev" }
$env:SPRING_PROFILES_ACTIVE = $profiles

Write-Host "Starting PulseTicket Backend with SPRING_PROFILES_ACTIVE=$profiles ..." -ForegroundColor Cyan
Set-Location (Join-Path $scriptDir "..\backend")
mvn spring-boot:run
