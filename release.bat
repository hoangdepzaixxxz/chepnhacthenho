@echo off
REM Phat hanh ban moi: tang version (1.8.0 -> 1.8.1), commit, tao tag va day len GitHub.
REM GitHub Actions (release.yml) se build file cai dat; app cua nguoi dung tu thay ban moi.
REM Cach dung: nhay doi file nay, hoac:  release.bat "Mo ta thay doi"
setlocal
cd /d "%~dp0"

for /f %%v in ('node -p "require('./package.json').version"') do set "CURRENT=%%v"
for /f %%v in ('node -p "const v=require('./package.json').version.split('.');v[2]++;v.join('.')"') do set "NEXT=%%v"
set "MESSAGE=%~1"
if not defined MESSAGE set "MESSAGE=Release version %NEXT%"

echo.
echo   Phien ban hien tai: %CURRENT%
echo   Phien ban moi:      %NEXT%
echo   Commit:             %MESSAGE%
echo.
git status --short
echo.
choice /C YN /M "Kiem tra, tang version va day len GitHub"
if errorlevel 2 goto cancel

echo.
echo === Chay test ===
call npm test || goto fail

echo === Tang version ===
call npm version %NEXT% --no-git-tag-version >nul || goto fail

echo === Commit va tag v%NEXT% ===
git add -A || goto fail
git commit -m "%MESSAGE%" || goto fail
git tag v%NEXT% || goto fail

echo === Day len GitHub ===
git push origin HEAD || goto pushfail
git push origin v%NEXT% || goto pushfail

echo.
echo Xong! GitHub dang build ban v%NEXT% (khoang 5-10 phut):
echo https://github.com/hoangdepzaixxxz/chepnhacthenho/actions
pause
exit /b 0

:pushfail
echo.
echo Da commit va tag v%NEXT% tren may nhung CHUA day len duoc GitHub.
echo Kiem tra mang / dang nhap GitHub roi chay:  git push origin HEAD v%NEXT%
pause
exit /b 1

:fail
echo.
echo LOI - da dung lai, chua day gi len GitHub.
pause
exit /b 1

:cancel
echo Da huy, khong thay doi gi.
pause
exit /b 0
