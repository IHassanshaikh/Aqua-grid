# Starts the FastAPI backend and Next.js frontend in separate terminals.
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"

Start-Process powershell -WorkingDirectory $root -ArgumentList @(
  "-NoExit", "-Command",
  "& '$backend\.venv\Scripts\python.exe' -m uvicorn app.main:app --app-dir '$backend' --host 127.0.0.1 --port 8000 --reload"
)
Start-Process powershell -WorkingDirectory $frontend -ArgumentList @(
  "-NoExit", "-Command", "npm run dev"
)

Write-Host "AquaGrid: backend http://127.0.0.1:8000/docs  |  frontend http://localhost:3000/overview"
