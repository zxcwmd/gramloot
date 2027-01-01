#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed or not in PATH. Install Node.js 22 LTS from https://nodejs.org" >&2
  exit 1
fi
npm run setup
echo
echo "GramLOOT is starting..."
echo "Frontend: http://localhost:5173"
echo "Stop with Ctrl+C"
npm run dev:full
