@echo off
title Khởi động Workspace
echo Dang kiem tra va khoi dong may chu noi bo...

:: Chạy http-server ngầm
start /B node server.js >nul 2>&1
start /B npx http-server -c-1 -p 8080 >nul 2>&1

:: Doi 1 giay de server khoi dong
timeout /t 1 >nul 2>&1

:: Thu mo ung dung duoi dang cua so doc lap (--app)
echo Dang mo app Workspace Portable...

:: Thu voi Chrome
start chrome --app="http://127.0.0.1:8080/"
if %errorlevel% neq 0 (
    :: Thu voi Edge
    start msedge --app="http://127.0.0.1:8080/"
    if %errorlevel% neq 0 (
        :: Neu ca 2 deu loi, mo bang trinh duyet mac dinh
        start http://127.0.0.1:8080/
    )
)

:: Tu dong dong cua so cmd nay
exit
