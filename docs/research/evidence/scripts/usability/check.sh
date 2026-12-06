#!/bin/bash
# 用途：一次测试结束后打印可以对照的事实：deploy 夹具收到的回答、登记的工作区、现有的会话。
# 前置：fixtures.sh 已运行。
# 运行：bash check.sh <状态目录>
# shellcheck disable=SC1091
R="${1:?usage: check.sh <state-dir>}"; source "$R/env.sh"
echo "-- marker: $(cat "$R/markers/deploy-answer.txt" 2>/dev/null || echo none)"
echo "-- workspaces:"; kiteline-agent workspace list
echo "-- sessions:"; kiteline-agent terminal list
