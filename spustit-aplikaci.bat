@echo off
SET PATH=%PATH%;C:\Program Files\nodejs
echo Spoustim vyvojovy server pro Treninkovy denik...
start http://localhost:5173
call npm.cmd run dev
pause
