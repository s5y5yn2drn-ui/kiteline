#!/bin/bash
# run a command with CLAUDE*/ANTHROPIC-ish env removed except what is needed for auth
args=()
while IFS='=' read -r k _; do
  case "$k" in
    CLAUDE_CODE_*|CLAUDE_*|CLAUDECODE|CLAUDE) args+=(-u "$k");;
  esac
done < <(env | grep -E '^[A-Za-z_]+=' )
exec env "${args[@]}" "$@"
