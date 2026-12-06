#!/bin/bash
# 用途：停掉 boot.sh 启动的 server 和设备端 agent，并结束这个状态目录下的会话。
# 前置：状态目录由 boot.sh 生成。
# 运行：bash stop.sh <状态目录>
STATE="${1:?usage: stop.sh <state-dir>}"
# shellcheck disable=SC1091
source "$STATE/env.sh"
for s in $(kiteline-agent terminal list 2>/dev/null | cut -f1); do kiteline-agent terminal end "$s" 2>/dev/null; done
kill "$(cat "$STATE/agent.pid")" "$(cat "$STATE/server.pid")" 2>/dev/null
sleep 1
echo "stopped"
