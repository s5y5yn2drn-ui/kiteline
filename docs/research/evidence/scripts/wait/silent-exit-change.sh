#!/bin/bash
# 用途：程序不打印任何内容就退出时（没有 logout 那一行），`wait --mode change` 得到什么。
# 前置：stack/boot.sh 已启动一套基线，状态目录由 KL_STATE 给出。
# 运行：KL_STATE=<状态目录> bash silent-exit-change.sh
# shellcheck disable=SC1091
source "${KL_STATE:?set KL_STATE}/env.sh"
W=$KL_WS
for j in "" --json; do
  S=$(kiteline-agent terminal new --workspace "$W"); sleep 0.8
  kiteline-agent terminal send --workspace "$W" --session "$S" --text "exec sh -c 'sleep 2; exit 3'" --enter >/dev/null; sleep 0.5
  P=$(kiteline-agent terminal snapshot --workspace "$W" --session "$S" --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const p=JSON.parse(s).result.position;console.log(p.epoch+":"+p.seq)})')
  # shellcheck disable=SC2086
  kiteline-agent terminal wait --workspace "$W" --session "$S" --mode change --after "$P" --timeout-ms 10000 $j; echo "rc=$?"
done
