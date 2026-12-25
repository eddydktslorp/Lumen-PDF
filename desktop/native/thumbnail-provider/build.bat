@echo off
rem Compila LumenThumb.dll (x64). Ejecutar desde "x64 Native Tools Command Prompt for VS"
rem (Visual Studio 2019/2022 o Build Tools con "Desarrollo para el escritorio con C++" y un Windows SDK 10.0.17763+).
setlocal
cd /d "%~dp0"
if not exist ..\bin mkdir ..\bin

cl /nologo /std:c++17 /EHsc /O2 /MD /DUNICODE /D_UNICODE /DWIN32_LEAN_AND_MEAN /LD LumenThumb.cpp ^
   /link /DEF:LumenThumb.def /OUT:..\bin\LumenThumb.dll ^
   windowsapp.lib shlwapi.lib shcore.lib windowscodecs.lib ole32.lib user32.lib gdi32.lib
if errorlevel 1 (
  echo.
  echo *** Error de compilacion. Revisa que estes en la consola "x64 Native Tools" y que el Windows SDK este instalado.
  exit /b 1
)
del LumenThumb.obj LumenThumb.lib LumenThumb.exp 2>nul
echo.
echo OK  ->  native\bin\LumenThumb.dll
echo Ahora ejecuta "npm run electron:build" desde la raiz del proyecto: la DLL se incluye sola en el .exe portable.
