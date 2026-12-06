#!/bin/bash
# 用途：逐项运行报告 7.5 表里的 Git 选项，打印每条命令的退出码、标准输出和标准错误。
# 前置：只需要 Git。跑 2.23 时用 GIT223 给出 Git 2.23.0 可执行文件的路径（同目录下要有
#       git-receive-pack、git-upload-pack 等内建命令的链接）；跑 243 时用 PATH 里的 git，
#       也可以用 GIT_NEW 指定。工作目录由 WORK 给出，默认新建一个临时目录。
# 运行：[GIT223=...] bash options.sh <223|243> > out-<版本>.txt
V=${1:?usage: $0 <223|243>}
BASE=${WORK:-$(mktemp -d)}
W=$BASE/v$V
rm -rf "$W"; mkdir -p "$W/home"
export GIT_CONFIG_NOSYSTEM=1 HOME=$W/home LANG=C LC_ALL=C
unset GIT_EXEC_PATH GIT_DIR GIT_WORK_TREE GIT_TRACE2_EVENT
if [ "$V" = 223 ]; then
  G=${GIT223:?set GIT223 to a Git 2.23.0 executable}
  GIT_EXEC_PATH=$(dirname "$G"); export GIT_EXEC_PATH PATH="$GIT_EXEC_PATH:$PATH"
else G=${GIT_NEW:-$(command -v git)}; fi
git(){ "$G" "$@"; }
cat > $HOME/.gitconfig <<CFG
[user]
	name = T
	email = t@example.invalid
[advice]
	defaultBranchName = false
	detachedHead = false
[init]
	defaultBranch = master
CFG
r(){ # run, show cmd, rc, stdout, stderr
  echo "\$ $*"
  "$@" >$W/.o 2>$W/.e; local rc=$?
  echo "  rc=$rc"
  sed 's/^/  [out] /' $W/.o | cat -A | sed 's/\$$//' | head -20
  sed 's/^/  [err] /' $W/.e | head -8
}
sec(){ echo; echo "===== [$V] $* ====="; }
cd $W
echo "VERSION: $(git --version)"

# common origin
git init -q --bare origin.git
git init -q seed; cd seed; echo a > a.txt; printf 'x\ny\n' > ws.txt; git add .; git commit -qm init; git push -q ../origin.git master; cd $W

sec "1 worktree add --no-track -b / remove / prune / list --porcelain"
git clone -q origin.git c1; cd c1
r git worktree add --no-track -b feat ../c1-feat origin/master
r git config branch.feat.merge
r git worktree add -b feat2 ../c1-feat2 origin/master
r git config branch.feat2.merge
r git worktree list --porcelain
r git worktree remove ../c1-feat
r ls ../c1-feat
r git worktree add ../c1-gone -b gone
rm -rf ../c1-gone
r ls .git/worktrees
r git worktree prune
r ls .git/worktrees
cd $W

sec "2 for-each-ref %(worktreepath)"
cd c1
r git for-each-ref --format='%(refname) wt=%(worktreepath)' refs/heads
cd $W

sec "3 update-ref -d <ref> <old>, merge-base --, diff --name-status -M -z, ls-files --others --exclude-standard -z, diff -w"
git clone -q origin.git c3; cd c3
OLD=$(git rev-parse HEAD)
git branch tmp1; git branch tmp2
r git update-ref -d refs/heads/tmp1 0000000000000000000000000000000000000001
r git rev-parse --verify -q refs/heads/tmp1
r git update-ref -d refs/heads/tmp2 $OLD
r git rev-parse --verify -q refs/heads/tmp2
git checkout -q -b work; git mv a.txt b.txt; git commit -qm mv; echo n > new.txt; git commit -qam x --allow-empty
r git merge-base -- master HEAD
echo "  (expected $OLD)"
BASE=$(git merge-base -- master HEAD)
r git diff --name-status -M -z $BASE --
echo junk > untracked.txt; echo '*.ign' > .gitignore; echo i > x.ign; mkdir -p d; echo u > d/u.txt
r git ls-files --others --exclude-standard -z
printf 'x  \ny\n' > ws.txt
r git diff --stat -- ws.txt
r git diff -w --stat -- ws.txt
cd $W

sec "4 fetch --no-tags --no-auto-gc (and 2.29 options)"
git clone -q origin.git c5; cd c5
(cd ../seed; git tag t1; echo c >> a.txt; git commit -qam c2; git push -q ../origin.git master t1)
r git fetch --no-tags --no-auto-gc origin
r git tag -l
r git rev-parse origin/master
r git fetch --no-write-fetch-head origin
r git fetch --no-auto-maintenance origin
cd $W

sec "5 fetch into branch checked out in other worktree / current worktree"
git clone -q origin.git c6; cd c6
git branch other origin/master~1; git reset -q --hard origin/master~1
git worktree add -q ../c6-other other
echo "  master=$(git rev-parse --short master) other=$(git rev-parse --short other) origin/master=$(git rev-parse --short origin/master)"
r git fetch origin master:other
echo "  after: other=$(git rev-parse --short other)"
r git -C ../c6-other status --short
r git fetch origin master:master
echo "  after: master=$(git rev-parse --short master)"
cd $W

sec "6 --end-of-options"
cd c3
r git rev-parse --verify --end-of-options HEAD
r git rev-parse --end-of-options HEAD
r git rev-parse --verify --end-of-options --git-dir
r git merge-base --end-of-options master HEAD
r git log -1 --format=%h --end-of-options HEAD
cd $W

sec "7 rev-parse --path-format=absolute"
cd c6-other
r git rev-parse --path-format=absolute --git-common-dir
r git rev-parse --git-common-dir
cd $W

sec "8 trace2 hook events"
git init -q c9; cd c9; mkdir -p .git/hooks
printf '#!/bin/sh\nexit 1\n' > .git/hooks/pre-commit; chmod +x .git/hooks/pre-commit
echo a > a; git add a
GIT_TRACE2_EVENT=$W/t2-fail.json r git commit -qm fail
r grep -E 'hook' $W/t2-fail.json
printf '#!/bin/sh\nexit 0\n' > .git/hooks/pre-commit
GIT_TRACE2_EVENT=$W/t2-ok.json r git commit -qm ok
r grep -E 'hook' $W/t2-ok.json
cd $W

sec "9 push.autoSetupRemote"
git clone -q origin.git c10; cd c10; git checkout -q -b newb
r git -c push.autoSetupRemote=true push --porcelain
r git config branch.newb.merge
cd $W

sec "extra a: push --porcelain without upstream / unreachable local remote"
git clone -q origin.git ca; cd ca; git checkout -q -b nb
r git push --porcelain
git remote add bad $W/does-not-exist.git
git push -q -u origin nb 2>/dev/null; git config branch.nb.remote bad
r git push --porcelain
r git push --porcelain bad nb
cd $W

sec "extra b: worktree path with newline"
git clone -q origin.git cb; cd cb
git worktree add -q "$W/wt
nl" -b nlb
r git worktree list --porcelain
for f in .git/worktrees/*/gitdir; do echo "  $f:"; od -c "$f" | sed 's/^/    /'; done
