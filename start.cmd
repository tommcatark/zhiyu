@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
if not exist "backend\target\zhiyu.jar" (
  echo 找不到应用程序，请先运行 build.ps1 构建项目。
  pause
  exit /b 1
)
echo 正在启动知屿，请稍候。访问地址为 http://127.0.0.1:8820/
java -jar "backend\target\zhiyu.jar" %*
if errorlevel 1 (
  echo 启动失败，请确认 Java 17 已安装并且端口没有被占用。
  pause
)
