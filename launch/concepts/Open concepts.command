#!/bin/bash
set -eu
cd -P "$(dirname "$0")/../.."
if [[ -f /Volumes/Exact/env.sh ]]; then source /Volumes/Exact/env.sh; fi
bun launch/concepts/build.mjs
open .exact/launch/choices/index.html
