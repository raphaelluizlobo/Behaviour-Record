@echo off
cd /d "%~dp0"
python bundle_internet.py dist
if errorlevel 1 exit /b %ERRORLEVEL%
python -m PyInstaller --noconfirm --onefile --windowed --name "Behaviour Record" --icon brand.ico --add-data "flags:flags" --add-data "index.html:." --add-data "app.js:." --add-data "arrive.js:." --add-data "tutorial.js:." --add-data "capture.js:." --add-data "framing.js:." --add-data "catalog.js:." --add-data "translations.js:." --add-data "style.css:." --add-data "brand.svg:." --add-data "QR-LICENSE.txt:." desktop.py
exit /b %ERRORLEVEL%
