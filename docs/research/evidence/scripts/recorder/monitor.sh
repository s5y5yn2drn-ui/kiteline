#!/bin/bash
# 用途：每 0.5 秒记一行：时间戳、A 和 B 的计数、recorder 的进程状态。放在后台运行。
# 前置：setup.sh 已运行，状态目录由 KL_STATE 给出。
# 运行：KL_STATE=<状态目录> bash monitor.sh <输出文件> &
M=${KL_STATE:?set KL_STATE}/markers
while :; do echo "$(date +%s.%3N) a=$(cat "$M/a" 2>/dev/null) b=$(cat "$M/b" 2>/dev/null) rec=$(ps -o stat= -p "$(cat "$M/recpid" 2>/dev/null)" 2>/dev/null | tr -d ' ')"; sleep 0.5; done >> "$1"
