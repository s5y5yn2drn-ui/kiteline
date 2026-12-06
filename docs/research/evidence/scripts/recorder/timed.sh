#!/bin/bash
# 用途：运行一条 kiteline-agent、kiteline 或 klrpc 命令，记录开始时刻、耗时、退出码和输出的末尾。
# 前置：状态目录由 KL_STATE 给出；需要 bc。
# 运行：KL_STATE=<状态目录> bash timed.sh <标签> <命令...>
# shellcheck disable=SC1091
source "${KL_STATE:?set KL_STATE}/env.sh"
L="$1"; shift
t0=$(date +%s.%3N); out=$("$@" 2>&1); rc=$?; t1=$(date +%s.%3N)
printf '[%s] %s start=%s elapsed=%.3fs rc=%s\n%s\n---\n' "$(date +%T)" "$L" "$t0" "$(echo "$t1-$t0"|bc)" "$rc" "$(echo "$out" | tail -n 8)"
