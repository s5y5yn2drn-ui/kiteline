#!/bin/bash
# 用途：经远程 CLI 对一个会话执行 recover，之后每 5 秒看一次 snapshot 和计数，最长 90 秒，
#       最后打印 doctor 里这个会话和 recorder 的行。
# 前置：boot.sh 用 remote 参数启动；会话用 lib.sh 的 mk 建立；状态目录由 KL_STATE 给出。
# 运行：KL_STATE=<状态目录> bash exit-recover.sh <会话ID> <会话名>
# shellcheck disable=SC1091
source "${KL_STATE:?set KL_STATE}/env.sh"; source "$(dirname "$0")/lib.sh"
date +%T; kiteline terminal recover --device "$KL_DEVICE" --workspace "$WS" --session "$1" 2>&1; echo "recover rc=$?"
for i in $(seq 18); do sleep 5; o=$(kiteline-agent terminal snapshot --workspace "$WS" --session "$1" --tail 1 2>&1 | tail -1 | cut -c1-100); m=$(cat "$M/$2" 2>/dev/null); echo "t=$((i*5)) marker=$m snap=$o"; case "$o" in *Recover*|*recover*) ;; *) [ "$i" -ge 3 ] && break;; esac; done
kiteline-agent doctor 2>&1 | grep -E "Terminal $1|Recorder:"
