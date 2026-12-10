# MOTION STUDIO AI - Python runtime bootstrap (Windows, user scope)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$Project = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$Runtime = Join-Path $Project "MotionStudioAI\runtime"
$Venv = Join-Path $Runtime "venv"
$Python = Join-Path $Venv "Scripts\python.exe"
$Uv = Join-Path $env:USERPROFILE ".local\bin\uv.exe"
$Requirements = Join-Path $PSScriptRoot "requirements.txt"

if (-not (Test-Path $Uv)) {
    Write-Host "[setup] installing uv..."
    irm https://astral.sh/uv/install.ps1 | iex
}

if (-not (Test-Path $Python)) {
    Write-Host "[setup] creating Python 3.11 environment..."
    & $Uv venv --python 3.11 $Venv
}

Write-Host "[setup] installing PyTorch (CUDA 12.1)..."
& $Uv pip install --python $Python "torch==2.4.1" "torchvision==0.19.1" --index-url https://download.pytorch.org/whl/cu121

Write-Host "[setup] installing engine dependencies..."
& $Uv pip install --python $Python -r $Requirements

Write-Host "[setup] GPU check:"
& $Python -c "import torch;print('torch',torch.__version__);print('cuda',torch.cuda.is_available());print(torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'no gpu')"

$env:HF_HUB_ENABLE_HF_TRANSFER = "1"
Write-Host "[setup] downloading model weights..."
& $Python (Join-Path $PSScriptRoot "download_models.py")

Write-Host "[setup] verifying integrity..."
& $Python (Join-Path $PSScriptRoot "verify_models.py")
