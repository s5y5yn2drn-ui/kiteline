# 改进报告的实测记录

这里是 `docs/research/improvement-report-next.md` 所依据的实验记录、可用性测试汇总和可以重跑的脚本。报告正文自包含，不读这里也能读完；这里供想核对数字或重跑实验的人使用。

所有记录都在基线 `main` @ `6016587`（0.5.0）上取得。

## 按报告条目查找

| 条目                 | 记录                                                                         | 脚本和数据                                                                  |
| -------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| P1                   | [wait-ended-and-command.md](wait-ended-and-command.md)                       | `scripts/wait/`                                                             |
| P8                   | [recorder-stall.md](recorder-stall.md)、[recorder-exit.md](recorder-exit.md) | `scripts/recorder/`                                                         |
| C1、E3               | [event-connection.md](event-connection.md)                                   | `scripts/connection/`                                                       |
| P2                   | [git-2.23.md](git-2.23.md) 第 4 节                                           | `scripts/git/attachment-ignore.sh`                                          |
| R8                   | [file-tree-git-status.md](file-tree-git-status.md)                           | `scripts/discovery/`、`scripts/git/status-timing.sh`                        |
| R3、R5（正文 7.5）   | [git-2.23.md](git-2.23.md)                                                   | `scripts/git/`、`data/push-matrix-*.tsv`、`data/push-matrix-summary.txt`    |
| A1（`--command`）    | [wait-ended-and-command.md](wait-ended-and-command.md)                       | 原型上做的，没有可以在基线上重跑的脚本                                      |
| A1、A2（帮助和指南） | [cli-help-usability.md](cli-help-usability.md)                               | `scripts/usability/`                                                        |
| 3.1、X3 至 X7、3.5   | [feature-inventory.md](feature-inventory.md)                                 | `scripts/audit/follow.sh`、`metrics.py`、`asset-reach.py`，`data/feature-*` |
| X1、X2               | [compat-floors.md](compat-floors.md)                                         | `scripts/audit/bundle-size.mjs`                                             |
| 3.5 的 tmux          | [tmux-patch.md](tmux-patch.md)                                               | `scripts/audit/patch-dry-run.sh`                                            |
| 3.4、X8              | [cli-command-tables.md](cli-command-tables.md)                               | 没有脚本，量法见记录                                                        |

## 环境和局限

- 一个 4 核的 Linux 容器（Ubuntu 24.04），Node 22，Git 2.43.0 和从 v2.23.0 标签编译的 Git 2.23.0，Kiteline 自带的 tmux，Playwright 1.63 带的无头 Chromium。
- Kiteline 的实验从基线的独立副本构建，启动 server 和设备端 agent，状态放在私有目录里。输入是人为构造的，结论只在各记录注明的那一层成立。
- 没有经过手机、Chromium 97、Windows、macOS、真实的 agent 程序和 systemd。除了 `event-connection.md` 里注明的那一组，也没有经过浏览器。
- 有些结果来自一次性的原型（各记录里注明）。原型只回答记录里的那个问题，代码没有收录，这里用文字说明它改了什么。
- 可用性测试的测试者是语言模型扮演的，带指南一组用的指南草稿没有收录。

## 脚本怎么用

每个脚本开头的注释写了用途、前置条件和运行方式。

- `scripts/audit/` 的用法见各脚本开头的注释；提交数要在带完整历史的克隆上数。
- `scripts/git/` 只需要 Git：`GIT223` 指向 Git 2.23.0 的可执行文件，`WORK` 指向工作目录（不设则新建临时目录）。
- 其余脚本需要一份构建好的基线（`pnpm native:build`、`pnpm build`），路径由 `KITELINE_REPO` 给出。先运行 `scripts/stack/boot.sh <状态目录> [端口] [remote]`，它启动 server 和设备端 agent、登记一个工作区，并写出 `<状态目录>/env.sh`；之后的脚本用 `KL_STATE=<状态目录>` 找到它。用完运行 `scripts/stack/stop.sh <状态目录>`。
- `scripts/connection/` 里的 `.cjs` 脚本还需要 Playwright 和 Chromium。
- `scripts/recorder/` 会冻结或强行结束 recorder，只在一次性的状态目录上运行。

整理时的核对情况：

- `scripts/git/` 的 `options.sh`、`push-matrix.sh`、`push-hook-and-status.sh` 在两个 Git 版本上实际运行过，输出与记录一致；`data/` 里的两份 TSV 和汇总就是这次运行的输出，与实验当时的结果逐格相同。
- `scripts/stack/`、`scripts/wait/`、`scripts/discovery/`、`scripts/usability/`、`scripts/recorder/` 的全部脚本，以及 `scripts/connection/` 的 `probe.mjs`、`offline-check.cjs` 和 `browser-outage.cjs` 的 `stop` 模式，在一份基线上实际运行过，结果与记录相符。
- `scripts/git/attachment-ignore.sh` 在两个 Git 版本上运行过，`scripts/git/status-timing.sh` 在 Git 2.43 上运行过，输出就是记录里的数字。
- `browser-outage.cjs` 的 `offline` 和 `kill` 模式、`restart-server.sh`，在把路径改成参数之后只做过语法检查。
- `scripts/audit/` 的五个脚本都实际运行过，输出与记录一致。两个下限的各档构建要改仓库副本里的两个文件，没有收成脚本，做法写在 `compat-floors.md` 里。
- `scripts/recorder/setup.sh` 是按记录补写的：实验当时建立三个会话这一步是手工做的。
