@echo off
rem Builds dist\TravelAnimator\TravelAnimator.exe: the WebView2 window (MSVC), the audio program (PyInstaller),
rem node.exe and the studio itself; then dist\TravelAnimator-Setup.exe, the installer that contains them.
rem dist\TravelAnimator is made equal to the new build: files that are no longer part of it go.
rem Needs Visual Studio 2022 C++, Python 3.13 with numpy and PyInstaller, Node.
setlocal
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat" >nul 2>&1
if errorlevel 1 (echo vcvars64.bat failed & exit /b 1)
cd /d "%~dp0.."
set "R=%CD%"
set "B=%R%\build\desktop"
if not exist "%B%\obj" mkdir "%B%\obj"
if not exist "%B%\out\_internal" mkdir "%B%\out\_internal"

node desktop\release.mjs prepare "%B%" || exit /b 1
python desktop\setup_pack.py page "%B%\setup.html" || exit /b 1
rc /nologo /i "%B%" /fo "%B%\obj\window.res" desktop\window.rc || exit /b 1
rc /nologo /i "%B%" /i desktop /fo "%B%\obj\setup.res" "%B%\setup.rc" || exit /b 1
rem /guard:cf, /DYNAMICBASE and /HIGHENTROPYVA make faults harder to misuse; 0x800 loads libraries from System32 only.
set "CC=/nologo /std:c++20 /O2 /GL /MT /EHsc /utf-8 /guard:cf /DUNICODE /D_UNICODE /DNOMINMAX /D_WINSOCK_DEPRECATED_NO_WARNINGS /W4 /WX /external:W0 /external:I desktop\webview2 /I "%B%" /I desktop /Fo"%B%\obj\\""
set "LD=desktop\webview2\WebView2LoaderStatic.lib /link /nologo /LTCG /guard:cf /HIGHENTROPYVA /DEPENDENTLOADFLAG:0x800 /MANIFEST:EMBED /SUBSYSTEM:WINDOWS user32.lib gdi32.lib dwmapi.lib shell32.lib ole32.lib advapi32.lib version.lib bcrypt.lib"
cl %CC% /Fe"%B%\out\TravelAnimator.exe" desktop\window.cpp desktop\update.cpp "%B%\obj\window.res" %LD% ws2_32.lib winhttp.lib || exit /b 1
cl %CC% /Fe"%B%\out\Uninstall.exe" desktop\setup.cpp "%B%\obj\setup.res" %LD% cabinet.lib propsys.lib || exit /b 1
rem Finding faces (desktop\faces.cpp) with the detector of Windows.
cl /nologo /std:c++20 /O2 /GL /MT /EHsc /utf-8 /guard:cf /DUNICODE /D_UNICODE /DNOMINMAX /W4 /WX /external:anglebrackets /external:W0 /Fo"%B%\obj\\" /Fe"%B%\out\_internal\faces.exe" desktop\faces.cpp ^
  /link /nologo /LTCG /guard:cf /HIGHENTROPYVA /DEPENDENTLOADFLAG:0x800 /MANIFEST:EMBED /SUBSYSTEM:CONSOLE windowsapp.lib || exit /b 1

rem Depends on desktop\sound.py and numpy only. Delete build\desktop\out\_internal\sound to build it again.
if not exist "%B%\out\_internal\sound\sound.exe" python -m PyInstaller --noconfirm --clean --onedir --console --noupx --log-level WARN --name sound ^
  --distpath "%B%\out\_internal" --workpath "%B%\py" --specpath "%B%" ^
  --exclude-module scipy --exclude-module matplotlib --exclude-module IPython --exclude-module PIL --exclude-module tkinter --exclude-module setuptools --exclude-module pytest --exclude-module pandas ^
  desktop\sound.py || exit /b 1

set "NODE="
for /f "delims=" %%n in ('where node') do if not defined NODE set "NODE=%%n"
copy /y "%NODE%" "%B%\out\_internal\node.exe" >nul || exit /b 1
node desktop\pack.mjs "%B%\out\_internal\app" || exit /b 1
python desktop\licenses.py "%B%\out\_internal\licenses" || exit /b 1
if exist "%B%\out\_internal\LICENSE-webview2.txt" del "%B%\out\_internal\LICENSE-webview2.txt"
copy /y docs\GUIDE.md "%B%\out\README.md" >nul

robocopy "%B%\out" dist\TravelAnimator /MIR /NJH /NJS /NDL /NFL /NP >nul
if errorlevel 8 (echo Could not update dist. Close the app and run this again. & exit /b 1)
echo Built dist\TravelAnimator\TravelAnimator.exe
python desktop\setup_pack.py join "%B%\out\Uninstall.exe" "%B%\out" dist\TravelAnimator-Setup.exe || exit /b 1
