#!/bin/bash
# 用途：为 stall.sh、stall-then-kill.sh、round-trip.sh 准备三个会话：A 大量输出，B 每 0.2 秒
#       一小行，C 空闲；把会话 ID 和 recorder 的进程号记到状态目录里。
#       实验当时这一步是手工做的，本脚本按记录补写。
# 前置：stack/boot.sh 已用 remote 参数启动一套基线，状态目录由 KL_STATE 给出。
# 运行：KL_STATE=<状态目录> bash setup.sh
# shellcheck disable=SC1091
source "${KL_STATE:?set KL_STATE}/env.sh"; source "$(dirname "$0")/lib.sh"
mk a heavy > "$KL_STATE/sid_A"
mk b trickle > "$KL_STATE/sid_B"
mk c idle > "$KL_STATE/sid_C"
sleep 2
recpid > "$M/recpid"
echo "A=$(cat "$KL_STATE/sid_A") B=$(cat "$KL_STATE/sid_B") C=$(cat "$KL_STATE/sid_C") recorder=$(cat "$M/recpid")"
