@echo off
rem Double-click to start the schedule app and open it in your browser.
rem Keep this window open while you use the app; close it to stop the app.
cd /d "%~dp0"
start "" http://localhost:3000
npm start
