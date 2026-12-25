@echo off
setlocal
pushd "%~dp0"
if not exist .env copy .env.example .env
where docker >nul 2>&1 || goto fail
docker info --format "{{.ServerVersion}}" >nul 2>&1
if errorlevel 1 docker desktop start --timeout 180 || goto fail
docker compose up -d --wait --wait-timeout 160 || goto fail
for /f "tokens=2 delims=:" %%p in ('docker compose port backend 4000') do set "api=%%p"
for /f "tokens=2 delims=:" %%p in ('docker compose port frontend 3000') do set "web=%%p"
for %%u in (http://localhost:%api%/health http://localhost:%api%/api/news http://localhost:%api%/ai/library http://localhost:%web%/) do (
  curl.exe -fsS --retry 15 --retry-connrefused --retry-delay 2 --max-time 6 -o NUL %%u || goto fail
)
echo Ready http://localhost:%web%/
if /i not "%~1"=="--no-browser" start "" "http://localhost:%web%/"
popd
exit /b 0
:fail
echo Check Docker Desktop, .env and docker compose ps -a
popd
if /i not "%~1"=="--no-browser" pause
exit /b 1
