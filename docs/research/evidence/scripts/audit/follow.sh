#!/bin/sh
# 用途：给某个提交上每个受版本管理的文件导出它自己的提交历史（跟随改名），供 metrics.py 统计。
# 前置：一份带完整历史的 Kiteline 仓库（浅克隆不行，可以用 `git clone --bare <origin>` 另取一份）。
# 运行：sh follow.sh <完整历史的仓库> <提交> <输出目录>
# 输出：输出目录下每个文件一份记录（路径里的 / 换成 __），每行是“提交号 提交时间 标题”。
full=$1
commit=$2
out=$3
[ -n "$full" ] && [ -n "$commit" ] && [ -n "$out" ] || { echo "usage: $0 <full-repo> <commit> <out-dir>" >&2; exit 2; }
mkdir -p "$out"
git -C "$full" ls-tree -r --name-only "$commit" | while read -r f; do
  k=$(printf '%s' "$f" | sed 's|/|__|g')
  git -C "$full" log "$commit" --follow -M --format='%H %cI %s' -- "$f" >"$out/$k"
done
