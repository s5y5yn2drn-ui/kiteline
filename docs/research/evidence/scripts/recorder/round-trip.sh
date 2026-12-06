#!/bin/bash
# 用途：各 20 次往返时间：本机 CLI 的 snapshot 和 list，经 server 的 sessions.snapshot 和 sessions.list。
# 前置：setup.sh 已运行，状态目录由 KL_STATE 给出。
# 运行：KL_STATE=<状态目录> bash round-trip.sh <标签>
# shellcheck disable=SC1091
source "${KL_STATE:?set KL_STATE}/env.sh"; C=$(cat "$KL_STATE/sid_C")
stat() { sort -n | awk '{a[NR]=$1} END{printf "n=%d median=%.1fms max=%.1fms min=%.1fms\n", NR, (a[int((NR+1)/2)]+a[int(NR/2)+1])/2, a[NR], a[1]}'; }
ms() { local t0; t0=$(date +%s%N); "$@" >/dev/null 2>&1; echo $(( ($(date +%s%N)-t0)/100000 )) | awk '{print $1/10}'; }
echo "label: ${1:-}"
echo -n "local CLI snapshot C (IPC->recorder): "; for _ in $(seq 20); do ms kiteline-agent terminal snapshot --workspace "$KL_WS" --session "$C" --tail 1; done | stat
echo -n "local CLI list (IPC, no recorder):    "; for _ in $(seq 20); do ms kiteline-agent terminal list; done | stat
echo -n "server RPC sessions.snapshot C:       "; for _ in $(seq 20); do ms klrpc sessions.snapshot "{\"workspaceId\":\"$KL_WS\",\"sessionId\":\"$C\"}"; done | stat
echo -n "server RPC sessions.list:             "; for _ in $(seq 20); do ms klrpc sessions.list "{\"workspaceId\":\"$KL_WS\"}"; done | stat
