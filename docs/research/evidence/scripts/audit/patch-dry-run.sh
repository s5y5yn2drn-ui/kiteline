#!/bin/sh
# 用途：把 native/tmux 下的每个补丁单独试套到一份 tmux 源码上，统计失败和靠模糊匹配套上的改动数。
# 前置：GNU patch；一份解开的 tmux 源码目录；Kiteline 仓库里的补丁目录。
# 运行：sh patch-dry-run.sh <tmux 源码目录> <补丁目录，如 $KITELINE_REPO/native/tmux>
# 输出：每个补丁一行：改动总数、失败数、模糊匹配数、有偏移的改动数。只试套，不修改源码。
src=$1
patches=$2
[ -d "$src" ] && [ -d "$patches" ] || { echo "usage: $0 <tmux-source-dir> <patch-dir>" >&2; exit 2; }
for p in "$patches"/*.patch; do
  total=$(grep -c '^@@' "$p")
  out=$(cd "$src" && patch -p1 --dry-run -i "$p" 2>&1)
  failed=$(printf '%s\n' "$out" | grep -c 'FAILED at')
  fuzz=$(printf '%s\n' "$out" | grep -c 'with fuzz')
  offset=$(printf '%s\n' "$out" | grep -c 'offset')
  echo "$(basename "$p") hunks=$total failed=$failed fuzzy=$fuzz offset=$offset"
done
