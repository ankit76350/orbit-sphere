@echo off
rem Double-click to start the backend, api tester and web app. See dev-start-windows.ps1.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dev-start-windows.ps1" %*
