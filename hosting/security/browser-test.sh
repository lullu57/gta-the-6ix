#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
image_id=$(docker build --quiet --target browser --file hosting/security/Dockerfile .)
options=(--rm --init --network none --read-only --cap-drop ALL
  --security-opt no-new-privileges --pids-limit 384 --cpus 3
  --memory 5g --memory-swap 5g --ulimit fsize=134217728:134217728
  --ulimit nofile=4096:4096 --ulimit core=0 --shm-size 512m
  --tmpfs "/tmp:rw,nosuid,nodev,size=1536m,mode=1777")
if [[ ${1:-} == --staged ]]; then
  # transfer only the public build outputs and private game files, never local worker state.
  cd hosting
  COPYFILE_DISABLE=1 tar --format=ustar -cf - .build/{assets,landing.json,shared.json,media.json} ocs/.build/assets |
    docker run -i "${options[@]}" "$image_id" --staged
else
  docker run "${options[@]}" "$image_id"
fi
