@echo off
rem Lets "dev up" work even where PowerShell scripts are blocked.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dev.ps1" %*
