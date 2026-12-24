#!/bin/bash
# flood.sh LAB agent|recorder|both : kill -9 during heavy output; do the programs keep running, does the session come back?
LAB=$1; WHAT=$2; B=/tmp/claude-0/s/719184418406/scratchpad/continuity; . $B/bin/env1.sh; . $B/bin/helpers.sh; EXTRA='{}'
P=$B/logs/progress; mkdir -p $P; rm -f $P/*
cat > $B/bin/loop.py <<'PY'
import sys,time
f,mode=sys.argv[1:3]; i=0; line="".join(chr(0x4e00+j) for j in range(20))
while True:
    if mode=="flood": sys.stdout.write((f"\x1b[3{i%7+1}m{i} {line}\x1b[0m\n")*200)
    elif mode=="line": sys.stdout.write(f"{i}\n")
    sys.stdout.flush(); i+=1; open(f,"w").write(str(i))
    if mode!="flood": time.sleep(1)
PY
for m in flood1 flood2 line idle; do eval "$m=$(mk $m "python3 $B/bin/loop.py $P/$m ${m%[12]}")"; done; sleep 3
prog(){ for m in flood1 flood2 line idle; do a=$(cat $P/$m); sleep .8; b=$(cat $P/$m); [ "$a" != "$b" ] && echo -n "$m:runs " || { sleep 1; [ "$(cat $P/$m)" != "$a" ] && echo -n "$m:runs " || echo -n "$m:STUCK "; }; done; echo; }
echo "before: $(prog)"; AG=$(agentpid); RP=$(pgrep -P $AG -f terminal-recorder | head -1)
case $WHAT in recorder) kill -9 $RP;; agent) kill -9 $AG;; both) kill -9 $AG $RP;; esac
sleep 5; echo "5s after kill -9 $WHAT: $(prog)"; echo "  recorder process left: $(kill -0 $RP 2>/dev/null && echo yes || echo no); orphan control clients: $(pgrep -f -- "-S /var/tmp/kiteline-lab/$LAB/.*-C (new|attach)-session" | while read p; do [ "$(ps -o ppid= -p $p | tr -d ' ')" = 1 ] && [ "$(cut -d' ' -f1 /proc/$p/stat)" ] && echo $p; done | wc -l)"
if [ $WHAT = recorder ]; then for i in $flood1 $flood2 $line $idle; do node $B/bin/rpc.mjs $LAB 0 sessions.recover "{\"workspaceId\":\"$W\",\"sessionId\":\"$i\"}" | cut -c1-160; done; sleep 4; else sleep 7; up 4; sleep 2; fi
echo "after recovery: $(prog)"; list
for i in $flood1 $flood2 $line $idle; do k terminal end --workspace $W --session $i 2>&1 | grep -v ended; done
