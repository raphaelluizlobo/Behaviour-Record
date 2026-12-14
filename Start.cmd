@echo off
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo Instale o Python 3 e habilite a opcao "Add Python to PATH".
  pause
  exit /b 1
)
python -c "import openpyxl" >nul 2>nul
if errorlevel 1 python -m pip install -r requirements.txt
python desktop.py %*
pause
