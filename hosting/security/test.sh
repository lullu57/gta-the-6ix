#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
image_id=$(docker build --quiet --target regression --file hosting/security/Dockerfile .)
# no host mounts, credentials or external network. each run has its own loopback.
docker run --rm --init --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --pids-limit 256 --cpus 2 \
  --memory 2g --memory-swap 2g --ulimit fsize=134217728:134217728 \
  --ulimit nofile=2048:2048 --ulimit core=0 \
  --tmpfs /tmp:rw,nosuid,nodev,size=512m,mode=1777 \
  --tmpfs /app/hosting/ocs/.build:rw,nosuid,nodev,noexec,size=16m,uid=1000,gid=1000 \
  "$image_id"
