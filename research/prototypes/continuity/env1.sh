LAB=${LAB:-continuity}; DEV=${DEV:-0}
eval $(node -e '
const s=JSON.parse(require("fs").readFileSync("/var/tmp/kiteline-lab/'$LAB'/lab.json"));const d=s.devices['$DEV'];
console.log(`export KITELINE_AGENT_HOME=${d.home} KITELINE_AGENT_RUN_DIR=${d.env.KITELINE_AGENT_RUN_DIR} W=${d.workspace.id} APID=${d.pid} KSRC=${s.source}`)')
B=/tmp/claude-0/s/719184418406/scratchpad/continuity
CLIS=/tmp/claude-0/s/719184418406/scratchpad/clis/node_modules/.bin
TMUXB=/home/user/kiteline/dist/native/bin/tmux
k() { node $KSRC/packages/agent/dist/main.js "$@"; }
mk() { k terminal create --workspace $W --name "$1" --command "$2" --json | node -pe 'JSON.parse(require("fs").readFileSync(0)).result.id'; }
snap() { k terminal snapshot --workspace $W --session $1 2>/dev/null; }
meta() { k terminal snapshot --workspace $W --session $1 2>&1 >/dev/null; }
list() { k terminal list --workspace $W --json | node -pe 'JSON.parse(require("fs").readFileSync(0)).result.sessions.map(x=>[x.id,x.name,x.state,x.webStatus,x.historyGap,x.webReason||""].join(" | ")).join("\n")'; }
key() { k terminal send --workspace $W --session $1 --key "$2" >/dev/null; }
txt() { k terminal send --workspace $W --session $1 --text "$2" ${3:+--enter} >/dev/null; }
