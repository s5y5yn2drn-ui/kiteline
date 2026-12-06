#!/bin/bash
# 用途：(a) 程序先用 OSC 7501 上报 done 再退出，正在 `wait --state done` 的调用方得到什么；
#       (b) 等待期间用 `terminal end` 结束会话，等待方得到什么。
# 前置：stack/boot.sh 已启动一套基线，状态目录由 KL_STATE 给出。
# 运行：KL_STATE=<状态目录> bash done-then-exit.sh
# shellcheck disable=SC1091
source "${KL_STATE:?set KL_STATE}/env.sh"
ka() { kiteline-agent "$@"; }
W=$KL_WS
res() { grep -o '"reason":"[a-z]*"\|"exitCode":[0-9a-z]*\|"code":"[a-z_]*"\|"message":"[^"]*"\|"state":"[a-z]*"' | tr '\n' ' '; }
cat > "$KL_STATE/ws/w/donexit.sh" <<'EOT'
#!/bin/sh
b64() { printf '%s' "$1" | base64 | tr -d '\n'; }
sleep 1.5
echo "work finished"
printf '\033]7501;state=done:msg=%s\007' "$(b64 'finished')"
sleep "${GAP:-0}"
exit 4
EOT
chmod +x "$KL_STATE/ws/w/donexit.sh"
for gap in 0 0.5; do
  S=$(ka terminal new --workspace "$W"); sleep 0.8
  ka terminal send --workspace "$W" --session "$S" --text "GAP=$gap exec ./donexit.sh" --enter >/dev/null
  echo "(a) gap=$gap pending wait --state done: $(ka terminal wait --workspace "$W" --session "$S" --state done --timeout-ms 10000 --json 2>&1 | res)"
  sleep 2
  echo "(a) gap=$gap late wait --state done (after exit): $(ka terminal wait --workspace "$W" --session "$S" --state done --timeout-ms 3000 --json 2>&1 | res)"
done
S=$(ka terminal new --workspace "$W"); sleep 0.8
ka terminal send --workspace "$W" --session "$S" --text "sleep 100" --enter >/dev/null; sleep 0.5
( ka terminal wait --workspace "$W" --session "$S" --state done --timeout-ms 10000 --json > "$KL_STATE/pending-wait.json" 2>&1; echo "rc=$?" >> "$KL_STATE/pending-wait.json" ) &
sleep 1; ka terminal end "$S"; echo "(b) end rc=$?"; wait
echo "(b) pending wait during terminal end: $(res < "$KL_STATE/pending-wait.json") $(tail -1 "$KL_STATE/pending-wait.json")"
echo "(b) wait after terminal end: $(ka terminal wait --workspace "$W" --session "$S" --state done --timeout-ms 3000 --json 2>&1 | res)"
