#!/bin/bash
B=/tmp/claude-0/s/719184418406/scratchpad/continuity; LAB=cproto; . $B/bin/env1.sh; . $B/bin/helpers.sh; EXTRA='{}'
RD=/var/tmp/kiteline-lab/cproto/r1
kill -TERM $(agentpid) 2>/dev/null; sleep 1; rm -rf /var/tmp/kiteline-lab/cproto/device1/terminals $RD/[0-9a-f]*[0-9a-f]; up 0; ready
C=$(mk cc "claude --model haiku --disallowedTools SendMessage,ListAgents"); D=$(mk dev "$B/bin/resume-wrap python3 -m http.server 8118"); S=$(mk shell "bash -l"); sleep 6
n=0; check(){ sleep 7; q="What was the latest code word? Reply with only the code word."; say $C "$q"; sleep 8; echo "  claude: $(snap $C | grep -v '^ *$' | grep '^●' | tail -1)   dev: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8118/)  ids kept: $(list | awk '{print $1}' | grep -cE "$C|$D")/2  shell: $(list | grep -c $S)"; }
teach(){ n=$((n+1)); say $C "The latest code word is now FRUIT-$1. Reply with just: noted"; sleep 7; rec $C $D; }
teach 11; echo "== A all SIGKILL"; $B/bin/reboot.sh cproto KILL; sleep 9; up 2; check
teach 22; echo "== B all SIGTERM at once"; $B/bin/reboot.sh cproto TERM; up 2; check
teach 33; echo "== C programs die 300ms before the agent"; AG=$(agentpid); killprog $C $D; sleep .3; kill -TERM $AG; sleep 2; up 2; check
teach 44; echo "== D power loss and the run directory is cleared (tmpfs)"; $B/bin/reboot.sh cproto KILL; rm -rf $RD; mkdir -m 700 $RD; sleep 9; up 2; check
echo "== E user quits claude: must not come back"; say $C "/exit"; sleep 4; list; rec $C; kill -TERM $(agentpid); sleep 1; sleep 31; up 1; list
echo "C=$C D=$D S=$S" > $B/ids-cproto.env; tail -3 /var/tmp/kiteline-lab/cproto/agent1.log
