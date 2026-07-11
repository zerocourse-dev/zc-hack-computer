#!/usr/bin/env bash
# One-time setup: fetch and build the official Nand2Tetris web-ide toolchain
# (MIT licensed, github.com/nand2tetris/web-ide) pinned to a known-good commit.
# The graders in scripts/run-tests.mjs import its simulator and CLI.
set -euo pipefail

PIN="52611ad9bc2a30d329293b0cf58be672d672ac96"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${N2T_HOME:-$ROOT/.n2t/web-ide}"

if [ -f "$DEST/cli/dist/index.js" ]; then
  echo "Nand2Tetris toolchain already built at $DEST"
  exit 0
fi

mkdir -p "$(dirname "$DEST")"
if [ ! -d "$DEST/.git" ]; then
  git clone https://github.com/nand2tetris/web-ide.git "$DEST"
fi
cd "$DEST"
git fetch --quiet origin "$PIN"
git checkout --quiet "$PIN"
npm ci
npm run build
echo "Toolchain ready at $DEST"
