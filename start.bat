@echo off
chcp 65001 >nul
title AutoArchive
cd /d "%~dp0"
node app\server.mjs
pause
