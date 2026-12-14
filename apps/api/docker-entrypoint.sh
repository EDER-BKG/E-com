#!/bin/sh
set -eu

upload_dir="${UPLOAD_DIR:-/workspace/apps/api/uploads}"
mkdir -p "$upload_dir"
chown node:node "$upload_dir"

exec gosu node "$@"
