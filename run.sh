#!/bin/bash
# Serve the app on this computer only: http://localhost:8000
# KIRJURI_SHEET=<link> ./run.sh takes the usual players from a public spreadsheet; the links can also be kept in .env, which is not in git.
cd "$(dirname "$0")" && exec python3 serve.py "${1:-8000}"
