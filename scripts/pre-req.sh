#!/usr/bin/env bash
set -euo pipefail

# Run from repo root regardless of where the script is invoked from
cd "$(dirname "$0")/.."

MODEL_URL="https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Full/resolve/main/pose_landmarker_full.task"
MODEL_DIR="public/models"
MODEL_FILE="$MODEL_DIR/pose_landmarker_full.task"

mkdir -p "$MODEL_DIR"

if [[ -s "$MODEL_FILE" && "${1:-}" != "--force" ]]; then
  echo "Model already exists: $MODEL_FILE (use --force to re-download)"
  exit 0
fi

echo "Downloading pose_landmarker_full.task..."
# -f fail on HTTP errors, -L follow HuggingFace's redirect to the CDN,
# --retry handles transient network blips
if command -v curl >/dev/null 2>&1; then
  curl -fL --retry 3 --retry-delay 2 -o "$MODEL_FILE.tmp" "$MODEL_URL"
elif command -v wget >/dev/null 2>&1; then
  wget -O "$MODEL_FILE.tmp" "$MODEL_URL"
else
  echo "Error: neither curl nor wget is available." >&2
  exit 1
fi

mv "$MODEL_FILE.tmp" "$MODEL_FILE"
echo "Done: $MODEL_FILE ($(du -h "$MODEL_FILE" | cut -f1))"