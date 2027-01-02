@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title GramLOOT — запуск проекта
cd /d "%~dp0"

echo.
echo   ============================================
echo    GramLOOT — Telegram Mini App
echo   ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ОШИБКА] Node.js не найден.
  echo Установите Node.js 22.5 или новее: https://nodejs.org/
  echo.
  pause
  exit /b 1
)

for /f "tokens=*" %%v in ('node -p "process.versions.node"') do set NODE_VERSION=%%v
echo [1/5] Node.js !NODE_VERSION! найден.

if not exist "node_modules" (
  echo [2/5] Устанавливаю зависимости, это может занять пару минут...
  call npm install
  if errorlevel 1 (
    echo [ОШИБКА] npm install завершился с ошибкой.
    pause
    exit /b 1
  )
) else (
  echo [2/5] Зависимости уже установлены.
)

if not exist ".env" (
  if exist ".env.example" (
    copy /y ".env.example" ".env" >nul
    echo [3/5] Создан .env из .env.example — заполните BOT_TOKEN и PUBLIC_URL для Telegram.
  ) else (
    echo [3/5] .env не найден, используются значения по умолчанию.
  )
) else (
  echo [3/5] Файл .env найден.
)

if not exist "backend\storage\gramloot.db" (
  echo [4/5] Создаю базу данных и начальные данные...
  call npm run seed
  if errorlevel 1 (
    echo [ОШИБКА] Не удалось создать базу данных.
    pause
    exit /b 1
  )
) else (
  echo [4/5] База данных уже существует.
)

echo [5/5] Запускаю API и веб-интерфейс...
echo.
echo   Приложение: http://localhost:5173
echo   API:        http://localhost:3001/api/health
echo.
echo   Демо-вход:  кнопка «Войти как демо-игрок» на экране авторизации
echo   Админка:    /admin (владелец из .env)
echo.
echo   Остановить сервер: Ctrl + C в этом окне.
echo.

start "" cmd /c "timeout /t 6 >nul && start http://localhost:5173"

call npm run dev

echo.
echo Сервер остановлен.
pause
