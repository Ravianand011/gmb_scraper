#!/bin/sh
set -e
# Optional wait (e.g. host VPN); default 0 for API server
sleep "${VPN_WAIT_SECS:-0}"
exec node dist/cli/index.js "$@"
