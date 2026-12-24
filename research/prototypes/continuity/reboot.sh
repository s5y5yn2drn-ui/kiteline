#!/bin/bash
# reboot.sh LAB SIGNAL : kill everything of one of my labs' device (agent, recorder, tmux servers, their programs), as a shutdown would
LAB=$1; SIG=${2:-KILL}; J=/var/tmp/kiteline-lab/$LAB/lab.json
AG=$(node -e 'const l=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(l.devices[0].pid??l.devices[0].agentPid??"")' $J)
desc(){ for c in $(pgrep -P $1); do echo $c; desc $c; done; }
ALL="$AG $(desc $AG)"
for p in $(pgrep -f "bin/tmux -S /var/tmp/kiteline-lab/$LAB/"); do ALL="$ALL $p $(desc $p)"; done
ALL=$(echo $ALL | tr ' ' '\n' | sort -un); echo "agent=$AG count=$(echo $ALL | wc -w)"
kill -$SIG $ALL 2>/dev/null; sleep 3
left=$(for p in $ALL; do [ -d /proc/$p ] && ! grep -q '^State:.Z' /proc/$p/status && echo $p; done); echo "left after 3s: $left"
[ -n "$left" ] && kill -KILL $left; true
