@echo off
start "EduBloom Backend" cmd /k "cd /d %~dp0backend && venv\Scripts\python.exe app.py"
start "EduBloom Frontend" cmd /k "cd /d %~dp0Frontend && npm.cmd run dev"
timeout /t 6 >nul
start http://localhost:5173