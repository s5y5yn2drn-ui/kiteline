LAB=$1; . /tmp/claude-0/s/719184418406/scratchpad/continuity/bin/env1.sh
rm -f $B/ticks-$LAB.log $B/repo/marker.txt
C=$(mk cc "claude --model haiku --disallowedTools SendMessage,ListAgents"); H=$(mk web "python3 -m http.server ${2:-8118}"); T=$(mk ticks "i=0; while :; do echo tick \$i >> $B/ticks-$LAB.log; echo tick \$i; i=\$((i+1)); sleep 0.1; done"); L=$(mk hist "bash --norc"); sleep 1; txt $L "python3 $B/bin/mkload.py" 1; echo "C=$C H=$H T=$T L=$L" | tee $B/ids-$LAB.env; sleep 5; snap $C | tail -8
