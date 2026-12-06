#!/bin/bash
# 用途：不带参数的 git push --porcelain 在各种配置组合下的结果矩阵（TSV 打到标准输出）。每个版本 288 组，每组跑真实远端和不存在的远端各一次。
# 前置：只需要 Git。跑 2.23 时用 GIT223 给出 Git 2.23.0 可执行文件的路径（同目录下要有
#       git-receive-pack、git-upload-pack 等内建命令的链接）；跑 243 时用 PATH 里的 git，
#       也可以用 GIT_NEW 指定。工作目录由 WORK 给出，默认新建一个临时目录。
# 运行：[GIT223=...] bash push-matrix.sh <223|243> > push-matrix-<2.23|2.43>.tsv
V=${1:?usage: $0 <223|243>}
BASE=${WORK:-$(mktemp -d)}
W=$BASE/m$V
rm -rf "$W"; mkdir -p "$W/home"
export GIT_CONFIG_NOSYSTEM=1 HOME=$W/home LANG=C LC_ALL=C
unset GIT_EXEC_PATH GIT_DIR GIT_WORK_TREE GIT_TRACE2_EVENT
if [ "$V" = 223 ]; then
  G=${GIT223:?set GIT223 to a Git 2.23.0 executable}
  GIT_EXEC_PATH=$(dirname "$G"); export GIT_EXEC_PATH PATH="$GIT_EXEC_PATH:$PATH"
else G=${GIT_NEW:-$(command -v git)}; fi
git(){ "$G" "$@"; }
printf '[user]\n\tname = T\n\temail = t@example.invalid\n[init]\n\tdefaultBranch = master\n[advice]\n\tdefaultBranchName = false\n' > $HOME/.gitconfig
cd $W
# template: two bare remotes with master, a clone of origin with new branch nb (no upstream) one commit ahead
mkdir tpl; cd tpl
git init -q --bare origin.git; git init -q --bare fork.git
git init -q seed; (cd seed; echo a > a; git add a; git commit -qm init; git push -q ../origin.git master; git push -q ../fork.git master)
rm -rf seed
git clone -q origin.git c; (cd c; git remote add fork ../fork.git; git fetch -q fork; git checkout -q --no-track -b nb origin/master; echo b > b; git add b; git commit -qm nb)
cd $W
printf 'ver\tpush.default\tupstream\tpushremote\trefspec\tautoSetup\trc\tstdout\treceived\tbogus_rc\tbogus_class\tpredicate\tstderr(real)\n'
n=0
for pd in unset simple upstream current matching nothing; do
for up in no yes; do
for pr in none pushDefault=fork pushDefault=origin branch.pushRemote=fork; do
for rs in none push mirror; do
for au in no yes; do
for mode in real bogus; do
  n=$((n+1)); d=$W/case$n; cp -a tpl $d; cd $d/c
  git config remote.origin.url $d/origin.git; git config remote.fork.url $d/fork.git
  [ $pd != unset ] && git config push.default $pd
  [ $up = yes ] && { git config branch.nb.remote origin; git config branch.nb.merge refs/heads/nb; }
  case $pr in
    pushDefault=fork) git config remote.pushDefault fork;;
    pushDefault=origin) git config remote.pushDefault origin;;
    branch.pushRemote=fork) git config branch.nb.pushRemote fork;;
  esac
  for r in origin fork; do
    [ $rs = push ] && git config remote.$r.push 'refs/heads/*:refs/heads/*'
    [ $rs = mirror ] && git config remote.$r.mirror true
  done
  [ $au = yes ] && git config push.autoSetupRemote true
  if [ $mode = bogus ]; then git config remote.origin.url $W/nonexistent-o.git; git config remote.fork.url $W/nonexistent-f.git; fi
  git push --porcelain >$d/out 2>$d/err; rc=$?
  if [ $mode = real ]; then
    RC=$rc; OUT=$([ -s $d/out ] && echo nonempty || echo empty)
    H=$(git rev-parse HEAD); REC=""
    for r in origin fork; do [ "$(git --git-dir=../$r.git rev-parse -q --verify refs/heads/nb)" = "$H" ] && REC="$REC$r,"; done
    REC=${REC%,}; REC=${REC:-none}
    ERR=$(head -1 $d/err | tr '\t' ' ')
  else
    if grep -q 'does not appear to be a git repository' $d/err; then C=contacted
    elif grep -q 'has no upstream branch' $d/err; then C=no-upstream
    elif grep -q 'push.default is "nothing"' $d/err; then C=nothing
    elif grep -qi 'not the upstream\|You are pushing to remote' $d/err; then C=triangular
    elif [ $rc = 0 ]; then C=ok
    else C="other:$(head -1 $d/err)"; fi
    # 谓词列： no upstream, push.default simple/upstream (unset=simple), no autoSetupRemote,
    # push remote has no push refspec/mirror (here every remote gets the same refspec setting)
    P=no
    [ $up = no ] && [[ $pd = unset || $pd = simple || $pd = upstream ]] && [ $au = no ] && [ $rs = none ] && P=yes
    printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' $V $pd $up $pr $rs $au $RC $OUT $REC $rc "$C" $P "$ERR"
  fi
  cd $W; rm -rf $d
done; done; done; done; done; done
