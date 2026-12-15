param([switch]$Install, [string]$Python)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$venv = '.\.venv\Scripts\python.exe'
$sharedCuda = Join-Path $env:USERPROFILE '.trax-vision\cuda'
if (Test-Path (Join-Path $sharedCuda 'ready')) {
    $venv = Join-Path $sharedCuda 'Scripts\python.exe'
}
if (!(Test-Path $venv)) {
    if ($Python) { & $Python -m venv .venv }
    elseif (Get-Command py -ErrorAction SilentlyContinue) { py -3 -m venv .venv }
    elseif (Get-Command uv -ErrorAction SilentlyContinue) { uv venv --python 3.12 --seed .venv }
    else { python -m venv .venv }
    if ($LASTEXITCODE -ne 0) { throw 'Python 3 installation required.' }
    $Install = $true
}
if ($Install) {
    & $venv -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
}
if (!$env:TRAX_YOLO_WEIGHTS -and (Test-Path 'models/yolo11n.pt')) {
    $env:TRAX_YOLO_WEIGHTS = (Resolve-Path 'models/yolo11n.pt').Path
}
Write-Host 'Open http://127.0.0.1:8765 in your browser. Press Ctrl+C to stop.'
& $venv server.py
