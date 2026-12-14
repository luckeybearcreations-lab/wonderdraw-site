@echo off
REM WonderDraw tap cards update. Does not charge anyone or email customers.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get the LTS version at https://nodejs.org then run this again. & goto :fail)
call npx wrangler whoami >nul 2>nul || call npx wrangler login || goto :fail
call npx wrangler deploy || goto :fail
echo.
echo DONE. Open https://wonderdraw.shopluckybears.com/contact to see the tap cards.
pause
exit /b 0
:fail
echo.
echo Something went wrong. Take a photo of this window and send it to Claude.
pause
exit /b 1
