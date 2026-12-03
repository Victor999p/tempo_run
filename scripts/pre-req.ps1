# scripts/download-model.ps1
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    $modelUrl  = 'https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Full/resolve/main/pose_landmarker_full.task'
    $modelDir  = 'public/models'
    $modelFile = Join-Path $modelDir 'pose_landmarker_full.task'

    New-Item -ItemType Directory -Force -Path $modelDir | Out-Null

    if ((Test-Path $modelFile) -and ($args -notcontains '--force')) {
        Write-Host "Model already exists: $modelFile (use --force to re-download)"
        return
    }

    Write-Host 'Downloading pose_landmarker_full.task...'
    Invoke-WebRequest -Uri $modelUrl -OutFile "$modelFile.tmp" -MaximumRedirection 5
    Move-Item -Force "$modelFile.tmp" $modelFile
    Write-Host "Done: $modelFile"
} finally {
    Pop-Location
}