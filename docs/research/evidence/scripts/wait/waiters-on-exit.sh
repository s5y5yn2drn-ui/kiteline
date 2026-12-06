#!/bin/bash
# 用途：程序退出时，正在等待的 `kiteline-agent terminal wait` 得到什么；结束之后再发起的
#       snapshot 和 wait 得到什么。四种等待各跑文本和 --json 两遍。
# 前置：stack/boot.sh 已启动一套基线，状态目录由 KL_STATE 给出；需要 bc。
# 运行：KL_STATE=<状态目录> bash waiters-on-exit.sh
# shellcheck disable=SC1091
source "${KL_STATE:?set KL_STATE}/env.sh"
W=$KL_WS
OUT=${OUT:-$KL_STATE/out/waiters}; mkdir -p "$OUT"
ka() { kiteline-agent "$@"; }
run_case() { # name, json(0/1), wait args...
  local name=$1 json=$2; shift 2
  local S; S=$(ka terminal new --workspace "$W"); sleep 0.8
  # 先安排好退出，等待开始时回显已经在屏幕上
  ka terminal send --workspace "$W" --session "$S" --text 'sleep 2; exit 3' --enter >/dev/null 2>&1; sleep 0.5
  local extra=()
  if [ "$1" = "CHANGE" ]; then
    shift
    local pos; pos=$(ka terminal snapshot --workspace "$W" --session "$S" --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const p=JSON.parse(s).result.position;console.log(p.epoch+":"+p.seq)})')
    extra=(--after "$pos")
  fi
  local j=(); [ "$json" = 1 ] && j=(--json)
  ( ka terminal wait --workspace "$W" --session "$S" "$@" "${extra[@]}" "${j[@]}" >"$OUT/$name.out" 2>"$OUT/$name.err"; echo $? >"$OUT/$name.rc" ) &
  local bg=$! t0; t0=$(date +%s.%N)
  wait $bg; echo "waited $(echo "$(date +%s.%N)-$t0"|bc)s" >"$OUT/$name.time"
  # 结束后立即 snapshot，再发起一次 wait
  ka terminal snapshot --workspace "$W" --session "$S" "${j[@]}" >"$OUT/$name.snap.out" 2>"$OUT/$name.snap.err"; echo $? >"$OUT/$name.snap.rc"
  ka terminal wait --workspace "$W" --session "$S" "$@" "${extra[@]}" "${j[@]}" >"$OUT/$name.late.out" 2>"$OUT/$name.late.err"; echo $? >"$OUT/$name.late.rc"
  for f in "" .snap .late; do
    echo "== $name$f rc=$(cat "$OUT/$name$f.rc") $(cat "$OUT/$name$f.time" 2>/dev/null)"; echo "-- stdout:"; head -c 600 "$OUT/$name$f.out"; echo "-- stderr:"; head -c 600 "$OUT/$name$f.err"
  done
}
for json in 0 1; do
  run_case state-$json $json --state done,blocked,error
  run_case contains-$json $json --contains NEVERAPPEARS
  run_case quiet-$json $json --mode quiet --quiet-ms 5000 --timeout-ms 10000
  run_case change-$json $json CHANGE --mode change --timeout-ms 10000
done
