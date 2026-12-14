@echo off
chcp 65001 >nul
set "T=%~1"
if "%T%"=="" set "T=07:40"
schtasks /create /f /tn "NBDB nss collector" /sc daily /st %T% /tr "\"%~dp0daily.bat\""
if errorlevel 1 (echo 예약하지 못했어요.) else (echo 매일 %T% 에 실행하도록 예약했어요. 해제: schtasks /delete /tn "NBDB nss collector")
pause
