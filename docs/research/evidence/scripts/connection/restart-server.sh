#!/bin/bash
# 用途：用状态目录里的环境在后台重新启动 server（browser-outage.cjs 的 kill 模式用它恢复）。
# 前置：状态目录由 stack/boot.sh 生成。
# 运行：bash restart-server.sh <状态目录>
# shellcheck disable=SC1091
source "$1/env.sh"; cd "$KL_REPO" || exit 1
nohup node packages/server/dist/main.js serve >> "$1/server-restarts.log" 2>&1 < /dev/null &
echo $! > "$1/server.pid"
