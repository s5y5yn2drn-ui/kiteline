#!/bin/bash
# 用途：量“程序退出”到“已在等待的 wait 返回”之间的延迟。程序先写下纳秒时间戳再退出。
# 前置：stack/boot.sh 已启动一套基线，状态目录由 KL_STATE 给出。
# 运行：KL_STATE=<状态目录> bash exit-latency.sh
# shellcheck disable=SC1091
source "${KL_STATE:?set KL_STATE}/env.sh"
W=$KL_WS
F=$KL_STATE/exit-ts
for i in 1 2 3 4 5 6; do rm -f "$F"
  S=$(kiteline-agent terminal new --workspace "$W"); sleep 0.8
  kiteline-agent terminal send --workspace "$W" --session "$S" --text "exec sh -c 'sleep 1.$i; date +%s%N > $F; exit 3'" --enter >/dev/null
  R=$(kiteline-agent terminal wait --workspace "$W" --session "$S" --state done --timeout-ms 20000 --json 2>&1 | grep -o '"reason":"[a-z]*"\|"code":"[a-z_]*"\|"exitCode":[0-9a-z]*' | tr '\n' ' ')
  T=$(date +%s%N)
  echo "run $i: exit->wait returned $(( (T-$(cat "$F"))/1000000 ))ms  $R"
done
