@echo off
setlocal
cd /d "%~dp0\..\.."
docker build -t switchboard .
docker run --rm -p 8080:8080 switchboard
