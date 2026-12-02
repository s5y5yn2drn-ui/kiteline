# Kiteline 同类项目调研：值得吸收的特性

调研日期：2026-12-01 至 2026-12-02。Kiteline 基线：`main` @ `eb48287`。

## 1. 结论

本次源码与文档调研识别出若干值得在 Kiteline 验证的机制，都能在不耦合任何 harness 的前提下做。调研没有运行这些项目，也没有在相同条件下比较各项目的终端可靠性，所以不对它们做整体排名。

值得吸收的东西集中在五个方面：教 agent 使用工作台的方式、从看 diff 到把反馈交给 agent 的评审回路、并行跑多个 agent 的工作区（worktree）、agent 驱动 agent 的编排原语、手机端的输入与连接细节。终端恢复方面，4.3 讨论了一处可以借鉴 Orca 的机制。

综合价值、成本和前提关系，最推荐的六项如下。序号是建议的考虑顺序，不是价值排名。

| 序  | 建议                                                                   | 出处                              | 价值 | 成本                   | 章节 |
| --- | ---------------------------------------------------------------------- | --------------------------------- | ---- | ---------------------- | ---- |
| 1   | 随版本发布的 agent 指南（`kiteline-agent guide`）和一个很短的 skill 桩 | Orca、herdr、Ovis                 | 高   | 低                     | 4.2  |
| 2   | 分支对比：相对 merge-base 审阅整个分支的改动                           | CloudCLI                          | 高   | 中                     | 4.5  |
| 3   | diff 行批注，批量插入撰写框                                            | Orca                              | 中高 | 中                     | 4.5  |
| 4   | worktree 创建并登记为工作区                                            | herdr、Orca、HAPI、CloudCLI、Ovis | 高   | 中；删除与合并另行评估 | 4.1  |
| 5   | 发送守卫与“发送后等待状态”                                             | herdr                             | 中高 | 中，要先定契约         | 4.4  |
| 6   | 解析器不空闲时也能恢复画面                                             | Orca                              | 中高 | 待原型确认             | 4.3  |

第 1 项成本最低，也是第 5 项能否被 agent 正确使用的前提，建议最先做。第 6 项的方向成立，但直接移植 Orca 的实现在受控实验里出现了反例，要先做原型。“不耦合 harness”不等于实现简单：下文对主要各项写明它需要的新状态、公共契约和验证责任，分批见第 6 节。

## 2. 调研对象与方法

每个项目以指定版本的源码和仓库内文档为证据，逐项对照 Kiteline 的文档和源码。所有项目都没有运行；Tern 只有文档和 SDK。下文引用其他项目时，路径相对于该项目的仓库根目录，版本即下表所列；Kiteline 的路径相对于 Kiteline 仓库根目录。

| 项目                                                 | 版本                                            | 形态                                              | 主要借鉴点                                                               |
| ---------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------ |
| [herdr](https://github.com/herdrdev/herdr)           | `e8d7d97`，0.9.5                                | Rust 终端复用器，后台 server 持有 PTY，TUI 客户端 | 带守卫的 prompt 与等待、第三方状态上报约定、worktree、agent skill 的写法 |
| [Orca](https://github.com/stablyai/orca)             | `3952fe61`                                      | Electron 桌面应用，独立终端守护进程，手机 App     | 终端运行时的工程细节、worktree 模型、CLI 与编排协议、diff 批注           |
| [Ovis](https://github.com/devswha/ovis)              | `0321c9e`                                       | 建在 herdr 上的浏览器、手机、桌面客户端           | 手机终端输入、agent 驱动 agent 的安全规则                                |
| [HAPI](https://github.com/tiann/hapi)                | `b95e8d1`                                       | CLI + hub + PWA 与原生 App                        | 连接活性检测、手机快捷键、PWA 集成、worktree                             |
| [CloudCLI](https://github.com/siteboon/claudecodeui) | `64d2c97`                                       | 单机 server + React 工作台                        | Git 功能面：分支对比、worktree、发布分支                                 |
| [Tern](https://stencil.so/tern)                      | 闭源；SDK 仓库 `9a8766b`，文档访问于 2026-12-01 | Rust 原生终端 + daemon                            | OSC 9;4 与 OSC 133 的用法、`open --wait`、撰写相关的小交互               |

报告里的结论分五个层级，关键处会注明：

- **源码事实**：对照上表版本的源码或仓库内文档确认，给出文件路径。Kiteline 的现状描述也属于这一层。
- **受控实验**：在 Kiteline 基线的独立副本上直接调用 recorder 的 `Model` 和本机命令解析函数，或把其他项目的单个纯函数原样抽出在内存里执行，得到的结果。这些实验不经过真实的 tmux、浏览器、server 和 agent 程序，输入是人为构造的，结论只在这个范围内成立。环境：Node 22.23.5（仓库要求 22.23.3），`@xterm/headless` 6.1.0-beta.303，`@xterm/addon-serialize` 0.15.0-beta.301（已应用仓库内的补丁）。
- **源码推导**：从调用链推出的行为，没有实际触发。
- **设计建议**：报告对 Kiteline 的建议，不是任何项目的现成事实。
- **未验证**：需要手机、Windows 或 macOS、真实 agent 程序或完整运行其他项目才能确认的事，集中列在第 7 节。

Tern 应用本体闭源，机制描述来自官方 SDK 文档（docs.stencil.so/tern）、SDK 仓库和一篇第三方评测，无法对照实现。外部规范（Git 发布说明、ConEmu 与 iTerm2 的转义序列文档）访问于 2026-12-02。

## 3. 背景：OSC 7501 的生态

Orca 同样实现了 OSC 7501（Program Status Protocol），并在 `src/main/agent-hooks/README.md` 里维护一张支持矩阵，标注更新日期 2026-11-17，每行注明核实方式。

发送 OSC 7501 的程序（Orca 在会应答探测的 PTY 里实际运行验证，Kiro 除外）：

| 程序                          | 版本                         | 备注                                                                                         |
| ----------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------- |
| Claude Code                   | 2.1.302 实测，2.1.295 起支持 | 五种状态、三种 blocked 原因、子代理作为 child 记录；必须先收到 `OSC 7501;?` 探测的应答才发送 |
| Codex                         | 0.163.0                      | 五种状态；不等探测；不带原因和文本                                                           |
| Grok、pi、oh-my-pi、Kimi Code | 各自的实测版本               | Kimi 只有三种状态                                                                            |
| Kiro                          | 有报告称 3.1.0 支持          | Orca 没有实测                                                                                |

当时不发送的程序，原表标题是 “Agents that don't send OSC 7501 yet”：

| 程序                                          | Orca 的核实方式             |
| --------------------------------------------- | --------------------------- |
| OpenCode                                      | 安装的二进制 v2.0.16 和源码 |
| Cursor 2026.06.02、Qoder 1.1.65、Jcode 0.95.0 | 安装的二进制                |
| Amp、Droid、Hermes、Muse、Devin               | 安装的二进制，没写版本      |
| Kilocode                                      | 安装的包和源码              |
| CodeBuddy                                     | 安装的包                    |
| Qwen Code、Freebuff、DeepSeek                 | 只看了源码                  |
| Copilot、Antigravity 等七个                   | 没有检查                    |

这些是特定版本、特定日期的结果，不代表程序现在的状态，Kiteline 也没有复核这张表。关于 OpenCode：Kiteline 一侧另有一份 2026-11-12 对 OpenCode 2.2.6 的实测记录（`ultragoal/2026-11-11-workbench-survey/research/approval-round7/`），据称 2.2.6 已经发送 OSC 7501，回合以 idle 结束。这份记录不在本次调研所用的仓库检出里，报告没有读到原件，这里只作转述，未经核实。如果属实，它与 Orca 对 2.0.16 的结果并不矛盾，两者版本不同。

这张表对 Kiteline 有三点意义：

- Kiteline 的私有 tmux 会应答探测（`native/tmux/program-status-query.patch`，预设里的 `program-status on`），所以 Claude Code 这类先探测再上报的程序在 Kiteline 里能工作。
- 按 Orca 的结果，两个主力 agent 已被覆盖，4.4 节基于程序上报状态的编排原语现在就有实际用处。
- 各程序上报的内容并不一致：有的不带原因和文本，有的只有三种状态。回合结束时报 done 还是 idle，Orca 的矩阵没有记录；上面转述的 OpenCode 记录以 idle 结束，但没有读到原件。4.4 的原语不能假设某一种上报习惯。

如果 Kiteline 的文档里要写“哪些程序会上报状态”，建议采用 Orca 的写法：标注版本、日期和核实方式。

## 4. 值得吸收的特性

每项先说 Kiteline 的现状，再说做法和代价。

### 4.1 一等的 worktree 工作区

**现状。** Git 工具能发现工作区内的 linked worktree，工作区外的不发现（`docs/design/git.md`）；`packages/` 里没有 `git worktree add` 或 `remove`。工作区只能在网页里添加：本机 `kiteline-agent workspace` 只有 `list`，远程 CLI 没有对应命令。并行跑多个 agent 时，“一个任务一个 worktree 一个工作区”是最自然的隔离方式，五个项目都提供了这个入口。

这件事由三个可以分开做的部分组成：创建并登记、删除、合并回主干。建议先做第一部分，另外两部分分别评估。

**创建并登记。** 在 Git 工具的分支入口提供“在新 worktree 中打开”：agent 执行 `git worktree add`，完成后登记为新工作区。可以同时提供本机命令（例如 `kiteline-agent workspace add-worktree`），让终端里的 agent 自己开分支干活。

- **写队列。** 新 worktree 与源仓库共用 `commonDir`，创建和之后经 Kiteline 发起的写操作可以复用按 `commonDir` 串行的写队列（`packages/agent/src/git/queue.ts`）。这个队列只协调本 agent 进程发起的写操作；终端里的 git 命令、会话中的 agent 自己执行的 git 都不经过它，竞争由 Git 自己的锁处理（`docs/design/git.md`）。
- **位置。** HAPI（`cli/src/runner/worktree.ts`）和 CloudCLI（`server/modules/worktrees/services/worktree-create.service.ts`）都放在仓库外的兄弟目录 `<repo>-worktrees/<名称>`；herdr 放在 `<worktrees.directory>/<repo>/<branch-slug>`，目录可配置，默认 `~/.herdr/worktrees`。Kiteline 的仓库发现只看工作区内部，所以新 worktree 要登记为独立工作区；目录约定最好可配置。
- **容器。** 容器中要按相同绝对路径挂载 linked worktree，这一点已写在 `docs/guide/devices-advanced.md` 的“在容器中运行”。默认目录放在仓库外时，需要在那里补充：worktree 目录也要位于挂载目录中，否则新建的 worktree 留在容器的临时文件系统里。
- **命名与冲突。** 分支已存在就检出，否则从指定基准或 HEAD 创建（herdr `src/worktree.rs`）。分支已被其他 worktree 检出时明确报错并给出占用路径；目标目录已存在时报冲突；目录名对 `/`、空白和 Windows 非法字符做替换（CloudCLI）。HAPI 的默认名称是 `MMDD-<4 位随机 hex>`，目录或分支重名时追加随机后缀重试，最多 5 次。
- **启动失败的处理。** Ovis 在 worktree 建好但后续启动失败时保留 worktree，并把对话框按钮改为“打开”（`DESIGN.md` 的 Worktree dialog）；HAPI 则用 `git worktree remove --force` 回收。Kiteline 的写操作有“结果未确认”语义，保留并提示更一致。
- **信任。** Git 因仓库属主不同而拒绝操作时，herdr 的 `--trust-repository` 通过 `-c safe.directory=<path>` 只对本次命令生效，不修改用户的 Git 配置。

**删除。** 删除目录是不可恢复的操作，范围和确认方式要单独设计。可参考的做法：

- herdr 的 `worktree remove` 永不删除分支，Git 因未提交改动拒绝时要求显式 `--force`。
- Orca 拒绝删除空路径、仓库本身、文件系统根、包含仓库的路径和家目录（`src/main/workspaces/removal/worktree-removal-safety.ts`），并且先把目录改名成同卷的 `.orca-trash-<uuid>` 再后台递归删除，删除函数只接受匹配该命名模式的路径（`worktree-trash-rename.ts`）。
- Kiteline 里有终端会话的工作区不能移除，删除 worktree 时沿用这条规则；正在运行的定时任务等其他占用是否也要拦截，需要定义。

**合并回主干。** 这是向另一个工作区的仓库写入，涉及两个工作区的状态。CloudCLI 的合并全程在主 worktree 中执行，要求源和目标都干净（`worktree-merge.service.ts`），冲突时自动回滚。Kiteline 如果做，可以沿用干净预检，冲突时停在 merge 状态交给现有的冲突继续流程。

**可以后做的两项**（Orca，`docs/site/content/docs/model/orca-yaml.mdx`）：

- **带上被忽略的文件。** 一个清单文件列出要复制进新 worktree 的被忽略文件（`.env` 一类），另一项配置列出要链接的被忽略目录（`node_modules`）。只接受存在且确实被 gitignore 的字面路径，拒绝绝对路径、`..` 和 `.git` 段；复制预算 2 GiB、5 万个条目。
- **仓库内的 setup 脚本。** 这属于运行别人提交的命令，首次运行要用户批准。Orca 在新 worktree 实际检出的内容上重新计算 SHA-256，与用户批准时看到的哈希一致才运行（`src/main/workspace-hooks/created-worktree-setup-trust.ts`），防止对话框里看到的是 A 分支的脚本、检出的却是 B 分支。脚本在一个普通终端会话里执行，用户能看到输出。

### 4.2 随版本发布的 agent 指南与 skill 桩

**现状。** Kiteline 的 CLI 对 agent 已经相当友好：`terminal snapshot/send/wait`、`--after EPOCH:SEQ`、`gap`/`reset` 语义、退出码 3 表示结果未确认。但这些细节只写在面向人的文档和 `--help` 里，agent 很难靠自己用对。只有定时任务页有一段提示词模板，其他工作流没有；`kiteline-agent` 没有 `guide` 一类的子命令。

**做法。**

- **`kiteline-agent guide [主题]`。** 打印与当前二进制同版本的 Markdown 指南：如何选目标、`send` 成功不代表完成、如何用 `wait --state` 续等、退出码 3 怎么处理、怎么启动另一个 agent 并收回结果、定时任务怎么用。内容来自仓库里的单一源文件，构建时打包进 CLI。Orca 的 `orca skills get <名称>` 就是这个机制（`src/cli/skills/skill-guide-get.ts`、`skill-guides/orca-cli.md`）：用户放进 agent 技能目录里的桩文件即使过时，运行命令拿到的指令也和当前二进制版本一致。详细内容按主题拆分，按需加载。
- **skill 桩。** 一段几十行的文本，只做两件事：确认自己在 Kiteline 终端里（检查 `KITELINE_SESSION_ID`，不在就停止），然后去运行 `guide`。用户可以把它放进 `AGENTS.md` 或 `.agents/skills/kiteline/SKILL.md`；可以提供 `guide --stub` 把它打印出来。核心只负责打印，不维护各家 agent 的技能目录表。
- **如果提供安装命令。** Orca 给每个桩带一份历代发布版本的 SHA-256 列表，只有目标目录里只含 `SKILL.md`、且哈希等于当前版或某个已发布版时才自动替换，用户编辑过的副本原样保留；比较前先把 CRLF 规范化成 LF（`src/main/skills/bundled-skill-install/bundled-skill-classification.ts`，哈希列表在同目录的 `bundled-skill-sources.ts`）。

**指南里值得写进去的规则**（herdr `skills/herdr/SKILL.md`）：

- 命令语法以已安装的二进制为准，先看 `--help`。
- ID 从 JSON 结果里读，不靠推断。
- 不结束自己没创建的会话。
- 超时、未观察到状态变化都不代表没发出去，重发前先观察。
- 对方处于等待输入状态时先读画面，再问用户是否回答。
- 读不全对方的完整回复时，让对方把结果写成文件，只回复路径。
- skill 的触发描述要收窄：只有用户明确提到 Kiteline 时才用，避免仅因为“任务可能受益于后台终端”就介入。

**面向 agent 的接入文档**（Ovis `skills/ovis-setup/SKILL.md`、`INSTALL.md`）可以作为指南的一个主题，写法上有几点可取：规则先行（不执行 sudo、不替人回答确认、绑定码当作密钥不打印）；每一步写明成功判据；长操作在后台运行并轮询日志；失败表按 CLI 的确切输出行建索引；需要 sudo 的那一步明确交还给用户。前提是 CLI 的关键失败有稳定的首行文案或错误码，以及一个机器可读的状态命令。Kiteline 的 CLI 错误已经以 `code: message` 开头；`kiteline-agent doctor` 只输出 `[ok]`、`[warn]`、`[error]` 文本行，缺一个机器可读的状态输出。

指南和 skill 桩本身只需要文档、构建时打包和一个只读子命令。安装命令和机器可读的 `doctor` 输出是另外的 CLI 改动，可以后做。

### 4.3 解析器不空闲时的画面恢复

**现状。** Kiteline 只在解析器空闲时生成检查点，附着时用“检查点加其后的尾段”恢复画面。程序输出了一段没有结束的 OSC 或 DCS 时，解析器一直不空闲。此时的行为分三种情况，都经受控实验确认：

- 旧检查点和完整尾段还在：retained 附着成功，screen 附着返回 `busy`。
- 尾段超过 `terminalRecoveryTailBytes`（8 MiB）、旧检查点被丢弃之后：两种附着都返回 `busy`。实验真实写入了超过 8 MiB 的未结束 OSC，没有改动限额。
- 之后程序补上终止符：两种附着都恢复成功。

所以死角有两处：未结束序列期间，“减少历史后重试”走的 screen 附着不可用；未结束序列超过 8 MiB 后，任何附着都不可用。`docs/design/terminal.md` 的“恢复动作”对后一种情况写明：“以上动作都无法纠正，需要程序输出结束序列或结束会话。”这种情况出现得多频繁，本次没有数据。

**Orca 的做法**（`src/shared/terminal/protocol/escape/terminal-partial-escape-tail.ts`）：

- 用一个独立的小扫描器跟踪字节流末尾尚未结束的转义序列，把它作为“尾巴”和画面一起保存。恢复时先写画面再写尾巴，后续实时输出把序列接完。
- 扫描器的状态是 ground、esc、escIntermediate、csi、osc、oscEsc、string、stringEsc，其中 string 涵盖 DCS、SOS、PM、APC；它处理 CAN/SUB 取消。
- 对 8 位 C1 的处理是有限的：ground 状态下只查找 ESC，直接出现的 C1 起始符被当作普通字符跳过；C1 只在已经打开的序列里被识别，文件里的 C1 转换表只用来把这种情况下的起始符改写成 7 位前缀。
- 扫描可以增量进行：`extract(a + b) === extract(extract(a) + b)`。
- 尾巴上限 4096 个字符（按 JS 字符串长度计）。超过时不保存原序列，改存一个让终端丢弃后续内容直到终止符的前缀：OSC 用 `ESC ] x ;`，DCS 用 `ESC P 0 <`，CSI 用 `ESC [ 0 <`。

**直接移植的受控实验。** 把这份扫描器原样接到 Kiteline 基线的 `Model` 上，按“序列化画面加尾巴”恢复，再与连续处理比较。方法：原 `Model` 处理第一段输出 a，取其序列化结果；新 `Model` 处理“序列化结果加扫描器对 a 提取的尾巴”；两者再处理第二段输出 b；比较画面文本、单元格属性和光标。现行代码在解析器不空闲时不生成序列化结果，实验直接调用 `Model` 内部的序列化方法，模拟移植后的做法。输入按 UTF-8 编码写入，U+009D 即字节 C2 9D。

| 第一段 a             | 第二段 b            | 连续处理   | 序列化后恢复  |
| -------------------- | ------------------- | ---------- | ------------- |
| `A` U+009D `0;hello` | `world` BEL `B`     | 显示 AB    | 显示 AworldB  |
| `A` ESC `[` LF `31`  | `mB`                | B 在第二行 | B 在第三行    |
| `A` ESC `k` `hello`  | `world` ESC `\` `B` | 显示 AB    | 显示 AworldB  |
| `A` ESC `]0;hello`   | `world` BEL `B`     | 显示 AB    | 显示 AB，一致 |

再对五个完整样例枚举全部字符切分位置，共 59 处。样例依次是：`A` ESC `[31mB`；`A` ESC `]0;helloworld` BEL `B`；`A` U+009D `0;helloworld` BEL `B`；`A` ESC `[` LF `31mB`；`A` ESC `khelloworld` ESC `\` `B`。前两个（普通 CSI 和普通 OSC）全部一致；以 C1 起始的 OSC 有 12 处不一致，CSI 中途带 LF 的有 3 处，`ESC k` 有 10 处。原因分别是：

- **C1。** 扫描器在 ground 状态跳过 C1 起始符，给出空尾巴；而 xterm 把它当作 OSC 起始执行了。这类恢复还会丢失窗口标题。
- **序列中途的控制字符。** CSI 中途的 LF 在原终端上已经执行，序列化结果包含它的效果；尾巴又带了一次，恢复时重复执行。
- **Kiteline 自己的终端适配。** `adaptTerminalProfile()`（`packages/shared/src/terminal/index.ts`）让 `ESC k … ST` 作为待结束的字符串被丢弃，扫描器不认识这条规则。对照实验里不调用这项适配时，`ESC k` 的 15 处切分全部一致。

增量等式在这五个样例上，对所有“前缀加中段”的组合（共 558 对）全部成立，包括恢复结果不一致的那些切分。它只说明扫描器的输出可以增量计算，推不出恢复后与连续处理等价。

这些结果说明的是“把这份扫描器接到 Kiteline 的 `Model` 和终端配置上”这一方案的问题，不说明 Orca 应用本身有故障：Orca 不修改 xterm 的转换表，它自己的管线里另外两类会不会出现也没有核实。实验只覆盖 `Model` 层，每类一个样例，没有覆盖 DCS、APC 等其他字符串序列和超限前缀。

**对 Kiteline 的含义（设计建议）。** 方向成立，但不能照搬扫描器，成本要等原型确认。原型需要回答：

- 未结束序列的判定必须与实际解析器一致，包括 ground 中的 C1 起始符和 `adaptTerminalProfile()` 加入的规则。Kiteline 已经读取 xterm 解析器的状态来判断是否空闲，以解析器自身的状态为准是一条可评估的路线。
- 尾巴不能重放已经执行过的控制字符。
- 超限后改存丢弃前缀会让新显示丢掉原序列的效果，例如一条传输中的长 OSC 52；要写明哪些效果可以丢。
- 验收标准是“恢复后与连续处理等价”，不是尾巴字符串正确。测试要枚举切分位置，比较画面、单元格属性、光标和标题；之后还要在真实浏览器里验证，网页用的 `@xterm/xterm` 与 recorder 用的 `@xterm/headless` 不是同一个包。

已经确定的落地约束：

- 网页把检查点和尾段逐字节写入 xterm，远程 `terminal attach` 走 tmux client、不使用检查点，所以网页和 CLI 都不用改，改动集中在 recorder。
- “只在空闲点生成”这一前提在 `packages/terminal-recorder/src/model.ts` 里有四处：`checkpointNow()`、`record()` 中的轮换条件、`attach()` 的 retained 分支和 screen 分支，都通过 `atGround()` 判断，要一起处理。
- 尾巴必须是整份副本的最后一段。检查点目前由序列化输出、鼠标编码、标题 OSC 依次拼成；受控实验里把尾巴放在鼠标编码或标题之前，恢复结果就与连续处理不一致。
- 尾巴要计入 `terminalSnapshotBytes` 的检查。
- 同步改写 `docs/design/terminal.md` 的“检查点与尾段”和“恢复动作”两节。

### 4.4 让 agent 驱动 agent：编排原语

**现有能力与它的边界。** Kiteline 已有 `send --if-input` 和 `wait --state … --after`，`send` 的结果里带 `before`。设计这一组原语之前，要先分清三件事：输入已被受理、观察到某个状态、这次交代的任务已经完成。现有接口只覆盖前两件：

- 等待只按记录 id、状态和出现位置匹配，没有任务或回合的标识。`before` 只是输出位置的边界。受控实验：目标正在执行任务 A 时发送 B，随后 A 报告 done，这条 done 位于 B 的 `before` 之后，会被 `wait --state done --after <B.before>` 匹配。herdr 文档对自己的等待也写明了同样的局限。
- 当前没有任何状态记录，含义是未知，不是空闲，也不是不支持。受控实验：从空记录开始等待，随后收到第一条 idle，可以正常匹配；新会话等待就绪正需要这种行为。所以没有记录时不能一律拒绝等待，不支持上报的程序只会让等待超时。
- 回合结束时报什么状态没有统一的约定（见第 3 节；以 idle 结束的例子来自未读到原件的转述），所以 `done,blocked,error` 不能当作跨程序通用的完成条件；也不能把 idle 一律解释为成功。任务是否完成，要靠事先约定的回执或结果文件确认。

**发送守卫。** 目标的当前根记录是 blocked 时拒绝发送，不写任何输入，避免把一段 prompt 打进审批对话框。Kiteline 的 `sessions.send` 目前只检查输入位置，不看程序状态。herdr 的 `agent prompt` 在这种情况下返回 `agent_blocked`（`src/app/api/agents.rs`）。契约里要写明三点：检查根记录还是也检查某些 child 记录；没有记录时放行，并在结果里说明没有检查到状态；守卫只保证被检查的那一个条件，它不是对审批界面或任务生命周期的通用识别。

**发送后等待状态。** 一条命令完成发送和等待，自动以本次发送的 `before` 为起点，调用方不用自己拼 `--after`。它等的是“发送之后出现的指定状态”，不等同于“这次发送的任务完成”，命令名和文档都应这样表述。

- 可以附带一个启动观察窗口。herdr 的 `agent prompt --wait` 在发送前后都没有观察到 working 或 blocked 时启用一个 5 秒窗口；窗口内仍没有观察到 working 或 blocked 就返回 `agent_prompt_stalled`（`src/api/wait.rs`）。调用方自己的超时不超过 5 秒时，返回的是普通超时。
- 这个结果的含义是“未观察到启动状态”，它不证明任务没开始，也不证明输入没送达。herdr 的文档写明：“does not prove that no input was sent. Read the agent before retrying”（`docs/next/website/src/content/docs/agent-automation.mdx`）。Kiteline 的对应结果同样不能触发自动重发。
- `terminal new --shortcut X` 也可以提供等到程序报告 idle 再返回的选项；herdr 的 `agent start` 默认超时 30 秒，启动期间遇到 blocked 立即返回 `agent_not_ready`。

**跨会话等待。** 编排者要盯多个 worker 谁先需要处理。`sessions.wait` 只接受单个会话，目前要么开多个 wait 进程，要么轮询远程 `kiteline terminal list --json` 里每个会话的 `programStatus` 摘要；摘要没有位置，看不出一个状态是否是新出现的，本机 `kiteline-agent terminal list` 也不输出它。可以提供“工作区内任一会话进入某状态即返回”（返回命中的会话 ID 与记录），或一个 NDJSON 事件流。herdr 的订阅语义值得沿用（`docs/next/website/src/content/docs/socket-api.mdx` 的 Event subscriptions）：订阅列表中任一项无效则整个请求被拒；订阅从被接受时开始，不回放；订阅者跟不上时发送 `events_lost` 并断开，不静默跳过；重建时先重新订阅，再读一次完整快照。Kiteline 已有 `gap`/`reset` 概念，可以对齐。

**状态上报命令。** 设想是 `kiteline-agent terminal report --state … [--kind] [--msg] [--id ID]`，经本机 IPC 写入与 OSC 7501 同一套记录。

- 动机：agent 的工具子进程和 hook 的标准输出通常被 harness 捕获，到不了终端。有了这条命令，用户可以自己在不支持 OSC 7501 的程序的 hook 里加一行，Kiteline 不安装也不管理任何 hook 配置。hook 能否绕过 harness、直接写 `/dev/tty` 发出 OSC，没有核实，见第 7 节。
- herdr 的同类约定（`pane report-agent`，见 `docs/next/website/src/content/docs/add-herdr-support.mdx`）给出了带外通道需要的规则：每个来源有稳定的标识；报告可以带单调递增的序号，不大于上次的被忽略；上报方在后台发送或设短超时并忽略失败，只发最新状态；不在工作台里时什么都不做。
- 默认目标是调用者自己的会话（`KITELINE_SESSION_ID`）。本机 IPC 只按操作系统用户隔离，请求里不带调用者身份，所以这只是默认值，不是访问控制。
- 为了不覆盖程序自己上报的根记录，命令应当写 child 记录。但 child 记录在现有模型里的待遇与根记录不同，下表是受控实验的结果：

| 输入或操作                           | 结果                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| child 报 done                        | 当前记录可见；默认的等待（只匹配根记录）超时；显式 `--record-id` 可以匹配；不产生完成提醒        |
| child 报 error                       | 不产生出错提醒                                                                                   |
| child 报 blocked                     | 产生等待输入的提醒                                                                               |
| 根记录 clear                         | 清除全部当前 child 记录                                                                          |
| 出现 `OSC 133;A`（shell 回到提示符） | 清除所有 working 和 blocked 记录，根记录和 child 记录都清                                        |
| child done 之后根记录 clear          | 当前记录为空；带旧位置的 `wait --after … --record-id` 仍能匹配保留的 done，不带 `--after` 则超时 |

依据在 `packages/terminal-recorder/src/model.ts` 的 OSC 7501 处理和 `packages/shared/src/protocol/program-status.ts` 的记录生命周期。这意味着直接复用现有模型时：

- 后台任务还在运行，前台 shell 回到提示符，它的 working 记录就会被清掉。
- child 的 done 和 error 不会进入现有的完成与出错提醒。
- 默认的等待配方对只写 child 记录的上报不起作用，要显式指定记录 id。
- 固定的默认 id、不同来源之间的覆盖、根记录 clear 和提示符清理对它的影响，以及 IPC 报告如何排进 `epoch:seq` 并唤醒等待，都要在契约里写明。

这些是对拟议方案的约束，命令本身还不存在。它需要先补齐契约再估成本，不属于小改动。

**长任务包装。** 一条包装命令把任意命令的运行和退出码转成 working、done 或 error 报告，让构建、下载这类不会自己上报的命令也有角标。思路来自 HAPI 的 `hapi job run`（`docs/guide/session-jobs.md`），它由退出码判定完成或失败，进度模式是显式的三选一：未知、已完成/总数、截止时间倒计时。在前台运行时，包装命令直接向终端写根记录的 OSC 即可。用于后台进程时要走上面的上报命令，并受上表约束：shell 回到提示符会清掉它的 working 记录。如果实现了 4.6 建议的命令计时，在启用了 OSC 133 集成的 shell 里，前台命令就不需要这个包装。

**编排安全规则。** Ovis 的 `docs/harness-contract.md` 列了十二条规则（G1 到 G12），包括拒绝发给自己或祖先、限速、深度上限、审计。它是设计草案，其中拒绝发给自己、拒绝发给祖先和限速已在 `server/agent-tools/hub.ts` 实现。

- 这些守卫建立在 Ovis 自己的身份机制上：启动 agent 时签发的 run token、归属台账和授权记录；深度随 token 传递，审计记录按 token 标识调用方。Ovis 自己也说明，token 只用来区分各次运行，拦不住同一操作系统账户下绕过工具的程序。
- Kiteline 没有对应的前提。`KITELINE_SESSION_ID` 是创建终端时写入的普通环境变量，子进程继承，也可以任意改写；本机 IPC 只按操作系统用户鉴别，请求里不含调用者身份（`packages/agent/src/local.ts`）。凭它做的检查只能防误操作，限速、深度和审计无从归属。
- 所以这组规则要作为独立事项评估，先决定是否引入由 agent 签发、可吊销的调用凭据和归属记录。不引入凭据也能做的只有防误操作一类：本机 `send` 已经要求显式 `--session`，可以再拒绝目标等于 `KITELINE_SESSION_ID` 的情况；创建会话时记下调用方环境里的会话 ID，在界面上显示“由某会话创建”，同样只是提示信息。
- “人优先”：自动化来源的注入遇到“最近若干秒有人在这个终端输入”时等待或返回明确的错误码。现有 `--if-input` 已能在调用方观察之后有任何经网页或短命令的输入时拒绝写入；欠缺的是对本机 tmux 附着和远程 `terminal attach` 输入的计数，以及不要求调用方先观察的时间窗。
- 幂等。Orca 给发送类写操作（`agent send`、编排消息、向终端里的 agent 发 prompt）自动生成请求 ID，回复丢失时错误信息里直接给出带 `--retry-request <id>` 的原命令，Orca 的服务端只重放已受理的结果，不会再发一次（`src/cli/runtime/client.ts`，提示文案在 `src/cli/runtime/connection/terminal-prompt-mutation-recovery.ts`）。在 Kiteline，`terminal new` 和 `terminal create` 结果未确认时，如果 agent 已分配会话，诊断会带上 `sessionId`；回复在途中丢失时拿不到 ID，只能用 `terminal list` 核查。可以加调用方提供的 `--request-id` 覆盖回复丢失的情形。定时任务已经采用“调用方生成 ID，重复时返回 `conflict`，再按原 ID 查询”的做法（`docs/design/scheduled-tasks.md` 的“ID”），终端创建可以沿用这套语义。退出码 3 的诊断里给出可直接执行的核查命令，替换现在的 “check the session list”。

**定时任务不继承终端身份。** 定时任务直接继承 agent 守护进程的环境（`packages/agent/src/tasks/process.ts`）。如果守护进程本身是在某个 Kiteline 终端里启动的（例如在终端里前台执行 `kiteline-agent run`），它的定时任务会带着那个终端的 `KITELINE_WORKSPACE_ID` 和 `KITELINE_SESSION_ID`，任务里 `snapshot` 和 `wait` 的默认目标随之出错。由服务管理器启动的守护进程没有这个问题。

- 清理的边界要限定在任务子进程的环境，或者 `run` 守护进程的启动路径（`packages/agent/src/main.ts` 的 `runAgent()`），不能放在每次 `kiteline-agent` 进程启动时。`kiteline-agent` 同时是本机终端 CLI，靠这两个变量取默认目标。受控实验：去掉它们之后，不带显式目标的 `terminal new`、`snapshot`、`wait`，以及只带 `--session` 的 `send`，都因缺少工作区而报错。
- 在任务子进程处处理影响面最小，POSIX 和 Windows 两个分支都要改。终端创建时会显式写入新身份，不受影响。
- 改动后在 `docs/guide/scheduled-tasks.md` 的“执行环境”补一句：任务不继承终端身份变量。

**不需要新代码的编排配方**，可以直接写进 4.2 的指南：

1. 编排者用 `kiteline-agent terminal new --workspace W` 为每个 worker 开一个新的 Shell 会话，用 `send` 启动 worker，并以命令行参数传入任务文件，省掉“等 TUI 就绪再粘贴”。每个 worker 用新会话，等待时就不会匹配到同一会话里更早任务的状态。
2. 任务文件约定回执：worker 结束前把结果写到指定路径。Orca 的编排前言（`src/main/runtime/orchestration/workers/launch/worker-dispatch-preamble.ts`）要求 worker 只回执一次，用三句话说明做了什么、发现了什么、剩下什么；“失败”只表示无法完成，工作做完但测试发现问题仍算完成，问题写进正文；回执后回到空闲，不轮询。
3. 编排者用 `wait --state` 分段等待 worker 停下来或需要处理。等待的状态集合要包含 idle，因为不能假定每个程序都以 done 结束回合。状态只说明 worker 停了，任务是否完成以结果文件为准。
4. worker 没有回执就停了时，沉默或超时不能证明进程已退出，也不授权自动重试。

### 4.5 评审回路：从看 diff 到把反馈交给 agent

**分支对比。** CloudCLI 的 Compare 视图回答“这个分支相对 main 一共改了什么，包括还没提交的”。Kiteline 目前只有工作树对暂存区、暂存区对 HEAD、提交对父提交三种比较，源码里没有 `merge-base`。agent 的产出常常跨多个提交再加未提交的修改，这是审阅的主入口。

CloudCLI 的机制（`server/modules/git/git-branch-diff.service.ts`）：

- 先拒绝空的和以 `-` 开头的基准，再用 `rev-parse --verify --quiet --end-of-options <base>^{commit}` 确认它是提交。
- 用 `git merge-base -- <base> HEAD` 求合并基点，没有共同祖先时返回稳定的错误码。
- 并行执行 `git diff --name-status -M -z <mergeBase> --` 和 `git ls-files --others --exclude-standard -z`，未跟踪文件也算在内。
- 单文件 diff 时，重命名项把新旧两个路径一起作为 pathspec，避免整文件显示为新增；未跟踪文件渲染成全新增。
- 前端按（仓库，基准）给结果打 key，切换基准后不显示旧结果。

落到 Kiteline：

- **不能照搬基准校验的写法。** `git rev-parse` 从 Git 2.30 才支持 `--end-of-options`；2.24 加入的是通用参数解析器的支持，`rev-parse` 不使用它（Git 2.24.0 与 2.30.0 的发布说明）。Kiteline 要求的最低版本是 Git 2.23（`packages/agent/src/prerequisites.ts`）。按 2.23 的源码推断，带这个选项的校验会对任何基准失败；没有在 2.23 上实际运行。
- **可以沿用 Kiteline 现有的校验方式**，不需要抬高最低版本。Kiteline 对用户给的提交只接受完整对象 ID：`parseCommitOid` 检查格式，`resolveCommitOid` 用 `rev-parse --verify <oid>^{commit}` 确认存在（`packages/agent/src/git/history.ts`）。对比基准可以从 `git.branches` 返回的对象 ID 中选，再走同一套校验。现有的分支列表只含本地分支，要以 `origin/main` 这类远端跟踪分支作基准，还需要新的列表来源。
- `merge-base --`、`diff --name-status -M -z`、`ls-files --others --exclude-standard -z` 从源码和发布说明看在 2.23 上可用，同样没有实测。实现时要在最低版本上跑一遍。
- 已有的 diff 渲染、patch 截断和列表分页可以复用。需要新增两个读操作：相对 merge-base 的分页文件列表，以及“merge-base 对工作树”的单文件 diff（或给 `git.diff` 增加一种比较对象）。现有的提交 diff 比较的是两个提交，不含工作树和未跟踪文件。网页要新增对比视图和基准选择。

**diff 行批注。** Orca 允许在 diff 或 Markdown 预览的某一行或行范围上留批注，攒够后一次发给 agent。Kiteline 的 diff 目前只能点行号跳到文件。

- 范围。Orca 的批注 v1 只能落在修改后的一侧：类型和 schema 都把 `side` 限定为 `'modified'`，并注明为将来的旧侧批注预留（`src/shared/file-review/diff-comment-types.ts`）。删除行和旧侧不在其支持范围内。Kiteline 首版同样只支持新侧即可，文档里写清这个范围。
- 文本格式是确定的（`src/shared/file-review/diff-comments-format.ts`）。每条批注依次是 `File:`、位置、`User comment: "<正文>"`；位置写作 `Line: N`、`Lines: a-b`，或整文件批注的 `Scope: file`；正文中的反斜杠、引号和换行被转义；多条之间空一行。Markdown 批注在 `File:` 后另有一行 `Source: markdown`，并在位置之后附 `Excerpt:`，即被选中原文的引用块。带原文是因为文件一改行号就过时，原文仍能定位。
- 批注记录发送时间，编辑后清除；发送期间这批批注被占住，不会进入下一次发送，失败后恢复。
- 在 Kiteline 里，这就是把格式化文本插入某个会话的撰写框，由用户决定发送。Orca 把批注持久化在 worktree 的元数据上；Kiteline 可以像撰写草稿一样只存在页面里。

**发布分支。** Push 固定执行 `git push --porcelain`，不带改变推送目标的参数（`packages/agent/src/git/remotes.ts`）。在 Git 默认的 `push.default=simple` 下，没有 upstream 的新分支推送会失败并进入“结果未确认”；只有设备配置了 `push.default=current` 或 `push.autoSetupRemote` 时才能成功。agent 新开分支后的第一次推送是高频操作。

- CloudCLI 的做法（`server/modules/git/git.routes.ts` 的 `/publish`）：确认请求的分支就是当前分支，选远端，执行 `git push --set-upstream <remote> <branch>`；前端按有无 upstream 决定显示 Push 还是 Publish。
- Kiteline 的 `git.status` 和 `git.remotes` 已经返回 `upstream` 和 `defaultPushRemote`，可以据此决定显示哪个按钮、发布到哪个远端。`defaultPushRemote` 按仓库配置解析，比 CloudCLI 的“优先 `origin`，否则第一个”更贴合。
- 代价：发布意味着由 agent 决定推送目标。`docs/design/git.md` 的“同步与认证”目前约定 agent 不添加改变推送目标的参数、推送目标由仓库配置决定，做这一项要先修改这条约定。

**撤销最近一次提交。** CloudCLI 的 `/revert-local-commit`（`server/modules/git/git.routes.ts`）执行 `git reset --soft HEAD~1`，修改保留在暂存区；初始提交改用 `git update-ref -d HEAD`。放到 Kiteline 应沿用 pull/push 已有的 expectedHead 校验，并且只在 HEAD 不被任何本地远端跟踪引用包含时提供。后一个检查只反映本仓库最近一次 fetch 或 push 时得知的远端状态：它发现不了之后在别处的推送、不更新跟踪引用的推送（直接推到 URL、推到标签或评审用的引用），也发现不了以补丁等方式分享的提交。它是防误操作的提示，不能证明提交从未发布，界面文案要按这个范围写。

**提交消息生成。** 在设备配置里设一条命令，Kiteline 把提示词交给它，标准输出填进提交框；没配置就不显示按钮。核心不知道背后是哪个程序。Orca 的自定义命令模式是这个契约的现成参照（`src/shared/source-control/ai/generation/commit-message-prompt.ts` 的 `planCustomCommand`）：

- 从标准输入交出的是完整的提示词：固定规则加截断后的暂存区 diff。模板里有占位符时，提示词改为作为一个参数传入。命令不经过 shell 执行，开头的 `VAR=value` 被提取为环境变量。
- 固定规则是“首行祈使句、不超过 72 字符、末尾不加句号；只输出消息；不加 trailer”，用户可以追加风格要求。
- diff 有总预算（200,000 个字符，按 JS 字符串长度计），按 `diff --git` 切分文件后公平分配，避免一个巨大的生成文件挤掉人写的小改动；截断尽量落在行边界，并标注省略了多少。

Kiteline 交出的 diff 应取 `git diff --cached`，与“提交包含暂存区全部内容”的语义一致。命令要有时长和输出上限，文档说明它会把 diff 交给用户配置的程序。

### 4.6 扩大状态与提醒的覆盖面

这些都是公开的终端协议或进程层面的事实。

**OSC 9;4 进度。** Kiteline 目前丢弃它（`packages/terminal-recorder/src/notice.ts`）。可以把它当作低优先级的后备信号，但要先认清它的含义。

- 定义。ConEmu 和 iTerm2 的文档里，各状态只是进度条的显示状态：0 清除、1 设置进度值、2 错误色、3 不定、4 暂停。“暂停”没有“需要用户输入”的含义，“错误”也与命令退出码无关。
- 映射是启发式的产品选择。把 1 和 3 记为 working、2 记为 error、4 记为 blocked，是 Tern 一类实现的解释（Tern 文档：暂停的进度视为等待输入），不是协议定义。如果采用，界面上应与程序原生的 OSC 7501 报告区分开，不把两者当作同等可靠的事实。
- 优先级的生效范围。一个会话是长期存在的 shell，先后运行不同的程序。“会话出现过 OSC 7501 就永久忽略 9;4”会让之后运行的、只发进度的程序失去后备。抑制应限定在更窄的范围，例如“当前存在 OSC 7501 记录时”，或“到下一个提示符标记为止”，具体规则要定义。
- 已知在发的程序：Orca 录制的 Claude Code 2.1.291 输出里，工作开始时有 `9;4;3`，结束时有 `9;4;0`（`src/main/runtime/__fixtures__/claude-interrupt-idle-usage-supported.txt`）；这个版本早于它对 OSC 7501 的支持，之后的版本在上报 7501 的同时是否还发 9;4 没有验证。herdr 的识别清单记载 Grok 忙时发 `4;1`、空闲时发 `4;0`，Qwen 只在执行工具期间、且只在声明支持进度的终端里发（`src/detect/manifests/`）。
- 风险：按“终端是否声明支持”决定是否发送的程序，在 Kiteline 的 tmux 里可能根本不发。动手前要在 Kiteline 会话内实测。

**OSC 133 命令计时。** recorder 现在只用 133 的 A 标记清除状态，B、C、D 都不处理；Kiteline 也不注入 shell 集成。这一项分成成本不同的两层：

- **计时并显示结果。** 标准的 133 里，C 标记命令开始执行，D 标记结束并带退出码。只要用户的 shell 集成发出 C 和 D，recorder 记录时间，就能提供“长命令完成”提醒，并入现有角标和系统通知。要先决定它写成状态记录还是普通通知：写成根记录会与程序自己的 OSC 7501 报告竞争，写成普通通知则不进入状态列表和 `wait --state`。没有开始标记的结束标记应当忽略；计时放在持有会话的一侧，没有显示附着时也能记录。这一层不需要命令文本。只有这一层时，只能按时长阈值提醒，分不清 `vim` 这类长时间的交互程序和一次构建。
- **取得命令文本、排除交互程序。** 标准的 C 和 D 都不带命令文本。iTerm2 的命令文本取自屏幕上 B 与 C 之间的内容；Tern 的 `command_started` 和 `command_finished` 事件直接带命令行，是因为它自己的 shell 集成把命令行放进了 133;C，这是非标准的扩展。Kiteline 要做到这一层，要么提供附带命令行的集成片段，要么从终端模型里截取 B 与 C 之间的内容，后者能否可靠没有验证。Tern 的示例插件 longrun（SDK 仓库 `plugins/examples/longrun/`）里的规则都建立在命令文本上：阈值默认 15 秒；跳过 `VAR=value` 前缀和 `sudo`、`env`、`time`、`nohup` 这类包装；排除编辑器、分页器、ssh、tmux；`python`、`node` 这类解释器不带参数时才算交互。

建议先只做第一层，第二层单独评估。

**BEL。** Kiteline 不处理 BEL，可以作为每会话可选的提醒来源。Orca 的两个细节：

- 检测器（`src/shared/terminal/output/terminal-bell-detector.ts`）跨块维护 OSC 状态，OSC 的 BEL 终止符不算响铃，CAN/SUB 会取消未结束的 OSC。
- 合并规则（`src/renderer/src/components/terminal-pane/pty-connection/notifications/terminal-bell-completion-arbitration.ts`）：BEL 的通知先延迟 250 毫秒；同一批输出里如果有“完成”通知在等待（宽限 250 毫秒，最长 1.5 秒），这个 BEL 就并入那次完成，不再单独通知。

**程序崩溃后的状态清理。** 程序没发清除就退出时，Kiteline 依赖 133 的提示符标记或 pane 退出，不轮询子进程；没有 133 集成的 shell 里，崩溃的 agent 会留下陈旧的“工作中”。herdr 对自报状态的程序做了兜底：只在存在活动记录时，每秒检查一次 pane 的 shell 是否重新成为前台进程组，是则清除（`src/pane.rs`；Linux 上读 `/proc/<pid>/stat` 的 `tpgid`）。这和 Kiteline 的 OSC 7501 记录正好对应。Kiteline 支持 Linux、macOS 和 Windows。Linux 和 macOS 上可以用 tmux 的 `#{pane_current_command}` 判断 shell 是否回到前台，Linux 另可读 `tpgid`；Windows 上 pane 经 ConPTY 桥运行原生进程，`#{pane_current_command}` 能否反映它需要实测。只在存在 working 或 blocked 记录时低频检查，判定后的行为与收到 133 的 A 标记相同。

### 4.7 手机端

**连接活性。** 事件连接断开后固定等 1.5 秒重连，读取失败等 3 秒，两处都不看页面是否可见；页面回到前台时只同步通知，不检查连接是否还活着（`packages/web/src/devices/use-browser-control-connection.ts`）。server 每 20 秒发一次协议层 ping，60 秒没有回应就断开，但浏览器脚本看不到协议层的 ping。手机锁屏恢复后，页面可能停在一条已经失效的连接上，直到系统或浏览器自己发现。

HAPI 的重连策略（`web/src/hooks/useSSE.ts`，规范写在 `docs/api/client-contract/sse.md`）由四个可以分开评价的机制组成：

| 机制         | HAPI 的做法                                                                                                   | 在 Kiteline 里能解决什么                                                                           | 不能解决什么                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 活性探测     | 服务端每 30 秒发应用层心跳；客户端 90 秒没收到任何帧就重连；回到前台时最后一帧早于 45 秒就立即重连            | 挂起后连接已失效但没有触发关闭事件，页面以为还连着。探测到后立刻重连并同步，补回 server 保留的报告 | 页面被系统冻结时脚本不运行，探测也不运行；断开期间没有保留的报告补不回 |
| 连接建立超时 | 10 秒内没有建立就放弃，换新连接                                                                               | 恢复后建立连接卡住。Kiteline 的接口请求和 WebSocket 目前都没有建立超时                             | 已建立连接的失效                                                       |
| 退避加抖动   | 首次立即重试，之后从 1 秒翻倍，上限 30 秒，连续失败 8 次后放宽到 300 秒；加 0 到 500 毫秒抖动；成功后计数归零 | server 重启或长期不可达时，避免所有标签页同时、反复重连                                            | 不提高检测速度。退避过长会拉长漏收的窗口，所以首次重连要立即进行       |
| 后台暂停重连 | 页面隐藏时不重试，回到前台再连                                                                                | 省去隐藏页面的握手                                                                                 | 见下                                                                   |

前三个机制值得采用。“后台暂停重连”不能照搬，因为 Kiteline 的系统通知靠工作台页面接收事件后弹出。下面是源码推导，没有在手机上实测：

- server 对报告的待遇不同（`packages/server/src/connections.ts`，`docs/design/protocol.md` 的“在线终端报告”）。等待输入的报告和普通通知，每个会话保留最新一条，重连后同步；完成和出错的报告只实时分发给当时已连接的页面，不保留。
- 页面隐藏但仍能执行脚本时，Kiteline 现在仍会重连，也仍能弹系统通知。
- 如果改成后台不重连：唯一的接收页面隐藏，连接短暂断开之后，其后的完成和出错通知收不到，回到前台也补不回；等待输入的报告和普通通知要等回到前台才同步，那时页面已经可见，只在页内出现，不再弹系统通知。

活性探测落到 Kiteline 要先补一个应用层信号，因为浏览器现在收不到任何周期性的帧：server 在事件连接上定期发送应用层心跳，或者浏览器回到前台时发一条应用层 ping、由 server 立即应答。两种都是协议改动，要写进 `docs/design/protocol.md`。终端数据连接目前只在收到关闭事件时才进入“连接已断开”，补上同样的信号后可以提前进入，仍由用户决定是否重连；数据连接有流控，新增的帧要说明是否占用信用。

**快捷键栏。** 现有按键表写死在代码里：TAB、ESC、PGUP、PGDN、方向键、`/`、`@`，加 SHIFT、CTRL、ALT 三个一次性修饰键（`packages/web/src/terminal/terminal-aux-keys.tsx`）。下面几项体量不同，分开看。

- **少量固定按键**（小）。增加独立的 `^C`、`^D`、`^Z`、`^L` 键。字母组合键现在只能先点 CTRL 再用输入法输入字母。HAPI 把 Ctrl+C/D/Z/L/X/S/A/E 和 ⇧Tab 都做成了独立按键（`web/src/routes/sessions/terminal.tsx` 的 `COMPACT_DIRECT_INPUTS`），其中 Ctrl+X、Ctrl+S 旁的源码注释给出了原因：在手机输入法上，粘滞 Ctrl 加软键盘字母不稳定。⇧Tab 在 Kiteline 里可以用 SHIFT 加 TAB 发出，但要点两次，也值得一个独立键。改动集中在按键表、手机宽度下的排布和文案；现有的按键回调已经能带修饰键。
- **长按备选**（小）。例如 `/` 长按得到 `?`，`-` 长按得到 `|`（HAPI `web/src/components/QuickKeys/QuickKeys.tsx`）。Kiteline 的长按目前只用于方向键连发。
- **粘贴回退**（小）。剪贴板不可读时，粘贴入口目前直接隐藏；可以退化为打开撰写框。
- **只从按键栏唤起键盘**（小）。点终端只聚焦不弹键盘，阅读时不被键盘挡住（Ovis 用 `inputmode="none"` 实现）。Kiteline 已经在手机上用 `virtualkeyboardpolicy="manual"` 加 `navigator.virtualKeyboard.show()` 控制软键盘（`packages/web/src/terminal/keyboard-input.ts`），这个选项应在这套逻辑里实现，不另外引入 `inputmode`。
- **可编辑按键栏与按键宏**（独立事项）。Ovis 允许增删和排序，把最多 4 个按键串成一个键，文本键可选附带 Enter（`docs/terminal-input.md`、`src/lib/keyBar.ts`）。Kiteline 目前没有按键栏配置：浏览器偏好都存在 `localStorage`，不跨设备；设备上保存的“快捷方式”是启动会话的命令，不能复用为按键宏；server 没有用户偏好的存储。所以它需要新的数据模型、编辑界面，以及“只存本机浏览器”还是“新增协议与存储”的决定。
- **断线草稿**（独立事项）。断线后终端变为只读，这期间敲的键被丢弃。Ovis 把已知断线时输入的可打印文本转为显式草稿，由用户决定发送或丢弃，重连后不自动重放；控制序列直接丢弃。Kiteline 要做，需要在显示层截获被丢弃的输入，定义草稿的生命周期和“发送或丢弃”的界面。

**撰写相关的小交互**（Tern）。

- 引用到撰写：在终端选中文本后，菜单提供“引用到撰写”，把选区以 Markdown 引用（每行前加 `> `）预填进撰写框，不发送。手机上让 agent 看一段报错很常用。
- 插入路径：撰写框和快捷键栏提供从工作区选路径的入口，复用文件名搜索，插入工作区相对路径。

**把图片交给 agent。** 终端直接接收拖放和粘贴的图片：上传到设备，再把路径以粘贴方式写入终端。Kiteline 的终端粘贴目前只读纯文本；撰写框已有上传并插入设备绝对路径，这是把同一条链路接到终端上，上传位置和清理策略要写清。按 Orca 源码注释的说法，Claude Code、Codex 会把粘贴进来的图片路径识别为附件。Orca 的细节分布在四个文件里：

- 只有不含空格和 shell 特殊字符的路径才原样写入，否则按目标 shell 转义，因为带空格的裸路径会被拆成多个参数（`src/shared/terminal/input/image-path-paste.ts`）。
- 临时文件名只保留不会被 shell 展开的字符（`src/main/window/clipboard/clipboard-image-temp-file.ts`）。
- 扩展名按图片字节签名判断（`src/shared/file-content/image-file-signature.ts`）。
- 写入前重新确认目标终端仍是拖放时的那个，否则放弃（`src/renderer/src/components/terminal-pane/input/file-drop/terminal-drop-path-writer.ts`）。

**Android 系统分享**（独立事项）。在任意 App 里“分享到 Kiteline”，再选择设备、工作区和会话。HAPI 的实现是在 manifest 声明 `share_target`（`web/vite.config.ts`），Service Worker 拦截这次 POST（`web/src/sw.ts`），把表单写入 IndexedDB 后 303 重定向到应用内页面，数据不经过 server；中转记录 1 小时过期（`web/src/lib/shareTransfer.ts`）。只对已安装的 PWA 有效。在 Kiteline 里它是一条独立的任务流，需要这些新部件：

- manifest 的 `share_target` 声明，接收路径要落在某个 Service Worker 的作用域内。
- 一个不依赖通知设置的 Service Worker 注册路径，以及接收分享 POST 的 `fetch` 处理。Kiteline 唯一的 Service Worker 作用域是 `/notification-worker/`，只在用户开启系统通知后注册（`packages/web/src/terminal/system-notifications.ts`），而系统通知默认关闭；它目前也没有 `fetch` 处理。没有 Service Worker 接住时，server 对 `/api/` 之外的 POST 一律返回 405。
- 中转存储和过期清理。网页目前不使用 IndexedDB。
- 应用内的分享入口页面，要能经过未登录时先登录的流程。
- 设备、工作区和会话的选择界面，之后接到现有的上传链路。

**收件箱。** 把所有设备上需要处理的终端汇成一个列表，按等待输入、出错、完成排序，显示已处于该状态多久。Kiteline 的状态列表按工作区分开，手机导航入口只显示所有工作区的提醒会话总数，没有合并后的列表。Orca 的 Jump Palette（`docs/site/content/docs/model/quick-open.mdx`）有两个好细节：空查询时第一组是最多 6 个最近会话，数字键直达；打开列表时冻结成员和顺序，防止状态变化让行在手指或光标下移动。桌面端可以做成快捷键面板，输入时匹配设备、工作区和会话名，文件名复用现有搜索；终端聚焦时按键属于程序，快捷键要避开。已安装的 PWA 还可以把计数同步到应用图标（`navigator.setAppBadge`）；HAPI 默认关闭这一项，因为部分 Windows 配置下角标渲染错位。

**多端提示。**

- 会话的实际尺寸与本显示期望的不一致时，提示“尺寸由另一客户端决定”，给一个“按此窗口调整”按钮。Orca 在手机接管终端后，桌面上会显示“仍是手机尺寸”的提示和恢复按钮（`src/renderer/src/components/terminal-pane/mobile-driver/MobileDriverOverlay.tsx`）。
- 显示还有哪些客户端附着。Tern 有按会话的在场显示，官网演示里客户端旁还带“正在输入”的标记。server 已经知道每个网页显示和远程 `terminal attach`；在设备上直接附着私有 tmux 的客户端不经过 server，不在其中。

这两项能解释“为什么画面重排了”和“为什么混进了别的字符”。

### 4.8 终端里的路径链接

**现状。** 链接识别在网页里完成（`packages/web/src/terminal/file-links.ts`）。相对路径固定以工作区根目录为基准，不跟随 `cd`；桌面只识别完整、无空格的 ASCII 路径；不校验路径是否存在。被 TUI 用真正的换行切开的路径和 URL 不能整体打开：桌面只合并软换行的行，点击得到的是不完整的片段；手机选区一旦跨过真换行，菜单里就不出现“打开链接”和“打开文件”。程序用 OSC 8 超链接输出的 URL 不受影响。

**做法**（Orca，`src/shared/terminal/links/` 与 `src/renderer/src/components/terminal-pane/links/`）：

- **当前目录。** recorder 解析 OSC 7 报告的当前目录，作为相对路径的基准；不在工作区内就退回根目录。recorder 目前只注册了 OSC 9、777、7501、133。因为识别在网页里，还需要在附着数据与会话元数据中增加当前目录，并随变化推送；`SerializeAddon` 不保存 OSC 7，由网页单独解析的话重新附着后会丢失。很多 shell 默认不发 OSC 7，文档要说明。Orca 在没有 OSC 7 时退回 pane 的启动目录。
- **存在性校验。** 悬停时把同一次的多个候选路径一次批量发给设备确认，存在才显示为链接；无法核实的路径算“不可核实”，不算不存在（`src/renderer/src/components/terminal-pane/links/files/terminal-path-existence-batch.ts`）。需要新增一个批量的存在性查询。
- **硬换行拼接。** Orca 用字符集 `[A-Za-z0-9._~@%+=:,/\\-]` 判断相邻行的首尾能否拼成一条路径（`hard-wrapped-terminal-path-fragments.ts`）。CloudCLI 对 URL 有同样的算法（`server/modules/websocket/services/shell-websocket.service.ts`）：起始行含 `https?://` 时，后续各行只要完全由 URL 合法字符组成就追加，可以用在登录链接上。
- **含空格的路径。** 以 `/`、`~/`、`./`、`../` 或盘符开头的路径最多向后尝试 10 个词，每多一个词生成一个候选，交给存在性校验。其他相对路径只延伸到第一个文件名，因为 `src/a.ts src/b.ts` 这类列表很常见。遇到引号、括号、`://` 或下一个带根前缀的路径就停止（`terminal-spaced-path-candidates.ts`）。

拼接和空格候选都只在存在性校验通过时生效，用来控制误报。

### 4.9 从终端打开工作台视图

Tern 的 `tern open PATH [--wait]` 让终端里的程序把文件推到正在看的窗口；加 `--wait` 时命令阻塞到文件关闭，于是 `EDITOR='tern open --wait'` 就能用它编辑提交消息。请求优先投递给正在显示该会话且有焦点的窗口，否则给最近连上的窗口。

对应到 Kiteline 是 `kiteline-agent open PATH[:行[:列]] [--preview] [--wait]`，用 `KITELINE_WORKSPACE_ID` 和 `KITELINE_SESSION_ID` 定位来源。用途：agent 写完报告后直接让它出现在用户的手机上；在浏览器编辑器里写提交消息。需要新增一条从设备经 server 到页面的请求，并定义三件事：投递给哪个页面（正在显示该工作区且最近活跃的）；没有页面时返回明确错误；`--wait` 期间页面断线时的结果，可以沿用退出码 3。

### 4.10 其他事项

这几项都要先写设计再决定。

- **定时任务的前置检查**（Orca `src/main/automations/`）。任务可以带一条检查命令：退出码 0 才运行；非 0、出错或超时（默认 60 秒）记为“已跳过”并进入运行历史；只有按计划触发的运行做检查，“立即运行”绕过。Kiteline 现在只能写成 `check && run`，检查失败会显示为“失败”。它在 Kiteline 里不只是增加一种跳过原因，下面是源码事实：
  - 现有的三种跳过（错过、重叠、容量）都在接纳时同步决定，位于任务的串行队列里；跳过的运行没有开始时间。检查命令要运行一段时间，要么在串行队列里等待（期间停止、暂停等所有任务操作都被阻塞），要么引入一个新的进行中阶段。
  - 任务目前没有任何时长上限，检查的超时停止是新机制；检查命令的输出存在哪里也要新定。
  - 要重新定义的规则：检查期间是否占用并发名额、是否算重叠；检查耗时与迟到容差的关系；单次计划在检查失败时算已消耗还是错过；agent 重启时处于检查阶段的运行如何恢复；agent 停止时检查进程如何停止。
  - 触及的部分：任务定义的字段与校验（`packages/shared/src/protocol/tasks.ts`、`packages/agent/src/tasks/schedule.ts`）、运行时保存的参数快照、本机 CLI（`packages/agent/src/cli/tasks.ts`）、网页表单与中英文文案、运行状态与原因的类型，以及设计文档和用户指南。
- **定时任务在终端会话里运行。** Orca 的定时 prompt 在真实终端里交互运行，用户事后可以打开那个终端接着对话；每个任务保留最近 3 个运行终端，用户用过、看过或使用情况不明的不自动关闭。这会打破 Kiteline“任务无 PTY”的设计不变量，还要重新定义“运行结束”，因为 agent 的 TUI 跑完不会自己退出。
- **更多预览类型**。Kiteline 目前预览 PNG、JPEG、GIF、WebP。CloudCLI 还支持 PDF、SVG、音视频（`src/modules/code-editor/utils/previewableFile.ts`）；agent 常产出截图、录屏和报告，在手机上直接看有用。安全上要分清各层的作用（`src/modules/code-editor/CodeEditorMediaPreview.tsx`）：
  - PDF 文件头检查：看前 1024 字节里有没有 `%PDF-`。它只是粗筛。把这个函数原样抽出、在内存里执行的结果：含 `%PDF-1.7` 注释的 HTML 能通过，只有 PDF 文件头的普通文本也能通过，不含该标记的 HTML 被拦下。它不能证明内容是有效的 PDF。
  - 固定内容类型：通过检查后，CloudCLI 把预览 Blob 的类型固定为 `application/pdf`，让浏览器交给 PDF 处理器而不是当 HTML 解析。阻止伪装的 HTML 执行主要靠这一层。浏览器在这种情况下的实际行为没有测试。
  - 承载方式：同源、不加 sandbox 的 iframe，因为内置 PDF 查看器在 sandbox 框架里无法加载。它本身不提供隔离。
  - SVG 只走 `<img>`，脚本不会执行，也不提供在新标签页打开。
  - Kiteline 的 server 目前忽略 `Range`，大文件需要支持分段读取。同源显示 PDF 要按 Kiteline 的边界重新评估，用 pdf.js 渲染可以避免让浏览器在工作台的 origin 里解析文件。
- **只读附着与结束会话的保护。** `terminal attach --read-only` 不注入输入、不参与尺寸，用于在第二块屏上看着 agent 跑而不误触（herdr 的 `terminal session observe`）；Kiteline 的附着目前都可以输入。Kiteline 结束任何会话都要确认一次；Tern 只在会结束正在运行的程序时才确认，空闲 Shell 直接结束，并且可以锁定会话防止误结束（`confirm-close running` 和 `session lock`）。价值不高，成本也低。
- **高延迟下的预测回显**（Tern）。往返时延超过 30 毫秒时本地先显示键入的字符，超过 80 毫秒时给猜测加下划线；猜测如何确认和回滚，文档没有说明。全屏 TUI 自己绘制输入框，猜错时要能干净回滚，成本高。建议先测量手机网络下的实际往返时延。
- **Shift+Enter 的编码。** Orca 按程序开启的键盘协议选择编码：kitty 键盘协议下发 `CSI 13;2u`，modifyOtherKeys 下发 `CSI 27;2;13~`，否则退回 `ESC CR`（`src/shared/terminal/protocol/input-modes/terminal-modified-enter-encoding.ts`）。Kiteline 的网页终端对 Shift+Enter 没有专门处理，沿用 xterm.js 的默认编码；tmux 预设没有开启扩展按键（tmux 3.4 默认关闭）。网页输入经 `paste-buffer -r` 以原始字节注入，不受 tmux 按键编码影响；但程序查询键盘协议时由 tmux 作答，远程 `terminal attach` 的按键也经过 tmux 编码。所以要分别评估两件事：网页按程序模式选择编码，以及是否在预设中开启 `extended-keys`。
- **在 Docker Sandboxes 中运行 agent。** Docker Sandboxes（命令行名 `sbx`）用 microVM 隔离，默认限制出站网络（CloudCLI `docker/README.md`）。Kiteline 的 agent 只做出站连接，与这个网络模型契合，只需放行 server 主机。可以在“在容器中运行”里补一节，前提是先实测 sbx 能否持久化 agent 数据目录、能否长驻 `kiteline-agent run`。

## 5. 值得参考的工程做法

- **补丁台账**（herdr `vendor/*.patches.md`）。每个 vendored 补丁写明原因、上游讨论、基线 commit、涉及文件、验证命令和移除条件；CI 检查补丁已登记，并能在 vendored 树上反向应用。可用于 `native/tmux/series`。
- **能力协商**（herdr `AGENTS.md` 的端点契约、HAPI 的 `/health`）。server 宣告支持的方法或能力位，新字段一律可选，缺少某个可选功能只禁用对应动作，不断开连接。Kiteline 目前要求 server、agent、工作台和远程 CLI 版本完全一致，这是有意的取舍；如果将来要容忍 agent 版本滞后于 server，这是现成的模式。
- **超时必须由执行端确认取消**（Ovis，提交 `0321c9e`）。只有执行端回复已取消，才能报“未发送”，否则只能报“结果未确认”。可以据此审计 Kiteline 的 send 路径在超时后是否可能延迟生效。
- **用差分测试验证恢复。** 4.3 的实验说明，恢复类逻辑要以“恢复后与连续处理等价”为标准，枚举切分位置比较最终状态，不能只检查中间产物。这个办法也适用于现有的检查点与尾段。
- **用浏览器测试覆盖手机布局**（HAPI `web/e2e-fixtures/`、`e2e/`）。把单个组件挂在独立页面上，Playwright 只起 Vite；在手机视口（412×915）下做几何断言：`scrollWidth === clientWidth`、元素右边缘不超出视口。Kiteline 没有 Playwright，界面靠人工检查，可以先把“手机宽度无横向滚动”“快捷键栏不被输入法遮挡”做成这类测试。Chromium 97 难以在 Playwright 里固定版本，那部分仍需人工。
- **可构造状态的测试与截图。** Tern 的测试工具能直接构造“重连中”“高延迟”“远端输出暂停”等状态再截图对比；Ovis 的在线演示是同一份客户端构建加一个替换 `fetch` 和 `WebSocket` 的假传输层（`site/demo/transport.ts`），同时用于回归测试；Orca 把 113 个请求时序场景（迟到结果、卸载后重挂等）录成黄金文件，每次从当前代码重新生成并比对（`mobile/rpc-foundation/pilot-scenarios.json`）。Kiteline 的断线、记录不可用、历史缺口、迟到结果归原目标等状态很多，值得有类似手段。
- **输入协议语料**（herdr `tests/fixtures/keyboard_protocol_corpus.tsv`）。用表格列出各种键盘协议下字节与按键语义的对照，表格驱动测试。可用于手机快捷键栏和 Android 输入的回归。
- **把“server 能看到什么”写清楚**（Ovis `docs/relay.md` 的 Trust model）。Kiteline 的 server 不保存终端和文件内容，但转发时能看到它们。设计文档里目前没有讲信任模型的章节，可以按“能看到什么、不能做什么、谁是信任根”补一节。
- **读配置文件前先检查**（CloudCLI `server/modules/websocket/services/shell-websocket.service.ts` 的 `readRegularConfigFile`）。读之前确认是普通文件且大小在上限内，防止仓库里的符号链接指向 FIFO 或 `/dev/zero`；写配置用临时文件加改名。agent 读工作区内任何配置时都适用，4.1 中列出被忽略文件的清单文件就是一例。Orca 对 `orca.yaml` 的解析同样严格：任何位置出现重复键则整个文件作废，并把每项限额和超限后果写进用户文档。
- **限额文档写清到达上限后的行为**（Tern）。每个上限列出数值和触发后发生什么。可以对照检查 `docs/guide/reference.md` 的“限额”是否每项都写了。

## 6. 建议的分批

成本是按各节列出的范围做的工程判断，不是实测的工期。

**较小、可以直接做的。**

1. agent 指南与 skill 桩（4.2）
2. 定时任务不继承终端身份，在任务子进程环境处清理（4.4）
3. 手机上少量固定按键、长按备选、粘贴回退（4.7）

**要先做原型或先定契约的。**

4. 解析器不空闲时的画面恢复（4.3）。先用差分测试验证关键反例，再估成本
5. 发送守卫与“发送后等待状态”（4.4）。先写清它们检查什么、等的是什么；`terminal new` 等待就绪的选项同属这一组
6. 事件连接的活性探测、建立超时和退避（4.7）。要先加应用层心跳或回到前台时的应用层 ping；不采用后台暂停重连

**各自成型、分别评估的中等功能。**

7. worktree 创建并登记为工作区（4.1）；删除、合并、带上被忽略的文件和 setup 脚本各自另行评估
8. 分支对比（4.5）。基准校验沿用现有的对象 ID 方式，并在 Git 2.23 上验证
9. diff 行批注，首版只支持新侧（4.5）
10. 发布分支（4.5）。代码量小，但要先修改 Git 设计文档里关于推送目标的约定
11. 跨会话等待（4.4）
12. 终端创建的 `--request-id`、退出码 3 诊断里的核查命令、拒绝发给自己、“人优先”的输入计数（4.4）。都不依赖调用凭据
13. 终端路径链接改进（4.8）
14. 图片拖放与粘贴到终端、收件箱（4.7）
15. OSC 133 命令计时，只做计时并显示结果（4.6）；崩溃后的状态清理（4.6）

**需要单独立项评估的。**

16. 经 IPC 的状态上报命令与长任务包装（4.4）。child 记录的等待、提醒和清除语义要先设计
17. 编排安全规则中依赖调用者身份的部分：限速、深度、审计（4.4）。取决于是否引入调用凭据
18. 定时任务前置检查（4.10）
19. Android 系统分享（4.7）
20. 可编辑按键栏、按键宏、断线草稿（4.7）
21. OSC 9;4 后备、命令文本识别（4.6）
22. `kiteline-agent open --wait`（4.9）
23. 4.10 的其余事项

没有列入的小项（只从按键栏唤起键盘、引用到撰写、插入路径、应用图标计数、多端提示、BEL、撤销最近一次提交、提交消息生成，以及机器可读的 `doctor` 输出）彼此独立，各自按 4.2、4.5 至 4.7 的说明评估。

## 7. 未验证的事项

这些靠读源码和 `Model` 层实验确认不了，动手前值得先实测：

- **4.3 在真实环境里的表现。** 实验只覆盖 recorder 的 `Model`。浏览器里的 xterm.js、真实 tmux 和各平台上的恢复行为没有验证；DCS、APC 等其他字符串序列和超限前缀也没有覆盖。
- **Git 2.23 上的实际行为。** `rev-parse --end-of-options` 的失败方式，以及 `merge-base --`、`diff --name-status -M -z`、`ls-files --others --exclude-standard -z` 是否可用，都只来自发布说明和源码阅读。
- **状态上报命令的必要性。** 各程序的 hook 或工具子进程能否打开 `/dev/tty`，没有核实。Kiteline 一侧可以确定的是：凡是写进该会话终端的 OSC 7501 都会被解析，不区分写入者。所以 hook 只要能写 `/dev/tty` 就不需要新通道，但那样写入的字节可能与 TUI 的输出交错，不带 id 时还会覆盖程序自己的根记录。
- **OSC 7501 支持矩阵**来自 Orca 的测试，Kiteline 没有复核。第 3 节关于 OpenCode 2.2.6 发送 OSC 7501、以 idle 结束回合的说法是转述，没有读到原始记录。各程序当前版本的上报内容，以及它们用什么状态结束回合，需要在 Kiteline 会话里逐个实测。
- **OSC 9;4。** 各程序在 Kiteline 会话里是否发送；Claude Code 在上报 OSC 7501 之后是否还发；ConEmu 和 iTerm2 之外的终端对状态 2 和 4 的解释是否不同。
- **能否从终端模型里可靠截取 OSC 133 的 B 与 C 之间的命令文本。**
- **粘贴与 Enter 之间是否需要间隔。** Kiteline 的 `send --paste … --enter` 先用一次 tmux 调用注入正文，再用另一次独立的调用注入回车，中间没有刻意的延迟（`packages/terminal-recorder/src/input.ts`）。herdr 在两者之间固定延迟 300 毫秒，源码没有说明理由；对 Windows 上的 Codex，它判定延迟不可靠，改在 Enter 前发送一个非字符键作为粘贴边界（`src/app/api/agents.rs`）。Kiteline 是否有同类问题需要实测，它影响 4.4 的发送后等待。
- **Windows 上 `#{pane_current_command}` 的取值。** pane 经 ConPTY 桥运行原生进程，tmux 看到的前台进程可能是桥本身，影响 4.6 的崩溃后状态清理。
- **手机上的连接与通知。** 4.7 关于隐藏页面的结论是源码推导。隐藏页面的定时器节流、页面冻结的时机、Android Chrome 对后台 WebSocket 的处理、失效连接要多久才被发现，都要在真机上看。
- **新增的固定按键经现有按键通道编码后的实际字节**，只读了代码。
- **PDF 预览。** 浏览器对固定为 `application/pdf` 的 Blob 是否还会嗅探内容；PDF 查看器不可用（设为下载、手机上的 iframe）时的行为。
- **Android 系统分享。** Chromium 97 和 Android Chrome 对 `share_target` 的支持情况；分享的请求由 Service Worker 接住之前，登录状态如何处理。
- **Claude Code 和 Codex 的登录链接是否用 OSC 8 输出。** 是的话在 Kiteline 里现在就能打开，4.8 的 URL 拼接对它们的必要性下降。
- **Claude Code、Codex 是否把粘贴的图片路径识别为附件。** 依据只有 Orca 的源码注释。
- **sbx** 能否持久化 agent 数据目录、能否长驻 agent 进程。
- **Tern** 的全部机制描述无法对照实现。
