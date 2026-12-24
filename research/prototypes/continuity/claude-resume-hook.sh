#!/bin/sh
# Claude Code SessionStart hook: tells an OSC 7577 terminal how to reopen this conversation.
[ -n "$OSC7577_TOKEN" ] || exit 0
input=$(cat)
id=$(printf '%s' "$input" | sed -n 's/.*"session_id"[: ]*"\([0-9a-f-]*\)".*/\1/p')
[ -n "$id" ] || exit 0
owner=$PPID
# climb from the hook's shell to the claude process that owns the terminal
while [ "$owner" -gt 1 ] && ! grep -q '^claude' /proc/$owner/comm 2>/dev/null; do owner=$(awk '{print $4}' /proc/$owner/stat); done
b64() { printf '%s' "$1" | base64 | tr -d '\n'; }
body="pid=$owner:time=$(date +%s):argv=$(b64 claude),$(b64 --disallowedTools),$(b64 SendMessage,ListAgents),$(b64 --resume),$(b64 "$id"):cwd=$(b64 "$PWD")"
mac=$(printf '%s:%s' "$body" "$OSC7577_TOKEN" | sha256sum | cut -c1-64)
printf '\033]7577;%s:mac=%s\033\\' "$body" "$mac" > "$(readlink /proc/$owner/fd/1)" 2>/dev/null || echo "no tty for $owner" >> /tmp/claude-0/s/719184418406/scratchpad/continuity/logs/hook.err
echo "$(date +%T) $id owner=$owner cwd=$PWD" >> /tmp/claude-0/s/719184418406/scratchpad/continuity/logs/hook.log
