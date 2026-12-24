#!/bin/bash
# The human has seen everything on a feature branch; then it is rebased over K upstream commits.
# Truth: nothing new to read. raw = lines a naive private baseline would show. fixed = after carrying the
# baseline over with an in-memory three-way merge (git merge-tree, no worktree or index involved).
# Usage: rebase-noise.sh <clone> <K> <samples>
set -uo pipefail
cd "$1"; K=$2; N=$3; export GIT_AUTHOR_NAME=x GIT_AUTHOR_EMAIL=x@x GIT_COMMITTER_NAME=x GIT_COMMITTER_EMAIL=x@x
churn() { git diff --numstat "$1" "$2" | awk '{s+=$1+$2} END{print s+0}'; }
n=0; clean=0; raw=0; fixed=0; zero=0; ms=0
for c in $(git rev-list --no-merges HEAD | awk 'NR%7==3'); do
  b1=$(git rev-parse -q --verify "$c~1") || continue; b0=$(git rev-parse -q --verify "$c~$((K+1))") || continue
  # Feature work as it looked before the rebase: commit c replayed onto the older base.
  seen=$(git merge-tree --write-tree --merge-base="$b1" "$b0" "$c" 2>/dev/null) || continue
  n=$((n+1)); r=$(churn "$seen" "$c^{tree}"); raw=$((raw+r))
  sc=$(git commit-tree "$seen" -p "$b0" -m seen)
  t0=$(date +%s%N); out=$(git merge-tree --write-tree --merge-base="$b0" "$sc" "$b1" 2>/dev/null); code=$?; t1=$(date +%s%N); ms=$((ms+(t1-t0)/1000000))
  f=$(churn "$(echo "$out" | head -1)" "$c^{tree}"); fixed=$((fixed+f)); [ $code = 0 ] && clean=$((clean+1)); [ "$f" = 0 ] && zero=$((zero+1))
  [ $n -ge $N ] && break
done
echo "K=$K samples=$n raw_noise_per_rebase=$((raw/n)) lines  after_carry=$((fixed/n)) lines  exactly_zero=$zero/$n  merge_clean=$clean/$n  avg=$((ms/n))ms"
