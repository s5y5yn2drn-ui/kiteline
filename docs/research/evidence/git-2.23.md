# Git 2.23.0 与 2.43 的对照：选项可用性，新分支的第一次推送

对应报告条目：R3、R5，以及正文 7.5 的表。这些是 Git 本身的行为，与 Kiteline 的版本无关；“设备端 agent 用了哪些选项”一节读的是基线 `main` @ `6016587`（0.5.0）的源码。

## 问题

1. Kiteline 的最低版本 Git 2.23 上，报告里用到或提到的选项哪些可用，行为与 2.43 有什么不同。
2. 当前分支没有上游时，不带参数的 `git push --porcelain` 在各种配置下成功还是失败，失败时能不能从退出码和标准输出看出原因。
3. Kiteline 读状态所用的 `status` 命令在 2.23.0 上是否可用。

## 环境

- Git 2.43.0（Ubuntu 24.04 自带）和从 v2.23.0 标签编译的 Git 2.23.0。编译的只有 Git 本体。
- 每个版本用私有的 `HOME`，设 `GIT_CONFIG_NOSYSTEM=1`、`LC_ALL=C`。远端都是本地路径的裸仓库。
- 只到 Git 命令行，没有经过 Kiteline 的任何一层。
- 第 1 到 3 节的三个脚本都在两个版本上重新运行过，输出与这里记录的一致（对象 ID、进程号和时间戳除外）。

## 1. 选项可用性

脚本：`scripts/git/options.sh <223|243>`。逐条打印命令、退出码、标准输出和标准错误。

| 项                                                                                                                              | 2.23.0 上                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `worktree add --no-track -b`、`worktree remove`、`worktree prune`、`worktree list --porcelain`                                  | 可用。`worktree list -z` 不可用（退出码 129，`unknown switch 'z'`）；2.43 上可用，但必须与 `--porcelain` 一起。路径含换行时 porcelain 输出被拆成两行；`.git/worktrees/*/gitdir` 一个文件只放一个路径。主 worktree 的路径在 2.23.0 上没有解析符号链接，2.43 是解析过的 |
| `for-each-ref %(worktreepath)`                                                                                                  | 可用                                                                                                                                                                                                                                                                  |
| `update-ref -d <ref> <旧值>`、`merge-base --`、`diff --name-status -M -z`、`ls-files --others --exclude-standard -z`、`diff -w` | 可用。只有空白改动的文件，`diff -w --stat` 在 2.23.0 上仍然列出（计 0 行），2.43 不列                                                                                                                                                                                 |
| `fetch --no-tags --no-auto-gc`                                                                                                  | 可用。`--no-write-fetch-head` 和 `--no-auto-maintenance` 不可用                                                                                                                                                                                                       |
| `fetch` 拒绝更新其他 worktree 检出的分支                                                                                        | 不保护。`fetch origin master:other` 以 0 退出并移动了另一个 worktree 检出的分支，那个 worktree 随即显示出改动；当前 worktree 检出的分支受保护                                                                                                                         |
| `--end-of-options`                                                                                                              | 不可用。`merge-base` 和 `log` 报错；`rev-parse --verify --end-of-options --git-dir` 不报错也不起作用，标准输出先打出 `.git`                                                                                                                                           |
| `rev-parse --path-format=absolute`                                                                                              | 不可用，也不报错：把这个选项原样打印成输出的第一行，后面仍是相对路径                                                                                                                                                                                                  |
| trace2 事件里 hook 的 `child_start`                                                                                             | 可用，带 `child_class:"hook"` 和 `hook_name`。详见下                                                                                                                                                                                                                  |
| `push.autoSetupRemote`                                                                                                          | 被忽略，没有上游的推送照样以 128 失败                                                                                                                                                                                                                                 |

hook 的 trace2 事件（`scripts/git/push-hook-and-status.sh`，pre-commit 的情形在 `options.sh` 里）：两个版本上 pre-commit 和 pre-push 都有 `child_start`（带 `child_class:"hook"` 和 `hook_name`）和对应的 `child_exit`（带 `child_id`、退出码和 `t_rel`，不带 hook 的名字）。子进程继承了事件文件，一次成功的推送里 `child_start` 来自 3 个不同的 `sid`，`child_id` 会重复，所以配对要同时看 `sid` 和 `child_id`。2.43 对 pre-commit 另有 `category:"hook"` 的区间事件，对 pre-push 没有；2.23.0 两者都没有。

## 2. 没有上游时的推送：配置矩阵

脚本：`scripts/git/push-matrix.sh <223|243>`，汇总用 `scripts/git/push-matrix-summary.py`。原始结果在 `data/push-matrix-2.23.tsv`、`data/push-matrix-2.43.tsv`，汇总在 `data/push-matrix-summary.txt`。

设置：`origin` 和 `fork` 两个本地裸仓库，各有 `master`；在 `origin` 的克隆里用 `checkout --no-track -b nb origin/master` 建分支并提交一次。组合是：

- `push.default`：不设、`simple`、`upstream`、`current`、`matching`、`nothing`（6 种）
- 上游：没有，或者 `branch.nb.remote=origin` 加 `branch.nb.merge=refs/heads/nb`（2 种）
- 推送远端：不设、`remote.pushDefault=fork`、`remote.pushDefault=origin`、`branch.nb.pushRemote=fork`（4 种）
- 两个远端的 refspec：没有、`remote.<名>.push=refs/heads/*:refs/heads/*`、`remote.<名>.mirror=true`（3 种）
- `push.autoSetupRemote`：不设、`true`（2 种）

每个版本 288 组（不计 `push.autoSetupRemote` 这一维是 144 组）。每组执行两次不带参数的 `git push --porcelain`：一次用真实的远端，记录退出码、标准输出是否为空、哪个远端收到了 `refs/heads/nb`；一次把两个远端的地址换成不存在的路径，按标准错误分类：U 是没有上游，T 是推送远端不是上游所在的远端，N 是 `push.default` 为 `nothing`，C 是“不像一个 Git 仓库”，说明已经去联系远端。

没有上游、不设 `push.autoSetupRemote` 时的结果（格式：退出码/接收方/换成假远端时的分类；两个版本只有标 † 的格子不同）：

| `push.default` | 不设推送远端    | `pushDefault=origin` | `pushDefault=fork` 或 `branch.nb.pushRemote=fork` | 推送远端有 push refspec 或 mirror |
| -------------- | --------------- | -------------------- | ------------------------------------------------- | --------------------------------- |
| 不设、`simple` | 128/无/U        | 128/无/U             | 0/fork/C                                          | 0/收到/C                          |
| `upstream`     | 128/无/U        | 128/无/U             | 128/无/U（2.43 为 T†）                            | 0/收到/C                          |
| `current`      | 0/origin/C      | 0/origin/C           | 0/fork/C                                          | 0/收到/C                          |
| `matching`     | 0/没有推 `nb`/C | 同左                 | 同左                                              | 0/收到/C                          |
| `nothing`      | 128/无/N        | 128/无/N             | 128/无/N                                          | 0/收到/C                          |

- 有上游时：不设、`simple`、`upstream`、`current` 都以 0 成功；`upstream` 加上推送远端为 `fork` 时以 128 失败，失败发生在联系远端之前（两个版本都是 T）；`matching` 以 0 退出但不推 `nb`；`nothing` 是 128/N。
- `push.autoSetupRemote`（只在 2.43 上生效，†）：没有上游时，不设、`simple`、`upstream` 在推送远端就是 `origin` 的情况下都变成 0 并推到 `origin`；`upstream` 加推送远端为 `fork` 仍以 128 失败（T）。2.23.0 上与不设时完全相同。
- 每个版本的 288 组里，以非零退出的（2.23.0 有 36 组，2.43 有 30 组）标准输出全是空的；以 0 退出的（252 组和 258 组）标准输出全不空。失败的退出码都是 128。

由此得到的几点：

- 没有上游、`push.default` 是 `nothing`、推送远端不是上游所在的远端，这几种失败的退出码都是 128，标准输出都是空的，只有标准错误的文案不同；2.43 和 2.23.0 对同一种情形的文案也可能不同（上表的 †）。只看退出码和标准输出分不清原因。
- TSV 里的 `predicate` 一列标出满足这组条件的组合：没有上游，`push.default` 是不设、`simple` 或 `upstream`，没有 `push.autoSetupRemote`，推送远端没有 push refspec 或 mirror。每个版本有 12 组满足，其中 4 组以 0 成功：`push.default` 不设或 `simple`，推送远端是 `fork`（`remote.pushDefault=fork` 或 `branch.nb.pushRemote=fork`），新分支被推到了 `fork`。也就是说按这组配置条件预判“必然失败”有反例；`simple` 的情形还要再加上“推送远端就是抓取远端”才成立。
- `matching` 以 0 退出、标准输出不空，但新分支没有推上去，它只推远端已有同名分支的分支。

## 3. Kiteline 读状态的命令

脚本：`scripts/git/push-hook-and-status.sh`。

`git --no-pager --no-optional-locks -c color.ui=false status --porcelain=v2 -z --branch --untracked-files=all --ignore-submodules=none` 在 2.23.0 上以 0 退出，输出 `# branch.oid`、`# branch.head`、`1 .M`、`1 D.`、`1 A.` 条目，以及未跟踪文件（未跟踪的目录展开到文件）。2.43 的输出逐行相同。把一个文件的修改时间改到 2001 年之后，带 `--no-optional-locks` 的 `status` 没有改写 `.git/index`，不带的改写了；两个版本相同。

## 4. 工作区内自带忽略规则的目录

对应报告条目：P2。脚本：`scripts/git/attachment-ignore.sh`（用 `GIT` 指定要测的可执行文件）。

在一个有一次提交的临时仓库里建 `.kiteline-attachments/session-1/shot.png`，并在 `.kiteline-attachments/` 下放一个内容只有一行 `*` 的 `.gitignore`。在 2.23.0 和 2.43.0 上结果相同：

- `git status --porcelain --untracked-files=all` 的输出是空的。
- `git add -A` 之后，`git diff --cached --name-only` 的输出是空的。
- `git ls-files --others --exclude-standard` 的输出是空的。

## 设备端 agent 用了哪些选项（读基线源码）

- 最低版本是 2.23：`packages/agent/src/prerequisites.ts`。
- `--end-of-options`、`--path-format`、`--no-write-fetch-head`、`--no-auto-maintenance`、`worktree list -z`、`autoSetupRemote` 在 `packages/agent/src` 和 `packages/shared/src` 里都没有用到。
- 上表里实际用到的只有 `for-each-ref` 的 `%(worktreepath)`（`packages/agent/src/git/history.ts`）。它拿这个路径与主 worktree 的路径做字符串比较；经符号链接进入工作目录时，2.23.0 上两者可能对不上。这一点是推断，没有测。
- 同步是 `git fetch`、`pull` 和 `push --porcelain`（`packages/agent/src/git/remotes.ts`），不带改变推送目标的参数。

## 局限

- `submodule` 这类脚本命令和 HTTPS、SSH 远端没有覆盖。
- 矩阵没有包含 `branch.<分支>.remote` 有值而没有 `merge` 的情形。
- 只有一个远端又不叫 `origin` 时，Git 取的默认抓取远端与 `remotes.ts` 的取法是否一致，没有验证。
