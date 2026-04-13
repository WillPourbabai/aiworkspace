# OpenClaw WSL2 Full Setup — Run as Admin
# This script installs WSL2, Ubuntu, and sets everything up

Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "  OpenClaw — WSL2 + Ubuntu Install" -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Cyan

# Step 1: Enable WSL feature
Write-Host "`n[1/4] Enabling WSL feature..." -ForegroundColor Yellow
dism.exe /online /enable-feature /featurename:Microsoft-Windows-Subsystem-Linux /all /norestart 2>&1 | Out-Null
Write-Host "  Done" -ForegroundColor Green

# Step 2: Enable Virtual Machine Platform
Write-Host "[2/4] Enabling Virtual Machine Platform..." -ForegroundColor Yellow
dism.exe /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart 2>&1 | Out-Null
Write-Host "  Done" -ForegroundColor Green

# Step 3: Set WSL2 as default
Write-Host "[3/4] Setting WSL2 as default..." -ForegroundColor Yellow
wsl --set-default-version 2 2>&1 | Out-Null

# Step 4: Install Ubuntu (no-launch to avoid hang)
Write-Host "[4/4] Installing Ubuntu..." -ForegroundColor Yellow
wsl --install --no-launch -d Ubuntu 2>&1

Write-Host "`n=========================================" -ForegroundColor Green
Write-Host "  WSL2 + Ubuntu installed!" -ForegroundColor Green
Write-Host "  You MUST reboot now." -ForegroundColor Red
Write-Host "  After reboot, open Ubuntu from Start" -ForegroundColor Yellow
Write-Host "  menu to finish setup (username/password)" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Green

Write-Host "`nPress any key to exit..." -ForegroundColor Gray
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
