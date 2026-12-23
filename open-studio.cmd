@echo off
rem Starts the studio server and opens it in the browser.
cd /d "%~dp0"
title Trip Video Studio
node server.js --open
pause
