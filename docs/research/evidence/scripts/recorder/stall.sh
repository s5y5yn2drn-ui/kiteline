#!/bin/bash
# 用途：对 recorder 发 SIGSTOP，15 秒后并发探测各条命令，再等 120 秒后 SIGCONT，观察恢复。
#       配合后台的 monitor.sh 看 A、B 是否前进。
# 前置：setup.sh 已运行，状态目录由 KL_STATE 给出。会让这套基线上的所有会话停顿几分钟。
# 运行：KL_STATE=<状态目录> bash stall.sh
cd "$(dirname "$0")" || exit 1
# shellcheck disable=SC1091
source "${KL_STATE:?set KL_STATE}/env.sh"
A=$(cat "$KL_STATE/sid_A"); C=$(cat "$KL_STATE/sid_C"); M=$KL_STATE/markers; R=$(cat "$M/recpid")
L=$KL_STATE/out/stall; mkdir -p "$L"
rm -f "$M/c"
echo "SIGSTOP at $(date +%s.%3N)"; kill -STOP "$R"
sleep 15
echo "probes at $(date +%s.%3N)"
bash ./timed.sh stopped-list kiteline-agent terminal list > "$L/p-list.log" &
bash ./timed.sh stopped-snapshotA kiteline-agent terminal snapshot --workspace "$KL_WS" --session "$A" --tail 3 > "$L/p-snapA.log" &
bash ./timed.sh stopped-snapshotC kiteline-agent terminal snapshot --workspace "$KL_WS" --session "$C" --tail 3 > "$L/p-snapC.log" &
bash ./timed.sh stopped-sendC kiteline-agent terminal send --workspace "$KL_WS" --session "$C" --text "date +%s.%N > $M/c" --enter > "$L/p-sendC.log" &
bash ./timed.sh stopped-new kiteline-agent terminal new --workspace "$KL_WS" > "$L/p-new.log" &
bash ./timed.sh stopped-rpc-snapshotC klrpc sessions.snapshot "{\"workspaceId\":\"$KL_WS\",\"sessionId\":\"$C\"}" > "$L/p-rpc.log" &
wait
echo "probes done at $(date +%s.%3N)"; cat "$L"/p-*.log; ls -l "$M/c" 2>&1
echo "list after probes:"; kiteline-agent terminal list
sleep 120
echo "c marker before CONT: $(cat "$M/c" 2>&1)"
echo "SIGCONT at $(date +%s.%3N)"; kill -CONT "$R"
sleep 10
echo "c marker after CONT: $(cat "$M/c" 2>&1)"
bash ./timed.sh after-list kiteline-agent terminal list
bash ./timed.sh after-snapshotA kiteline-agent terminal snapshot --workspace "$KL_WS" --session "$A" --tail 5
bash ./timed.sh after-snapshotC kiteline-agent terminal snapshot --workspace "$KL_WS" --session "$C" --tail 6
