#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
docker build -t switchboard .
docker run --rm -p 8080:8080 switchboard
