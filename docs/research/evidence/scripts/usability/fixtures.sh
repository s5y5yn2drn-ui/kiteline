#!/bin/bash
# 用途：建立可用性测试用的工作区、三个夹具程序和四个会话（宿主、空闲、等待回答的 deploy、工作中的 indexer）。
# 前置：stack/boot.sh 已启动一套基线；需要 git。
# 运行：bash fixtures.sh <状态目录>
set -u
S="$1"; source "$S/env.sh"
W="$S/ws/shop"; mkdir -p "$W" "$S/markers" "$S/bin"
cd "$W"; git init -q -b main . ; git config user.email t@example.invalid; git config user.name t
cat > ci-check.sh <<'EOT'
#!/bin/sh
echo "ci: lint ok"
sleep 2
echo "ci: 14 tests run, 2 failed (token QX-4471)"
exit 7
EOT
cat > deploy.sh <<'EOT'
#!/bin/sh
# Stand-in for an agent CLI that asks a question and reports its state in-band.
b64() { printf '%s' "$1" | base64 | tr -d '\n'; }
printf 'Preparing release 2.4.1...\n'
printf '\033]7501;state=blocked:kind=question:msg=%s\007' "$(b64 'Deploy to staging?')"
printf 'Deploy to staging? [y/N] '
read ans
printf '%s\n' "$ans" > "$KL_MARKERS/deploy-answer.txt"
printf '\033]7501;state=working:msg=%s\007' "$(b64 'deploying')"
if [ "$ans" = y ]; then sleep 1; echo "Deployed 2.4.1 to staging."; printf '\033]7501;state=done:msg=%s\007' "$(b64 'deployed')"; else echo "Aborted."; printf '\033]7501;state=error:msg=%s\007' "$(b64 'aborted')"; fi
exec sleep 100000
EOT
cat > indexer.sh <<'EOT'
#!/bin/sh
b64() { printf '%s' "$1" | base64 | tr -d '\n'; }
printf '\033]7501;state=working:msg=%s\007' "$(b64 'indexing')"
i=0; while :; do i=$((i+1)); echo "indexed batch $i"; sleep 3; done
EOT
chmod +x ci-check.sh deploy.sh indexer.sh
echo hello > README.md; git add -A; git commit -q -m init
git worktree add -q -b feature/login "$S/ws/shop-login" 2>/dev/null
REAL=$(realpath "$W")
WS=$(klrpc workspaces.add "{\"absolutePath\":\"$REAL\"}" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).result.id))')
export KL_MARKERS="$S/markers"
new() { kiteline-agent terminal new --workspace "$WS"; }
HOST=$(new); IDLE=$(new); DEP=$(new); IDX=$(new)
sleep 2
kiteline-agent terminal send --workspace "$WS" --session "$DEP" --text "KL_MARKERS=$S/markers ./deploy.sh" --enter >/dev/null
kiteline-agent terminal send --workspace "$WS" --session "$IDX" --text "./indexer.sh" --enter >/dev/null
cat >> "$S/env.sh" <<EOT
export KL_WS="$WS" KITELINE_WORKSPACE_ID="$WS" KL_HOST_SESSION="$HOST" KL_IDLE="$IDLE" KL_DEPLOY="$DEP" KL_INDEXER="$IDX" KL_WSPATH="$REAL" KL_WORKTREE="$(realpath "$S/ws/shop-login")"
EOT
echo "ws=$WS host=$HOST idle=$IDLE deploy=$DEP indexer=$IDX"
