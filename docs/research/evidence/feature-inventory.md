# 现有功能的代码量、测试量与改动次数

这份记录是报告第 3 节（X3 到 X7，以及 3.1 的清单和 3.5）的量测依据，基线 `6016587`（0.5.0）。只收量法和量到的数字，保留、收缩还是砍掉的判断在报告正文里。

## 量法

- **历史来源。** 工作用的检出是浅克隆（88 个提交，最早是 2026-11-02），提交数不能从它上面数。另取了一份带完整历史的裸克隆：到 `6016587` 共 447 个提交，第一个提交是 2026-09-19 的 `802b1c3`。下面所有与提交有关的数字都来自这份完整历史。
- **时间窗。** 基线提交的时间是 `2026-12-06T11:00:06+08:00`。“近 30 天”从 `2026-11-06T03:00:06Z` 算起。项目开始不到 90 天，所以 90 天的窗口等于全部历史，表里不单列。全仓库 447 个提交里 193 个标题以 `fix` 开头；近 30 天 81 个提交，其中 36 个是修复。
- **归属。** `data/feature-map.txt`（479 行）把每个受版本管理的路径（文件或目录前缀）归到一个功能，标成源码（S）或测试（T）；几条前缀都匹配时取最长的。几个功能共用的代码归到“基础设施”或“工作台外壳”。文档、各包的清单、tsconfig、lint 和 prettier 配置、`pnpm-lock.yaml`、`version.json` 有意不归属。
- **行数。** 基线上文件的换行符个数；SVG、PNG、ICO 和字体文件记 0 行。
- **提交数。** 对每个文件执行 `git log 6016587 --follow -M --format='%H %cI %s' -- <文件>`，一个功能的提交是它各个文件的提交的并集；标题以 `fix` 开头的算修复提交；“最近改动”是并集里最新的提交时间。必须跟随改名：提交 `7293301`（把各工作区挪到 `packages/` 下）改了大多数文件的路径，不跟随的话 `packages/web/src` 只数得到 87 个提交。
- **网页构建产物。** 用同一份代码的构建产物（`pnpm build` 之后的 `packages/web/dist`）。Mermaid 的占比是沿 `dist/assets` 里各文件互相引用的关系，从 `index.html` 出发，比较“包含”和“跳过” `mermaid-diagram-*.js` 这个块时可达的文件和字节。
- **使用路径。** 报告 3.1 的“使用路径”一栏是按用户指南、界面代码和自述文件里的截图作的判断。项目没有使用统计，频率是推断，不是量到的。

共归属源码 63,472 行、测试 39,475 行。

重跑：

```sh
git clone --bare <origin> full.git
sh scripts/audit/follow.sh full.git 6016587 follow
python3 -I scripts/audit/metrics.py "$KITELINE_REPO" follow data/feature-map.txt 2026-12-06T11:00:06+08:00
python3 -I scripts/audit/metrics.py "$KITELINE_REPO" follow data/feature-map.txt 2026-12-06T11:00:06+08:00 files
python3 -I scripts/audit/asset-reach.py "$KITELINE_REPO/packages/web/dist" mermaid-diagram
```

前两条 `metrics.py` 的输出就是 `data/feature-metrics.tsv`（每个功能一行）和 `data/feature-files.tsv`（每个文件一行：功能、行数、提交数、修复提交数）。

## 清单

| 功能                                                    | 标识                          | 源码行（文件数） | 测试行（文件数） | 提交（全部 / 近 30 天） | 修复（全部 / 近 30 天） | 最近改动   |
| ------------------------------------------------------- | ----------------------------- | ---------------: | ---------------: | ----------------------- | ----------------------- | ---------- |
| 终端核心：会话、附着、recorder、历史、恢复、网页显示    | `terminal-core`               |      7,968（36） |      6,222（26） | 147 / 25                | 59 / 10                 | 2026-12-06 |
| 打了补丁的 tmux（补丁和 terminfo）                      | `patched-tmux`                |         521（5） |           0（0） | 7 / 1                   | 1 / 0                   | 2026-11-08 |
| 终端观察命令（`snapshot`、`send`、`wait`）              | `terminal-observation`        |         368（2） |       1,402（6） | 10 / 4                  | 2 / 0                   | 2026-12-05 |
| 程序状态与通知（OSC 7501、OSC 9 和 777、角标）          | `program-status`              |         961（7） |       1,048（5） | 16 / 10                 | 4 / 4                   | 2026-11-15 |
| 浏览器系统通知                                          | `system-notifications`        |         268（3） |         540（2） | 1 / 1                   | 0 / 0                   | 2026-11-15 |
| 终端分组与拆分                                          | `terminal-groups-splits`      |         850（4） |         534（2） | 27 / 1                  | 8 / 1                   | 2026-11-15 |
| 手机上的终端输入（按键栏、触摸选择、键盘视口）          | `mobile-terminal-input`       |       1,154（5） |         327（4） | 28 / 5                  | 10 / 2                  | 2026-11-08 |
| 撰写框与附件                                            | `terminal-compose`            |         331（2） |         206（1） | 4 / 4                   | 1 / 1                   | 2026-12-06 |
| 终端里的链接                                            | `terminal-links`              |          87（1） |         158（1） | 3 / 1                   | 1 / 1                   | 2026-11-15 |
| 终端搜索                                                | `terminal-search`             |         155（1） |           0（0） | 10 / 0                  | 4 / 0                   | 2026-11-02 |
| 会话快捷方式与终端设置                                  | `terminal-shortcuts-settings` |         255（2） |           0（0） | 14 / 0                  | 3 / 0                   | 2026-11-01 |
| 设备页的会话查找                                        | `session-finder`              |         245（1） |           0（0） | 5 / 0                   | 1 / 0                   | 2026-11-01 |
| 设备与工作区导航、添加工作区                            | `devices-workspaces-nav`      |       1,675（9） |         286（3） | 55 / 2                  | 14 / 1                  | 2026-12-05 |
| 文件浏览                                                | `file-browser`                |      2,894（40） |       1,750（9） | 93 / 11                 | 33 / 3                  | 2026-12-06 |
| 文件编辑、草稿、保存冲突                                | `file-editor-drafts`          |      3,796（22） |       2,955（8） | 89 / 14                 | 38 / 6                  | 2026-12-06 |
| Markdown 预览与 Mermaid 图表                            | `markdown-mermaid-preview`    |         431（3） |           0（0） | 8 / 1                   | 2 / 0                   | 2026-11-07 |
| 图片预览                                                | `image-preview`               |         132（1） |           0（0） | 9 / 2                   | 1 / 1                   | 2026-11-07 |
| 文件内容与文件名搜索                                    | `file-search`                 |       1,298（8） |         903（5） | 39 / 6                  | 12 / 1                  | 2026-12-06 |
| 名称查阅（F12、速览、“可能的定义”）                     | `name-lookup`                 |       1,004（5） |       1,066（4） | 3 / 3                   | 0 / 0                   | 2026-11-07 |
| 复制代码行引用                                          | `code-line-reference`         |          21（1） |          54（1） | 2 / 0                   | 0 / 0                   | 2026-10-26 |
| 文件操作（新建、改名、复制、移动、删除）                | `file-operations`             |       1,474（9） |       1,385（2） | 35 / 1                  | 9 / 1                   | 2026-12-05 |
| 上传与下载                                              | `file-transfer`               |         937（5） |         201（1） | 40 / 2                  | 8 / 1                   | 2026-12-05 |
| 文件变化监听与定时刷新                                  | `file-watch-refresh`          |         719（7） |       1,117（3） | 23 / 4                  | 5 / 2                   | 2026-12-06 |
| Git 读取：发现、状态、diff、高亮                        | `git-read-diff`               |      3,980（21） |       1,997（5） | 73 / 7                  | 26 / 2                  | 2026-12-06 |
| Git 暂存、放弃、提交与写队列                            | `git-stage-discard-commit`    |       1,553（9） |       2,091（6） | 44 / 2                  | 14 / 2                  | 2026-12-05 |
| Git 分支与历史                                          | `git-branches-history`        |       1,213（5） |           0（0） | 30 / 0                  | 4 / 0                   | 2026-11-01 |
| Git fetch、pull、push                                   | `git-remote-sync`             |         289（2） |         345（1） | 19 / 1                  | 4 / 0                   | 2026-11-08 |
| 进行中的 Git 操作（检测、继续、中止）                   | `git-in-progress`             |         327（2） |           0（0） | 15 / 1                  | 3 / 0                   | 2026-11-08 |
| 开发服务代理与端口建议                                  | `dev-service-proxy`           |         941（7） |         862（3） | 40 / 2                  | 9 / 0                   | 2026-11-08 |
| 定时任务                                                | `scheduled-tasks`             |      3,762（16） |       3,550（5） | 44 / 2                  | 15 / 0                  | 2026-11-16 |
| 远程 CLI 与网页上的 CLI 配置                            | `remote-cli`                  |      1,992（17） |       2,605（5） | 37 / 7                  | 16 / 2                  | 2026-12-06 |
| 本机 CLI 的终端与工作区命令、本机 IPC                   | `local-cli`                   |         470（3） |         662（2） | 27 / 3                  | 6 / 0                   | 2026-11-14 |
| 拥有者设置、登录、API 路由、SQLite 存储                 | `owner-auth`                  |         851（5） |         310（3） | 28 / 1                  | 8 / 1                   | 2026-11-15 |
| 设备绑定                                                | `device-binding`              |         400（3） |           0（0） | 19 / 1                  | 5 / 0                   | 2026-11-08 |
| 设备端 agent 的安装、升级、卸载                         | `agent-install-upgrade-posix` |      1,562（15） |         831（4） | 42 / 1                  | 11 / 0                  | 2026-11-08 |
| Windows 平台（原生模块、MSYS2 与 ConPTY、启动器、构建） | `windows-platform`            |      3,882（29） |         200（3） | 42 / 3                  | 16 / 1                  | 2026-11-15 |
| macOS 构建与 launchd                                    | `macos-platform`              |         282（4） |           0（0） | 14 / 0                  | 3 / 0                   | 2026-10-31 |
| Linux 打包与 Docker 镜像                                | `linux-packaging`             |         294（8） |           0（0） | 20 / 1                  | 4 / 0                   | 2026-11-08 |
| 发布流程、CI、发布包校验                                | `release-pipeline`            |      2,612（18） |         229（2） | 54 / 3                  | 14 / 1                  | 2026-12-05 |
| `check`、`doctor` 与前置条件                            | `doctor-check`                |         496（4） |           0（0） | 22 / 0                  | 5 / 0                   | 2026-10-29 |
| 中英文文案                                              | `i18n`                        |       2,005（3） |         174（2） | 95 / 15                 | 30 / 4                  | 2026-12-05 |
| 工作台外壳：布局、页面、界面组件、样式                  | `workbench-shell`             |      4,640（48） |         786（4） | 117 / 22                | 41 / 10                 | 2026-12-06 |
| 基础设施：agent 运行时、server 连接与通道、共享协议     | `infra-protocol-connections`  |      4,377（31） |      4,679（14） | 125 / 17                | 40 / 3                  | 2026-12-06 |

几处要对照着读：

- 终端观察命令的 368 行不含 recorder 的 `model.ts` 里为它服务的部分；程序状态与通知的 961 行不含 `model.ts` 和 server 的 `connections.ts` 里的相应部分。这两个文件整份计在别的功能下。
- 测试行为 0 不等于没有测试：Git 分支与历史由 Git 读取的测试覆盖；进行中的 Git 操作在 `git-sync.test.ts` 里有断言；设备绑定没有专门的测试文件；`check` 与 `doctor` 由 `agent.test.ts` 引入。
- 打了补丁的 tmux 一行是 `native/tmux/` 下的补丁和 terminfo，细节见 `tmux-patch.md`；两套 CLI 的细节见 `cli-command-tables.md`。

按修复提交数排在前面的文件（取自 `data/feature-files.tsv`）：`packages/web/src/i18n/en.ts` 和 `zh-CN.ts` 各 29，`files/file-browser.tsx` 21，`terminal/terminal-view.tsx` 19，`workbench.tsx` 18，`files/files.tsx` 18，`terminal/terminal-area.tsx` 17，`terminal/display.ts` 15。

## 几个功能的细目

带“约”的数字是在共用文件里按关键字和阅读估的，不是逐行的差分。

### Markdown 预览里的 Mermaid 图表

- 代码：`packages/web/src/files/mermaid-diagram.tsx` 81 行；`markdown-preview.tsx` 里的 `language-mermaid` 分支和延迟加载约 10 行；没有测试，不涉及协议。依赖 `mermaid@12.1.0`；`pnpm-lock.yaml` 里提到 mermaid、cytoscape、katex、dagre、d3- 的有 267 行。
- 构建产物（实测）：`dist/assets` 共 236 个文件、8,564,191 字节，从 `index.html` 全部可达；其中只经 `mermaid-diagram-*.js` 才可达的有 77 个文件、4,254,512 字节，占 49.7%。
- 改动：`mermaid-diagram.tsx` 3 个提交，没有修复提交。
- 文档：`docs/guide/usage.md` 的 Markdown 预览一节写明 `mermaid` 代码块渲染为图表、图表中的外链图片会自动加载；`docs/design/files.md` 有对应的一句。普通 Markdown 里的外部图片显示为链接，不自动加载。
- 没有量：去掉这个依赖之后 `pnpm-lock.yaml` 和安装体积各减少多少。

### 名称查阅

- 只为它存在的文件（`packages/web/src/files/`）：`code-navigation.ts` 180、`navigation-candidates.ts` 166、`navigation-query.ts` 18、`navigation-peek.tsx` 267、`navigation-tracker.ts` 373，合计 1,004 行。
- 它们的测试：`code-navigation.test.ts` 433、`navigation-candidates.test.ts` 188、`navigation-query.test.ts` 34、`navigation-tracker.test.ts` 411，合计 1,066 行。
- 接入代码分布在 `file-search.tsx`、`use-file-search.ts`（265 行）、`file-search-state.ts`（39 行）、`text-editor.tsx`、`files.tsx`、`read-only-reader.tsx` 和 `files/navigation.ts`；其中只为名称查阅服务的估计约 400 到 600 行（估计）。另有每种语言约 19 条文案。
- 历史：全部来自 2026-11-07 的四个提交。按 `git show --numstat` 统计 `src/` 和 `test/` 下的增删：

  | 提交      | 源码          | 测试        |
  | --------- | ------------- | ----------- |
  | `8e1c9e8` | +184 / −0     | +222 / −0   |
  | `5aa06f7` | +646 / −48    | +844 / −0   |
  | `3277b80` | +85 / −4      | +194 / −1   |
  | `af47b86` | +1,792 / −405 | +105 / −0   |
  | 合计      | +2,707 / −457 | +1,365 / −1 |

- 没有修复提交。设计文档写明它复用 `files.search` 的正文检索、固定 `wholeWord: true`、不解析符号绑定（`docs/design/files.md`）；设备端没有专为它写的代码。

### 定时任务

- 源码 3,762 行、16 个文件：设备端 `packages/agent/src/tasks/` 1,397 行（17 行的 `windows-bootstrap.ts` 计在 Windows 平台下）；`packages/agent/src/cli/tasks.ts` 403；`packages/shared/src/protocol/tasks.ts` 165；server 的 `task-summary.ts` 22，另有 SQLite 的 `taskSummaries` 表、`/api/tasks` 和 `store.ts`、`connections.ts` 里的相应部分；网页 `packages/web/src/tasks/` 1,775。
- 测试 3,550 行，其中 `packages/agent/test/tasks.test.ts` 2,781 行，是仓库里最大的测试文件。
- 其他表面：10 个 RPC 方法（`tasks.acknowledge`、`create`、`delete`、`get`、`list`、`pause`、`preview`、`resume`、`run`、`update`）；每种语言 116 行文案；自己的用户指南（146 行，中英各一份）和设计文档（133 行）。
- 改动：44 个提交、15 个修复；近 30 天 2 个提交、0 个修复。
- 单次计划（`schedule.kind="once"` 和 `onceStatus` 的待执行、已执行、已错过）：按关键字数，`tasks/index.ts` 里 24 行、`cli/tasks.ts` 里 18 行、网页表单和编辑器里 30 行，提到 once、missed、consumed 的测试约 80 行；用户指南有“单次计划”一节。
- server 端的离线摘要：`taskSummaries` 表、`connections.ts` 和 `store.ts` 里的摘要投影、跨离线设备的 `/api/tasks`，`packages/server/test/tasks.test.ts` 里与摘要有关的 12 行。

### 程序状态记录（OSC 7501）

- `packages/shared/src/protocol/program-status.ts` 177 行；recorder 的 `model.ts` 里的 7501 处理、记录存储和出现历史（按关键字 39 行）；`program.status` 的 recorder IPC 和 `sessions.list` 里的 `programStatus`；`sessions.wait` 的状态模式和 CLI 的 `wait --state`、`--record-id`、`--after`；网页 `workspace-status.ts`、`workspace-status-entries.ts`、`workspace-badge.tsx`（合计 304 + 400 行，约四成与状态有关，估计）；`native/tmux/program-status-query.patch` 35 行。
- 测试：`program-status.test.ts` 267 行、`state-wait.test.ts` 409 行，以及网页的状态测试的一部分（474 行）。
- 估计：只留 OSC 9 和 777 的通知，约少 450 行源码、900 行测试（估计）。
- 改动：整个“程序状态与通知”功能 16 个提交，近 30 天 10 个；4 个修复提交全部在近 30 天。
- 仓库里没有发出 OSC 7501 的东西，用户指南没有写怎样产生它。哪些程序实际发出它，这次没有核实。

### 设备页的会话查找

`packages/web/src/devices/session-finder.tsx` 245 行，在 `device-views.tsx` 里使用；没有测试，用户指南没有提到；5 个提交、1 个修复，近 30 天没有改动。不涉及 RPC（`sessions.list` 另有用处）。

### “访问端口”的候选端口

`ports.list` 一个 RPC；`packages/agent/src/http/ports.ts` 124 行（Linux 读 `/proc/net/tcp*`，macOS 调 `netstat`，Windows 走原生模块）；`native/windows/network.cc` 83 行和 `packages/shared/src/windows/native.ts` 里的 `listeningPorts` 绑定；`packages/agent/test/ports.test.ts` 130 行；`port-dialog.tsx` 里的候选列表约 40 行；`docs/design/http-access.md` 的“端口建议”一节。合计约 270 行源码、130 行测试。`ports.ts` 有 1 个修复提交。

### 进行中的 Git 操作：网页上的继续与中止

`git.continue` 和 `git.abort` 两个 RPC；`packages/agent/src/git/in-progress.ts` 共 251 行，其中 `finishOperation` 和对 rebase 待办的分类（`readSteps`、注释字符的探测、`continueBlock`）约 120 行；只为这两个确认使用的操作令牌；`packages/web/src/git/operation-bar.tsx` 里的两个按钮；`git-sync.test.ts` 里相关的 13 行和 `git-outcomes.test.ts` 的一部分。网页只能继续全是 pick 的 rebase，其余情况已经交给“在终端里继续”。15 个提交、3 个修复，没有网页测试。

### Windows 平台

专属源码 3,882 行、29 个文件，专属测试 200 行，16 个修复提交。`packages/shared/src/windows/` 之外，另有 192 行源码匹配 `win32|isWindows|windows`，30 个源文件匹配 `win32|isWindows`。CI 不在 Windows 上跑单元测试，`windows-accept` 只运行 `--version` 和 `check`。

## 局限

- 归属按文件算。`terminal-recorder/src/model.ts`、`server/src/connections.ts`、`web/src/files/file-search.tsx`、`workspace-status*.ts` 这类混合文件整份计在一个功能下。
- 测试按文件的导入和测试名归属；`agent.test.ts`、`lifecycle.test.ts`、`git-rpc.test.ts` 这类集成测试覆盖几个功能，只计一次。
- `--follow` 按文件跟随改名，遇到复制可能跟错；改动过后来被删掉的文件的提交不计。
- 没有运行测试，也没有运行应用；除构建产物的体积外，这里的数字都不依赖运行时行为。
- Windows 和 macOS 各有多少用户、各功能实际用得多频繁，都没有数据。
