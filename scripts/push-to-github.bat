@echo off
chcp 65001 >nul 2>&1
echo ============================================
echo   Push to GitHub - dianhuachong
echo ============================================
echo.
echo Step 1: Check GitHub CLI status
echo.

gh auth status >nul 2>&1
if %errorlevel% neq 0 (
    echo GitHub CLI not authenticated.
    echo.
    echo Please run: gh auth login
    echo Then re-run this script.
    pause
    exit /b 1
)

echo Step 2: Create repository
echo.
gh repo create dianhuachong --public --source=. --push
if %errorlevel% neq 0 (
    echo.
    echo Failed to create/push repository.
    echo If repo already exists, try