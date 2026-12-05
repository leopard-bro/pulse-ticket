$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Starting PulseTicket Frontend (Vite Dev Server on http://localhost:5173) ..." -ForegroundColor Cyan
Set-Location (Join-Path $scriptDir "..\frontend")
npm run dev
