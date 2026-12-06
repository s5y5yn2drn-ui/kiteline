#!/bin/bash
# 用途：每 0.5 秒记一行时间戳和所有会话循环的计数（$KL_STATE/markers 下每个文件一个）。放在后台运行。
# 前置：会话用 lib.sh 的 mk 建立，状态目录由 KL_STATE 给出。
# 运行：KL_STATE=<状态目录> bash exit-logger.sh > markers.log &
M=${KL_STATE:?set KL_STATE}/markers
while :; do l="$(date +%T.%N | cut -c1-10)"; for f in "$M"/*; do l="$l $(basename "$f")=$(cat "$f" 2>/dev/null)"; done; echo "$l"; sleep 0.5; done
