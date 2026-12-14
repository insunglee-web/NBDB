@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 가 없어요. https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행해 주세요. & pause & exit /b 1)
if not exist node_modules\playwright-core (call npm install --no-audit --no-fund || (echo 설치하지 못했어요. 인터넷 연결을 확인해 주세요. & pause & exit /b 1))
node index.mjs --dry-run %*
echo.
pause
