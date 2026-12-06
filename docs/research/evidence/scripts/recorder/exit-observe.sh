#!/bin/bash
# 用途：强行结束 recorder（例如 kill -9 "$(recpid)"）之后，每 5 秒看一次某个会话的计数是否前进，
#       每 20 秒列一次这套基线的 tmux 进程（区分 tmux: client 和 tmux: server）。
# 前置：会话用 lib.sh 的 mk 建立，状态目录由 KL_STATE 给出。
# 运行：KL_STATE=<状态目录> bash exit-observe.sh <会话名> <秒数>
# shellcheck disable=SC1091
source "${KL_STATE:?set KL_STATE}/env.sh"; source "$(dirname "$0")/lib.sh"
for t in $(seq 0 5 "$2"); do
  v1=$(cat "$M/$1" 2>/dev/null); sleep 0.5; v2=$(cat "$M/$1" 2>/dev/null)
  echo "t=$t $1=$v1->$v2 $( [ "$v1" = "$v2" ] && echo STALL || echo moving)"
  [ $((t % 20)) = 0 ] && tm | sed 's/^/   /'
  sleep 4.5
done
