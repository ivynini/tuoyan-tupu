@echo off
chcp 936 >nul
setlocal
title 拖延图谱 - 拖延分析与柔性提醒
cd /d "%~dp0"

netstat -ano | findstr ":3001" | findstr "LISTENING" >nul 2>nul
if not errorlevel 1 (
  echo 检测到 3001 端口已经在运行，直接打开页面。
  if not defined TUOYAN_NO_OPEN start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://127.0.0.1:3001/'"
  ping -n 4 127.0.0.1 >nul
  exit /b 0
)

where node >nul 2>nul
if errorlevel 1 (
  echo 没有找到 Node.js。请先安装 https://nodejs.org 再双击本文件。
  pause
  exit /b 1
)

if not exist "node_modules\express" (
  echo 第一次运行，正在安装依赖，需要联网，大约 1 分钟...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo 正在构建页面...
  call npm run build
  if errorlevel 1 (
    echo 构建失败，请把上面的报错发给开发者。
    pause
    exit /b 1
  )
)

echo.
echo 拖延图谱启动中：http://127.0.0.1:3001
echo 浏览器会自动打开；用完直接关掉这个窗口即可停止。
echo.
if not defined TUOYAN_NO_OPEN start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 3; Start-Process 'http://127.0.0.1:3001/'"
node server\index.js
echo.
echo 服务已停止。
pause