#!/bin/bash
# Usage: snap-bench.sh <repo> <store>   Measures snapshotting a worktree into a private object store.
# Never writes inside the repository: private index, private object directory, no hooks.
set -euo pipefail
repo=$(realpath "$1"); mkdir -p "$2/objects"; store=$(realpath "$2")
common=$(git -C "$repo" rev-parse --path-format=absolute --git-common-dir)
gitdir=$(git -C "$repo" rev-parse --path-format=absolute --git-dir)
export GIT_OPTIONAL_LOCKS=0
ms() { local s=$(date +%s%N); "$@"; local e=$(date +%s%N); echo "$(( (e-s)/1000 ))us" >&2; }
snap() {
  GIT_INDEX_FILE="$store/index" GIT_OBJECT_DIRECTORY="$store/objects" \
  GIT_ALTERNATE_OBJECT_DIRECTORIES="$common/objects" \
  git -C "$repo" -c core.hooksPath=/dev/null -c core.looseCompression=1 -c advice.addEmbeddedRepo=false -c core.safecrlf=false add -A . 2>/dev/null
  GIT_INDEX_FILE="$store/index" GIT_OBJECT_DIRECTORY="$store/objects" \
  GIT_ALTERNATE_OBJECT_DIRECTORIES="$common/objects" git -C "$repo" write-tree
}
if [ ! -e "$store/index" ] && [ -e "$gitdir/index" ]; then cp "$gitdir/index" "$store/index"; fi
t0=$(date +%s%N); tree=$(snap); t1=$(date +%s%N)
echo "$tree $(( (t1-t0)/1000000 ))ms"
