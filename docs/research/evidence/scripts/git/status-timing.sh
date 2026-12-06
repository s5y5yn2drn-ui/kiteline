#!/bin/sh
# 用途：量一次状态读取在给定仓库上的耗时（R8 的量级数字）。
# 前置：系统里有 git；参数是一个或多个已检出仓库的路径。
# 运行：sh status-timing.sh <仓库路径>...
# 输出：每个仓库一行：已跟踪文件数、五次读取的耗时（毫秒）、读取前后索引文件的修改时间是否相同。
for repo in "$@"; do
  files=$(git -C "$repo" ls-files | wc -l)
  index=$(git -C "$repo" rev-parse --absolute-git-dir)/index
  before=$(stat -c %Y.%N "$index" 2>/dev/null || stat -f %m "$index")
  times=""
  for i in 1 2 3 4 5; do
    start=$(date +%s%N)
    git -C "$repo" --no-optional-locks status --porcelain=v2 -z --untracked-files=all >/dev/null
    end=$(date +%s%N)
    times="$times $(( (end - start) / 1000000 ))"
  done
  after=$(stat -c %Y.%N "$index" 2>/dev/null || stat -f %m "$index")
  [ "$before" = "$after" ] && same=yes || same=no
  echo "files=$files ms=$times index_unchanged=$same"
done
