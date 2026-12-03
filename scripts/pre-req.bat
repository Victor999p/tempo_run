@echo off
setlocal

rem Run from repo root regardless of where the script is invoked from
pushd "%~dp0.."

set "MODEL_URL=https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Full/resolve/main/pose_landmarker_full.task"
set "MODEL_DIR=public\models"
set "MODEL_FILE=%MODEL_DIR%\pose_landmarker_full.task"

if not exist "%MODEL_DIR%" mkdir "%MODEL_DIR%"

if exist "%MODEL_FILE%" if /i not "%~1"=="--force" (
  echo Model already exists: %MODEL_FILE% ^(use --force to re-download^)
  popd
  exit /b 0
)

echo Downloading pose_landmarker_full.task...
rem curl ships with Windows 10 (1803+) and Windows 11
curl -fL --retry 3 --retry-delay 2 -o "%MODEL_FILE%.tmp" "%MODEL_URL%"
if errorlevel 1 (
  echo Error: download failed. >&2
  del /q "%MODEL_FILE%.tmp" 2>nul
  popd
  exit /b 1
)

move /y "%MODEL_FILE%.tmp" "%MODEL_FILE%" >nul
echo Done: %MODEL_FILE%
popd