#!/bin/bash
S34=/home/user/kiteline/dist/native/bin/tmux; S35=/var/tmp/kl-cont/src/tmux-3.5a/tmux; S38=/var/tmp/kl-cont/src/tmux-3.8/tmux; T=$(mktemp -d /var/tmp/kl-cont/x.XXXX)
try(){ sname=$1; srv=$2; cname=$3; cli=$4; k=$T/$sname-$cname; printf 'set -g program-status on\nset -g default-terminal tmux-256color\n' > $k.conf
 env -u TMUX $srv -S $k -f $k.conf -u new-session -d -s kiteline -x 80 -y 24 'printf "\033[31mred 中文\033[0m\n"; exec cat' 2>/dev/null; sleep .3
 a=$($cli -S $k list-panes -a -F '#{pane_id} #{pane_dead} #{pane_width}' 2>&1 | head -1)
 b=$($cli -S $k capture-pane -p -e -J -S - -E - 2>&1 | head -1 | cat -v)
 c=$( (sleep .3; echo 'display-message -p "hello #{version}"'; sleep .3; echo 'send-keys -H 68 69 0a'; sleep .4) | timeout 3 $cli -S $k -u -C attach-session -f flow-control -t kiteline 2>&1 | tr -d '\r' | grep -E '^(hello|%output|%error|%exit)' | cat -v | head -4 | tr '\n' '|')
 d=$(timeout 3 $cli -S $k -C attach-session -f flow-control -t kiteline < <(echo 'list-clients -F "#{client_flags}"'; sleep .4) 2>/dev/null | grep -o 'flow-control[^ ]*' | head -1)
 e=$(printf 'pasted' | $cli -S $k load-buffer - 2>&1; $cli -S $k show-buffer 2>&1)
 f=$(python3 - "$cli" "$k" <<'PY'
import pty,os,sys,time,select
pid,fd=pty.fork()
if pid==0: os.environ["TERM"]="xterm-256color"; os.execv(sys.argv[1],["tmux","-S",sys.argv[2],"attach"])
t=time.time(); out=b""
while time.time()-t<1.2:
    r,_,_=select.select([fd],[],[],.1)
    if r:
        try: out+=os.read(fd,65536)
        except OSError: break
os.kill(pid,15); print("attach-ok" if "red".encode() in out else "attach-FAIL "+repr(out[:80]))
PY
)
 echo "server $sname ← client $cname | panes: $a | capture: $b | control: $c | flags: ${d:-none} | buffer: $e | $f"; $srv -S $k kill-server; }
try 3.8 $S38 3.8 $S38; rm -rf $T
