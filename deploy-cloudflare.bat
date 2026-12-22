@echo off
rem Puts the game online on your own Cloudflare account. A browser opens once for login.
cd /d "%~dp0"
if not exist node_modules call npm install
call npx wrangler whoami | findstr /i "not authenticated" >nul && call npx wrangler login
call npm run deploy
pause
