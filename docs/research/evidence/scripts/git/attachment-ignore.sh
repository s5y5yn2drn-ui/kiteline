#!/bin/sh
# 用途：确认工作区内一个自带 `.gitignore`（内容为一行 `*`）的隐藏目录不会被 Git 列出或加入（P2）。
# 前置：GIT 指向要测的 git 可执行文件，默认用 PATH 里的 git。
# 运行：sh attachment-ignore.sh            # 系统的 Git
#       GIT=/path/to/git-2.23.0/git sh attachment-ignore.sh
# 输出：三项检查各一行 ok 或 FAIL，全部通过时退出码为 0。
GIT=${GIT:-git}
tmp=$(mktemp -d) || exit 1
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/home" "$tmp/repo"
HOME="$tmp/home"
GIT_CONFIG_NOSYSTEM=1
export HOME GIT_CONFIG_NOSYSTEM
cd "$tmp/repo" || exit 1
"$GIT" init -q .
"$GIT" config user.email t@example.invalid
"$GIT" config user.name t
echo a >a.txt
"$GIT" add a.txt
"$GIT" commit -q -m init
mkdir -p .kiteline-attachments/session-1
printf '*\n' >.kiteline-attachments/.gitignore
echo png >.kiteline-attachments/session-1/shot.png
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: got [$2]"; fail=1; fi; }
check "status 不列出目录" "$("$GIT" status --porcelain --untracked-files=all)" ""
"$GIT" add -A
check "add -A 不加入目录" "$("$GIT" diff --cached --name-only)" ""
check "ls-files --others --exclude-standard 不列出" "$("$GIT" ls-files --others --exclude-standard)" ""
"$GIT" --version
exit $fail
