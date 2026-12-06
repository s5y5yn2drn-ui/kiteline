# 用途：recorder 实验共用的函数。先 source <状态目录>/env.sh，再 source 本文件。
# 前置：stack/boot.sh 已启动一套基线（需要远程 CLI 的脚本要用 remote 参数启动）；Linux 的 /proc。
# 运行：source lib.sh
WS=${KL_WS:?source env.sh first}
M=$KL_STATE/markers
mkdir -p "$M"
mk() { # mk NAME MODE(heavy|slow|trickle|yes|urandom|idle)：新建会话并启动一个把计数写进 $M/NAME 的循环
  local s cmd
  s=$(kiteline-agent terminal new --workspace "$WS"); sleep 1.5
  case $2 in
    heavy) cmd="i=0; while :; do i=\$((i+1)); echo \$i > $M/$1; seq 1 3000; done";;
    slow) cmd="i=0; while :; do i=\$((i+1)); echo \$i > $M/$1; echo line \$i; sleep 1; done";;
    trickle) cmd="i=0; while :; do i=\$((i+1)); echo \$i > $M/$1; echo l \$i; sleep 0.2; done";;
    yes) cmd="i=0; while :; do i=\$((i+1)); echo \$i > $M/$1; yes | head -c 200000; done";;
    urandom) cmd="i=0; while :; do i=\$((i+1)); echo \$i > $M/$1; head -c 100000 /dev/urandom | base64; done";;
    idle) cmd="";;
  esac
  [ -n "$cmd" ] && kiteline-agent terminal send --workspace "$WS" --session "$s" --text "$cmd" --enter >/dev/null
  echo "$s"
}
samp() { # samp NAME SECONDS：每 0.5 秒读一次计数，打印首尾
  local n=$(( $2 * 2 )) out="" v
  for _ in $(seq $n); do v=$(cat "$M/$1" 2>/dev/null); out="$out $v"; sleep 0.5; done
  echo "$1:$out" | awk '{printf "%s first=%s last=%s n=%d\n",$1,$2,$NF,NF-1}'
}
# 这个状态目录下的 recorder 进程号
recpid() { pgrep -f 'terminal-recorder/dist/main.js' | while read -r p; do tr '\0' '\n' < "/proc/$p/environ" 2>/dev/null | grep -q "^KITELINE_AGENT_RUN_DIR=$KL_STATE/run" && echo "$p"; done; }
# 这个状态目录下的 tmux 进程：进程号、父进程、状态、comm（tmux: client 或 tmux: server）、会话目录
tm() { for p in $(pgrep tmux); do c=$(tr '\0' ' ' <"/proc/$p/cmdline" 2>/dev/null); case "$c" in *"$KL_STATE"*) printf '%s ppid=%s %s [%s] %s\n' "$p" "$(awk '/^PPid/{print $2}' "/proc/$p/status")" "$(awk '/^State/{print $2}' "/proc/$p/status")" "$(cat "/proc/$p/comm")" "$(echo "$c" | grep -o 'run/[0-9a-f]*/' | head -1)";; esac; done; }
pinfo() { for p in "$@"; do [ -d "/proc/$p" ] || { echo "$p gone"; continue; }; echo "pid=$p ppid=$(awk '/^PPid/{print $2}' "/proc/$p/status") state=$(awk '/^State/{print $2}' "/proc/$p/status") wchan=$(cat "/proc/$p/wchan")"; ls -l "/proc/$p/fd" 2>/dev/null | awk 'NR>1{print "  fd "$9" -> "$11}'; done; }
