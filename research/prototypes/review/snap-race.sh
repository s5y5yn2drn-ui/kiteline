#!/bin/bash
# Snapshots a repository while another process edits, deletes, commits, stashes and rebases in it.
# Checks: does the snapshot fail, does it ever disturb the user's git (index.lock clashes), is .git left clean?
set -uo pipefail
work=$1; rm -rf "$work"; mkdir -p "$work/store/objects"; cd "$work"; git init -q r; cd r; git config user.email a@b.c; git config user.name t
for i in $(seq 1 400); do echo "line $i" > "f$i.txt"; done; git add -A; git commit -qm base
export GIT_ALTERNATE="$work/r/.git/objects"
( end=$((SECONDS+25)); ops=0; bad=0; while [ $SECONDS -lt $end ]; do
    i=$((RANDOM%400+1)); echo "e$RANDOM" >> "f$i.txt"; rm -f "f$((RANDOM%400+1)).txt"; echo n > "new$RANDOM.txt"
    head -c 200000 /dev/urandom | base64 > big.txt
    git add -A 2>>"$work/user.err" || bad=$((bad+1)); git commit -qm "c$ops" 2>>"$work/user.err" >/dev/null || true
    echo z >> f1.txt; git stash -q 2>>"$work/user.err" || bad=$((bad+1)); git stash pop -q 2>>"$work/user.err" || bad=$((bad+1))
    ops=$((ops+1)); done; echo "user loops=$ops failures=$bad" ) > "$work/user.out" & U=$!
ok=0; fail=0; cp .git/index "$work/store/index"
crash=0
while kill -0 $U 2>/dev/null; do
  # The store has a single owner, so a leftover lock can only come from a dead snapshot.
  [ -e "$work/store/index.lock" ] && { rm -f "$work/store/index.lock"; crash=$((crash+1)); }
  if GIT_OPTIONAL_LOCKS=0 GIT_INDEX_FILE="$work/store/index" GIT_OBJECT_DIRECTORY="$work/store/objects" GIT_ALTERNATE_OBJECT_DIRECTORIES="$GIT_ALTERNATE" git -c core.hooksPath=/dev/null add -A . 2>>"$work/snap.err" \
     && GIT_INDEX_FILE="$work/store/index" GIT_OBJECT_DIRECTORY="$work/store/objects" GIT_ALTERNATE_OBJECT_DIRECTORIES="$GIT_ALTERNATE" git write-tree >/dev/null 2>>"$work/snap.err"; then ok=$((ok+1)); else fail=$((fail+1)); fi
done; wait $U; cat "$work/user.out"; echo "snapshots ok=$ok failed=$fail stale_locks=$crash"
echo "user errors:"; sort "$work/user.err" | sed -E "s/[0-9]+/N/g" | uniq -c | sort -rn | head -5; echo "snapshot errors:"; sed -E "s/[0-9]+/N/g" "$work/snap.err" | sort | uniq -c | sort -rn | head -6
echo "user repo fsck:"; git fsck --no-dangling 2>&1 | tail -2; ls .git | tr '\n' ' '
