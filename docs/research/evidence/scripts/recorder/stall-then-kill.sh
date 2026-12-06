#!/bin/bash
# 用途：对 recorder 先 SIGSTOP 再 SIGKILL，观察会话里的程序、设备端 agent 的反应、
#       list 和 snapshot 的结果，以及经远程 CLI 的 recover。
# 前置：boot.sh 用 remote 参数启动，setup.sh 已运行，状态目录由 KL_STATE 给出。
#       recorder 会被强行结束；残留的控制客户端要手动结束（见 recorder-stall.md）。
# 运行：KL_STATE=<状态目录> bash stall-then-kill.sh
cd "$(dirname "$0")" || exit 1
# shellcheck disable=SC1091
source "${KL_STATE:?set KL_STATE}/env.sh"
A=$(cat "$KL_STATE/sid_A"); B=$(cat "$KL_STATE/sid_B"); C=$(cat "$KL_STATE/sid_C"); R=$(cat "$KL_STATE/markers/recpid")
RL="kiteline terminal --device $KL_DEVICE --workspace $KL_WS"
echo "agent.log lines before: $(wc -l < "$KL_STATE/agent.log")"
echo "SIGSTOP $R at $(date +%s.%3N)"; kill -STOP "$R"
sleep 10
echo "SIGKILL $R at $(date +%s.%3N)"; kill -KILL "$R"
sleep 5
echo "recorder children of agent after 5s:"; ps -o pid,stat,cmd --ppid "$(cat "$KL_STATE/agent.pid")" | cut -c1-120
bash ./timed.sh local-list kiteline-agent terminal list
bash ./timed.sh remote-list $RL list
bash ./timed.sh local-snapshotA kiteline-agent terminal snapshot --workspace "$KL_WS" --session "$A" --tail 3
bash ./timed.sh remote-snapshotA $RL snapshot --session "$A" --tail 3
kiteline-agent doctor 2>&1 | grep -i "terminal\|recorder"
echo "agent.log:"; cat "$KL_STATE/agent.log"
sleep 20
echo "recorder children after 25s:"; ps -o pid,stat,cmd --ppid "$(cat "$KL_STATE/agent.pid")" | cut -c1-120
for S in $A $B $C; do bash ./timed.sh "remote-recover-$S" $RL recover --session "$S"; done
sleep 5
bash ./timed.sh remote-list-after-recover $RL list
ps -o pid,stat,cmd --ppid "$(cat "$KL_STATE/agent.pid")" | cut -c1-120
bash ./timed.sh local-snapshotA-after kiteline-agent terminal snapshot --workspace "$KL_WS" --session "$A" --tail 3
bash ./timed.sh remote-snapshotB-after $RL snapshot --session "$B" --tail 3
bash ./timed.sh remote-sendC-after $RL send --session "$C" --text "date +%s.%N > $KL_STATE/markers/c2" --enter
sleep 2; echo "c2=$(cat "$KL_STATE/markers/c2" 2>&1)"
kiteline-agent doctor 2>&1 | grep -i "terminal\|recorder"
echo "done at $(date +%s.%3N)"
