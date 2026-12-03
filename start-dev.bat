@echo off
REM Starts the Mambo Car Hire PHP API and React frontend in two windows.
cd /d "%~dp0"
set "PHP_BIN=php"
if exist "C:\xampp\php\php.exe" set "PHP_BIN=C:\xampp\php\php.exe"
start "Mambo PHP API :8080" cmd /k "cd /d ""%~dp0backend-php"" && ""%PHP_BIN%"" -S 127.0.0.1:8080 router.php"
start "Mambo frontend :5173" cmd /k "cd /d ""%~dp0frontend"" && npm run dev"
echo.
echo   Website:   http://localhost:5173
echo   API health: http://127.0.0.1:8080/api/v1/health/
echo.
