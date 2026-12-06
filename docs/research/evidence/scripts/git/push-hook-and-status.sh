#!/bin/bash
# 用途：pre-push hook 的 trace2 事件，以及 Kiteline 读状态所用的 status 命令在该版本上的输出。
# 前置：只需要 Git。跑 2.23 时用 GIT223 给出 Git 2.23.0 可执行文件的路径（同目录下要有
#       git-receive-pack、git-upload-pack 等内建命令的链接）；跑 243 时用 PATH 里的 git，
#       也可以用 GIT_NEW 指定。工作目录由 WORK 给出，默认新建一个临时目录。
# 运行：[GIT223=...] bash push-hook-and-status.sh <223|243>
V=${1:?usage: $0 <223|243>}
BASE=${WORK:-$(mktemp -d)}
W=$BASE/q$V
rm -rf "$W"; mkdir -p "$W/home"
export GIT_CONFIG_NOSYSTEM=1 HOME=$W/home LANG=C LC_ALL=C
unset GIT_EXEC_PATH GIT_DIR GIT_WORK_TREE GIT_TRACE2_EVENT
if [ "$V" = 223 ]; then
  G=${GIT223:?set GIT223 to a Git 2.23.0 executable}
  GIT_EXEC_PATH=$(dirname "$G"); export GIT_EXEC_PATH PATH="$GIT_EXEC_PATH:$PATH"
else G=${GIT_NEW:-$(command -v git)}; fi
git(){ "$G" "$@"; }
printf '[user]\n\tname = T\n\temail = t@example.invalid\n[init]\n\tdefaultBranch = master\n[advice]\n\tdefaultBranchName = false\n' > $HOME/.gitconfig
cd $W; echo "VERSION: $(git --version)"
echo "===== [$V] Q3a pre-push trace2 ====="
git init -q --bare r.git; git init -q c; cd c; mkdir -p .git/hooks
echo a > a; git add a; git commit -qm a; git remote add origin $W/r.git
for code in 1 0; do
  printf '#!/bin/sh\ncat >/dev/null\nexit %s\n' $code > .git/hooks/pre-push; chmod +x .git/hooks/pre-push
  rm -f $W/t2-$code.json
  GIT_TRACE2_EVENT=$W/t2-$code.json git push --porcelain origin master >$W/o 2>$W/e; rc=$?
  echo "--- pre-push exit $code: push rc=$rc; remote master=$(git --git-dir=$W/r.git rev-parse -q --verify refs/heads/master || echo none)"
  sed 's/^/  [out] /' $W/o; sed 's/^/  [err] /' $W/e
  grep -E '"event":"(child_start|child_exit)"|"category":"hook"' $W/t2-$code.json | sed -E 's/"(time|sid|thread)":"[^"]*",//g; s/^/  /'
done
cd $W
echo "===== [$V] Q3c status --porcelain=v2 ====="
git init -q s; cd s; echo a > a; echo b > b; git add .; git commit -qm i
echo x >> a; echo n > new; mkdir -p d/e; echo u > d/e/u; git rm -q --cached b; echo c > c; git add c
git -c core.quotepath=true --no-pager --no-optional-locks -c color.ui=false status --porcelain=v2 -z --branch --untracked-files=all --ignore-submodules=none >$W/o 2>$W/e; rc=$?
echo "rc=$rc"; tr '\0' '\n' <$W/o | sed -E 's/[0-9a-f]{40}/<OID>/g; s/^/  [out] /'; sed 's/^/  [err] /' $W/e
# --no-optional-locks: index must not be rewritten by a read after a stat-only change
touch -d '2001-01-01' a; sleep 1; M1=$(stat -c %Y .git/index)
git --no-optional-locks status --porcelain=v2 >/dev/null; M2=$(stat -c %Y .git/index)
git status --porcelain=v2 >/dev/null; M3=$(stat -c %Y .git/index)
echo "index mtime: before=$M1 after --no-optional-locks=$M2 after plain status=$M3"
