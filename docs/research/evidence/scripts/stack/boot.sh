#!/bin/bash
# 用途：从一份构建好的 Kiteline 基线启动 server 和设备端 agent，状态放在私有目录里，
#       并登记一个工作区；其余脚本都先 source 它生成的 env.sh。
# 前置：KITELINE_REPO 指向已执行过 pnpm native:build 和 pnpm build 的仓库；需要 node、curl。
#       状态目录的路径要短（agent 的运行目录里有 unix socket）。
# 运行：KITELINE_REPO=... bash boot.sh <状态目录> [端口] [remote]
#       第三个参数为 remote 时，另外为远程 CLI（kiteline）登录。
set -u
REPO="${KITELINE_REPO:?set KITELINE_REPO to a built Kiteline checkout}"
STATE="${1:?usage: boot.sh <state-dir> [port] [remote]}"
PORT="${2:-18080}"
REMOTE="${3:-}"
mkdir -p "$STATE"
STATE="$(cd "$STATE" && pwd)"
export LANG=C.UTF-8 LC_ALL=C.UTF-8 KITELINE_AGENT_RUN_DIR="$STATE/run"
export KITELINE_DATA_DIR="$STATE/server" KITELINE_LISTEN_ADDR="127.0.0.1:$PORT"
export KITELINE_AGENT_HOME="$STATE/agent" HOME="$STATE/home"
mkdir -p "$HOME" "$STATE/ws/w" "$STATE/markers"
cd "$REPO" || exit 1
VER=$(node -e 'console.log(JSON.parse(require("fs").readFileSync("packages/shared/src/version.json","utf8")).version)')
nohup node packages/server/dist/main.js serve > "$STATE/server.log" 2>&1 &
echo $! > "$STATE/server.pid"
for _ in $(seq 50); do grep -q "setup token" "$STATE/server.log" && break; sleep 0.2; done
SETUP=$(grep -o "setup token: .*" "$STATE/server.log" | cut -d' ' -f3)
# 一次性的本地登录口令，只存在这个状态目录里
(umask 077; head -c 18 /dev/urandom | base64 > "$STATE/password")
PW=$(cat "$STATE/password")
O="http://127.0.0.1:$PORT"
H=(-H "origin: $O" -H "content-type: application/json" -H "x-kiteline-version: $VER")
curl -s -c "$STATE/cookies" "${H[@]}" -d "{\"setupToken\":\"$SETUP\",\"password\":\"$PW\"}" "$O/api/setup" > "$STATE/setup.json"
curl -s -b "$STATE/cookies" "${H[@]}" -X POST "$O/api/bindings?appVersion=$VER" > "$STATE/binding.json"
CODE=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).code)' "$STATE/binding.json")
node packages/agent/dist/main.js check > "$STATE/agent-check.log" 2>&1; echo "agent check exit=$?"
printf '%s\n' "$CODE" | node packages/agent/dist/main.js bind --server "$O" > "$STATE/agent-bind.log" 2>&1; echo "agent bind exit=$?"
nohup node packages/agent/dist/main.js run > "$STATE/agent.log" 2>&1 &
echo $! > "$STATE/agent.pid"
sleep 2
curl -s -b "$STATE/cookies" "${H[@]}" "$O/api/devices?appVersion=$VER" > "$STATE/devices.json"
DEVICE=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).devices[0].id)' "$STATE/devices.json")
cat > "$STATE/env.sh" <<EOT
export LANG=C.UTF-8 LC_ALL=C.UTF-8 KITELINE_AGENT_RUN_DIR="$STATE/run"
export KITELINE_DATA_DIR="$STATE/server" KITELINE_LISTEN_ADDR="127.0.0.1:$PORT" KITELINE_AGENT_HOME="$STATE/agent" HOME="$STATE/home"
export KL_REPO="$REPO" KL_STATE="$STATE" KL_ORIGIN="$O" KL_VERSION="$VER" KL_DEVICE="$DEVICE"
kiteline-agent() { node "$REPO/packages/agent/dist/main.js" "\$@"; }
kiteline() { node "$REPO/packages/cli/dist/main.js" "\$@"; }
klrpc() { curl -s -b "\$KL_STATE/cookies" -H "origin: \$KL_ORIGIN" -H "content-type: application/json" -d "{\\"id\\":\\"\$(cat /proc/sys/kernel/random/uuid)\\",\\"method\\":\\"\$1\\",\\"params\\":\$2}" "\$KL_ORIGIN/api/devices/\$KL_DEVICE/rpc?appVersion=\$KL_VERSION"; }
klapi() { curl -s -b "\$KL_STATE/cookies" -H "origin: \$KL_ORIGIN" -H "content-type: application/json" "\${@:2}" "\$KL_ORIGIN\$1?appVersion=\$KL_VERSION"; }
EOT
# shellcheck disable=SC1091
source "$STATE/env.sh"
WS=$(klrpc workspaces.add "{\"absolutePath\":\"$(realpath "$STATE/ws/w")\"}" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).result.id))')
echo "export KL_WS=\"$WS\" KITELINE_WORKSPACE_ID=\"$WS\"" >> "$STATE/env.sh"
if [ "$REMOTE" = remote ]; then
  klapi /api/credentials -d "{\"name\":\"evidence\",\"deviceIds\":[\"$DEVICE\"],\"expiresAt\":null}" \
    | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).token))' \
    | kiteline auth login --server "$O" --token-stdin > /dev/null
  echo "remote CLI login exit=$?"
fi
echo "version=$VER device=$DEVICE workspace=$WS state=$STATE"
