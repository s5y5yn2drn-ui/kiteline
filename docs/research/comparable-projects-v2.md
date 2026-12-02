# Kiteline 同类项目调研：值得吸收的特性

调研日期：2026-12-01 至 2026-12-02。Kiteline 基线：`main` @ `eb48287`。

## 1. 结论

调研了 18 个同类产品的源码和文档，从中找出一批值得在 Kiteline 里尝试的机制，都不需要与任何一家 agent 程序耦合。调研没有运行这些项目，也没有在相同条件下比较各项目的终端可靠性，所以不对它们做整体排名。

值得吸收的东西集中在七个方面：教 agent 使用工作台的方式、agent 驱动 agent 的编排原语、从看 diff 到把反馈交给 agent 的评审回路、并行跑多个 agent 的工作区（worktree）、通知与注意力、连接与手机端的细节、设备端长期运行的健康。

每条建议都分开评估了收益和长期维护代价。把两者放在一起看，最值得先做的是下面十项。序号是建议的考虑顺序。前六项不改协议，留下的长期接口只有第 1 项的命令名和指南主题名、第 3 项的一个本机命令；后四项各带一份要维护的契约（协议字段、CLI 参数或新的文件落点）。

| 序  | 建议                                                                     | 主要出处                                      | 收益 | 首次成本                   | 长期维护代价           | 章节 |
| --- | ------------------------------------------------------------------------ | --------------------------------------------- | ---- | -------------------------- | ---------------------- | ---- |
| 1   | 随版本发布的 agent 指南和 skill 桩，配一份 CLI 表面的基线测试            | Orca、herdr、Paseo、bb、Paradev               | 高   | 低；基线测试低到中         | 低；命令名成为长期接口 | 4.2  |
| 2   | 系统通知按焦点而不是按“页面可见”判断，加类别开关和“下一个需要处理的终端” | cmux、Synara、Traycer                         | 中高 | 低                         | 低                     | 4.6  |
| 3   | 把已有的 worktree 登记为工作区                                           | super.engineering、Tern（tern.build）、Emdash | 中高 | 低                         | 低                     | 4.1  |
| 4   | 回到前台时探测事件连接，加建立超时和退避                                 | T3 Code、Paseo、Synara、Emdash、Zeron、HAPI   | 中高 | 低到中，探测期限要真机实测 | 低；不改协议           | 4.7  |
| 5   | 内存不足时保住 agent：示例单元的 OOM 策略和会话进程的 OOM 分数           | bb                                            | 中高 | 低，要先验证               | 低                     | 4.11 |
| 6   | diff 上的意见直接进撰写框；有会话在工作时切分支先提醒                    | MonoCode、T3 Code                             | 中高 | 低                         | 低                     | 4.5  |
| 7   | 用一条命令启动会话，调用方指定会话 ID，等待能返回“已结束”                | Paradev、bb、Paseo                            | 中高 | 中                         | 低到中                 | 4.4  |
| 8   | worktree 创建并登记，创建后用设备快捷方式做准备                          | Emdash、herdr、Orca 等                        | 高   | 中                         | 低到中                 | 4.1  |
| 9   | 分支对比，带有明确来源的默认基准                                         | CloudCLI、T3 Code、Paseo                      | 高   | 中                         | 低到中                 | 4.5  |
| 10  | 交给 agent 的附件落在工作区之外并自动清理；终端直接接收图片              | cmux、Orca、Paseo                             | 中高 | 中                         | 低到中                 | 4.7  |

第 1 项成本最低，也是第 7 项和其他编排原语能否被 agent 正确使用的前提，建议最先做。另有两项方向成立、但要先做原型或先定契约：解析器不空闲时的画面恢复（4.3），直接移植 Orca 的实现在受控实验里出现了反例；发送守卫与“发送后等待状态”（4.4），它是否可靠，取决于 Claude Code、Codex 在同一次读取里收到“粘贴结束标记加回车”时会不会提交，这一点还没有实测。

Kiteline 现在就有四处问题，不依赖其他建议，可以直接处理：

- 撰写框上传的文件默认落在工作区根目录，从不清理，容易被一起提交进 Git（4.7）。
- 程序正常退出时，正在等待它的调用方得到 `recording_unavailable`，而文档和帮助文本把这个结果引向 `recover`（4.4）。
- 程序被强行结束后，备用屏和鼠标模式会留在终端上，之后的输出不进入历史，现有的恢复动作都纠正不了（4.6）。
- 心跳用墙上时钟计超时，系统时间跳变会误断健康的连接（4.7）。

其他项目的修复史和删除记录在几件事上方向一致，决定了下文若干建议的范围：

- **状态只采信程序带内上报。** 靠改写各家 agent 的 hook 配置取得状态的项目，代码量都很大；有修复史可查的修了很多次，其中几个遇到打断之后状态卡住的问题（第 3 节、4.6）。要扩大覆盖面，用通知命令和指南里的配方，让用户自己接（4.4）。
- **保持各组件版本完全一致。** 允许新旧版本共存的项目，兼容分支成百上千，清理拖期，还出过旧端剥掉新字段后照常执行的问题（第 5 节）。
- **不接代码托管平台的 API。** GitHub、GitLab 这类平台下文统称 forge。内置的 PR 与 CI 状态在几个项目里各是一万到十万行的代码；用一个通用的工作区状态条目代替（4.5）。
- **创建 worktree 之后的准备交给设备上的快捷方式。** 读取并运行仓库里的脚本，要么不安全，要么要维护一套批准机制（4.1）。
- **指南只打印，不做安装器。** 做了安装器的项目反复修改策略，并覆盖过用户改动（4.2）。

“不耦合 harness”不等于实现简单：下文对每项主要建议写明它新增的状态、对外契约和要长期验证的内容，全部建议的分批见第 6 节。

## 2. 调研对象与方法

每个项目以指定版本的源码和仓库内文档为证据，逐项对照 Kiteline 的文档和源码。所有项目都没有运行；Tern（stencil.so）只有文档和 SDK，Tern（tern.build）和 super.engineering 只有官网文档和公开发布的二进制。下文引用其他项目时，路径相对于该项目的仓库根目录，版本即下表所列；Kiteline 的路径相对于 Kiteline 仓库根目录。

有两个产品都叫 Tern，作者、语言和分发方式都不同，下文一律带域名区分。

| 项目                                                 | 版本                                                  | 形态                                                                                                                   | 主要借鉴点                                                                  |
| ---------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [herdr](https://github.com/herdrdev/herdr)           | `e8d7d97`，0.9.5                                      | Rust 终端复用器，后台 server 持有 PTY，TUI 客户端                                                                      | 带守卫的 prompt 与等待、第三方状态上报约定、worktree、agent skill 的写法    |
| [Orca](https://github.com/stablyai/orca)             | `3952fe61`                                            | Electron 桌面应用，独立终端守护进程，手机 App                                                                          | 终端运行时的工程细节、worktree 模型、CLI 与编排协议、diff 批注              |
| [Ovis](https://github.com/devswha/ovis)              | `0321c9e`                                             | 建在 herdr 上的浏览器、手机、桌面客户端                                                                                | 手机终端输入、agent 驱动 agent 的安全规则                                   |
| [HAPI](https://github.com/tiann/hapi)                | `b95e8d1`                                             | CLI + hub + PWA 与原生 App                                                                                             | 重连策略、手机快捷键、PWA 集成、worktree                                    |
| [CloudCLI](https://github.com/siteboon/claudecodeui) | `64d2c97`                                             | 单机 server + React 工作台                                                                                             | Git 功能面：分支对比、worktree、发布分支                                    |
| [Tern（stencil.so）](https://stencil.so/tern)        | 闭源；SDK 仓库 `9a8766b`，文档访问于 2026-12-01       | Rust 原生终端 + daemon                                                                                                 | OSC 9;4 与 OSC 133 的用法、`open --wait`、撰写相关的小交互                  |
| [cmux](https://github.com/manaflow-ai/cmux)          | `567cda95`，0.65.2                                    | 原生 macOS 终端（libghostty），本机 socket 控制面和 CLI；agent 以原生 TUI 运行，状态主要来自为 19 种 agent 安装的 hook | 通知的焦点规则与未读导航、通知命令、端口归属、通用的工作区状态条目          |
| [Paseo](https://github.com/getpaseo/paseo)           | `6eb595f`，0.19.0-beta.1                              | Node 守护进程加独立的终端进程；手机、Web、桌面和 CLI；聊天界面驱动各家 agent                                           | 跨版本兼容的代价、连接判活、浏览器测试写法、skill 安装器的教训              |
| [Paradev](https://github.com/ParadevAI/Paradev)      | `08c3731e`，2.0.13                                    | Electron 加每台机器一个主机服务和 pty 守护进程，经中继连接；终端与聊天两种模式                                         | 往 shell 里打字启动程序的坑、泄漏的终端模式、CLI 表面基线、worktree 删除    |
| [Emdash](https://github.com/generalaction/emdash)    | `42d898e`，1.2.14                                     | Electron 桌面应用，在 PTY 里运行各家 CLI，可经 SSH 使用远程主机                                                        | worktree 创建流水线、连接监督的 ADR（架构决策记录）、建了又拆的持久操作队列 |
| [T3 Code](https://github.com/pingdotgg/t3code)       | `1b59ab3b`                                            | Node server 加 Web、桌面和手机客户端；聊天界面驱动各家 agent                                                           | 共享检出守卫、连接探测、用 trace2 识别 hook、worktree 清理的安全清单        |
| [Synara](https://github.com/Emanuele-web04/synara)   | `d78979a`，1.7.0                                      | T3 Code 的衍生项目（依据它的 LICENSE、CHANGELOG 和 ADR）                                                               | 事件循环卡顿监测、按类别的请求预算、连接判活的修正                          |
| [bb](https://github.com/get-bb/bb)                   | `4d7a9af`，0.50.0                                     | server 加每台机器一个出站连接的守护进程；Web、桌面、手机和 CLI                                                         | CLI 与指南的防漂移测试、worktree 删除的无损判定、OOM 优先级、测试纪律       |
| [Zeron](https://github.com/zeronsh/zeron)            | `2849e8f`，0.3.23                                     | Rust 守护进程加原生桌面界面和手机 App，可选多设备同步                                                                  | 断线续传、报告文本清洗、预览的独立 origin、服务单元生成                     |
| [MonoCode](https://github.com/hardbeat920/monocode)  | `09d0443`，0.16.0                                     | Tauri 桌面应用，全部经程序化接口驱动 agent，不运行 TUI                                                                 | 统一的“加入撰写框”、每会话调用 token、通知静音                              |
| [Traycer](https://github.com/traycerai/traycer)      | `3247196`                                             | 只开源了客户端、CLI 和协议，主机与云端闭源                                                                             | 协议版本协商的坑、跨会话操作的能力分级、hook 命令的约定                     |
| [Tern（tern.build）](https://tern.build/)            | 闭源；v0.7.10 二进制，网站访问于 2026-12-02           | Go 写的守护进程，带 TUI、Mac 应用和手机网页                                                                            | 登记已有的 worktree、发送守卫的结构化原因、诊断报告                         |
| [super.engineering](https://super.engineering/)      | 闭源；Linux nightly `e7a1b735`，文档访问于 2026-12-02 | Rust 原生桌面应用加 `se` 命令行                                                                                        | 登记 worktree、每个工作区的目标分支、私密文件                               |

表中从 cmux 往后的十二个项目，多数的主界面是自己的聊天界面，经各家 agent 的 SDK、app-server 或 ACP（Agent Client Protocol）驱动。让 agent 以原生 TUI 在终端里运行的有 cmux、Emdash、Paradev 和 Traycer 的终端模式，以及 Tern（tern.build），其中 cmux 的定位与 Kiteline 最接近；它们的状态都靠改写各家 agent 的 hook 配置取得。这两种做法（经程序化接口驱动 agent、改写 agent 的 hook 配置）都不在借鉴范围内，第 3 节给出它们的代价。

报告里的结论分五个层级，关键处会注明：

- **源码事实**：对照上表版本的源码或仓库内文档确认，给出文件路径。Kiteline 的现状描述也属于这一层。
- **受控实验**：在隔离环境里实际运行得到的结果，有三类。一是在 Kiteline 基线的独立副本上直接调用 recorder 的 `Model`、报告解析函数和本机命令解析函数；二是在私有 socket 上用系统的 tmux 3.4，或在临时目录里用系统的 Git 2.43 复现某个行为；三是把其他项目的单个纯函数原样抽出在内存里执行。这些实验不经过完整的 Kiteline（浏览器、server、agent 和真实的 agent 程序），系统的 tmux 没有打 Kiteline 的补丁，Git 也不是 Kiteline 要求的最低版本 2.23，输入是人为构造的，结论只在这个范围内成立。环境：Linux，Node 22.23.5（仓库要求 22.23.3），`@xterm/headless` 6.1.0-beta.303，`@xterm/addon-serialize` 0.15.0-beta.301（已应用仓库内的补丁）。
- **源码推导**：从调用链或官方文档推出的行为，没有实际触发。
- **设计建议**：报告对 Kiteline 的建议，不是任何项目的现成事实。
- **未验证**：需要手机、Windows 或 macOS、真实 agent 程序、真实的 systemd 或完整运行其他项目才能确认的事，集中列在第 7 节。

闭源产品的机制描述来自官方文档和公开发布的包，无法对照实现。各项目的浅克隆只有一个提交，修复史来自 CHANGELOG 和源码注释里的 issue 编号。外部规范（Git 各版本的发布说明与文档、systemd 与内核文档、ConEmu 与 iTerm2 的转义序列文档、各 forge 的文档）访问于 2026-12-02。

**怎样评估一条建议。** 每条建议除了说明收益（谁在什么场景下得到什么、现在怎么绕过），还单独评估长期维护代价，它与首次开发成本不是一回事。评估时看五样东西：新增了哪些要一直兼容的面（协议字段、CLI 参数与输出、存储和配置格式、环境变量名）；是否依赖会变的外部东西（某家 forge 的 API、`gh` 这类外部命令的输出、某个 agent 程序的行为、浏览器和操作系统的差异）；平台矩阵和测试负担；安全面；出问题时好不好查。其他项目在同一件事上修过多少次、有没有做了又删掉，是代价最直接的证据，文中尽量给出。一项功能收益不错但代价高时，给出只取其中一小部分的窄版。

## 3. 背景：程序状态从哪里来

Kiteline 的状态只来自程序自己发出的 OSC 9、OSC 777 和 OSC 7501（Program Status Protocol）。这一节说明这条路现在覆盖到哪里，以及别的项目走另一条路付出了什么。

**OSC 7501 的覆盖面。** Orca 同样实现了 OSC 7501，并在 `src/main/agent-hooks/README.md` 里维护一张支持矩阵，标注更新日期 2026-11-17，每行注明核实方式。

发送 OSC 7501 的程序（Orca 在会应答探测的 PTY 里实际运行验证，Kiro 除外）：

| 程序                          | 版本                         | 备注                                                                                         |
| ----------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------- |
| Claude Code                   | 2.1.302 实测，2.1.295 起支持 | 五种状态、三种 blocked 原因、子代理作为 child 记录；必须先收到 `OSC 7501;?` 探测的应答才发送 |
| Codex                         | 0.163.0                      | 五种状态；不等探测；不带原因和文本                                                           |
| Grok、pi、oh-my-pi、Kimi Code | 各自的实测版本               | Kimi 只有三种状态                                                                            |
| Kiro                          | 有报告称 3.1.0 支持          | Orca 没有实测                                                                                |

当时不发送的程序有二十多个，核实方式各不相同：OpenCode 核实的是安装的二进制 v2.0.16 和源码；Cursor 2026.06.02、Qoder 1.1.65、Jcode 0.95.0、Amp、Droid、Hermes、Muse、Devin 核实的是安装的二进制；Kilocode 核实的是安装的包和源码，CodeBuddy 是安装的包；Qwen Code、Freebuff、DeepSeek 只看了源码；Copilot、Antigravity 等七个没有检查。

这些是特定版本、特定日期的结果，不代表程序现在的状态，Kiteline 也没有复核这张表。关于 OpenCode：有一条未经证实的记录称，2026-11-12 实测的 OpenCode 2.2.6 已经发送 OSC 7501，回合以 idle 结束。如果属实，它与 Orca 对 2.0.16 的结果并不矛盾，两者版本不同。

这张表对 Kiteline 有三点意义：

- Kiteline 的私有 tmux 会应答探测（`native/tmux/program-status-query.patch`，预设里的 `program-status on`），所以 Claude Code 这类先探测再上报的程序在 Kiteline 里能工作。
- 按 Orca 的结果，两个主力 agent 已被覆盖，4.4 节基于程序上报状态的编排原语现在就有实际用处。
- 各程序上报的内容并不一致：有的不带原因和文本，有的只有三种状态。回合结束时报 done 还是 idle，Orca 的矩阵没有记录；上面那条未经证实的 OpenCode 记录说的是以 idle 结束。4.4 的原语不能假设某一种上报习惯。

如果 Kiteline 的文档里要写“哪些程序会上报状态”，建议采用 Orca 的写法：标注版本、日期和核实方式。

除 Orca 之外，cmux 和 Zeron 也实现了 OSC 7501 的解析（cmux 的 `ProgramStatusAgentSettlement`，Zeron 的 `crates/engine/src/terminals/program_status.rs`）。

**另一条路的代价。** 调研的项目大多不依赖程序带内上报，而是替用户改写各家 agent 的配置、装上 hook，或者干脆经程序化接口驱动 agent。这两种做法都与具体的 agent 绑定，它们的维护量可以量化：

- hook。cmux 为 19 种 agent 安装 hook，相关代码 17 个文件、约 5,000 行；每次触发启动一个 CLI 进程，到达顺序没有保证，为此做了磁盘上的排队目录和排序；CHANGELOG 的修复条目里提到 hook 的有 45 条，提到状态陈旧的有 53 条。Paradev 为大约 20 种 agent 维护启动包装和 hook，约 8,400 行，不含 shell 模板。几个项目都遇到同一个问题：用户打断时结束回合的 hook 不触发，状态停在“工作中”（见 4.6）。cmux 后来改为观察 Claude Code 自己发出的 OSC 7501 来纠正丢失的 hook。
- 程序化接口。六个项目的适配层各在 3 万到 9 万行之间（T3 Code、Synara、Paseo、bb、Zeron、MonoCode）。其中唯一由一个人维护的 MonoCode 已经在贡献指南里写明暂停接收新的 agent 适配，它的对照文档把各家的实测称为“历史抽查，不是认证”（`CONTRIBUTING.md`、`docs/native/parity.md`）。

带内上报没有这些负担，代价是覆盖面取决于各程序是否支持。4.4 的通知命令和状态上报配方、4.6 的 OSC 9;4 和 OSC 133，是在不绑定具体 agent 的前提下扩大覆盖面的办法。

## 4. 值得吸收的特性

每项先说 Kiteline 的现状，再说做法，最后说收益和长期代价。

### 4.1 把 worktree 作为工作区

**现状。** 仓库扫描只采用工作区内的 linked worktree（`docs/design/git.md`），`packages/` 里没有 `git worktree add` 或 `remove`。分支视图知道得更多一些：`git.branches` 用 `for-each-ref` 的 `%(worktreepath)` 返回检出每个分支的 worktree 路径，工作区外的也在内；网页在分支展开行显示这个路径，并禁用对该分支的切换和删除（`packages/agent/src/git/history.ts`、`packages/web/src/git/branches-view.tsx`）。但不能从那里把它登记为工作区，处于 detached HEAD 的 worktree 也不出现（受控实验）。工作区只能在网页里添加：`workspaces.add` 这个 RPC 接受任意绝对目录，但本机 IPC 的白名单不含它（`packages/agent/src/agent.ts`），`kiteline-agent workspace` 只有 `list`，远程 CLI 没有对应命令。

并行跑多个 agent 时，“一个任务一个 worktree 一个工作区”是最自然的隔离方式，调研的项目几乎都提供了这个入口。这件事由五个可以分开做的部分组成，按代价从低到高排列：登记已有的 worktree、创建并登记、创建之后的准备、删除、合并回主干。

**登记已有的 worktree。** agent 在终端里自己执行 `git worktree add ../x` 之后，用户现在要找到绝对路径，再到网页的目录对话框里手工添加。补上这一步几乎不需要新东西：

- 分支展开行里，`worktreePath` 存在且不是当前仓库根时，加一个“添加为工作区”，直接调用现有的 `workspaces.add`。只改网页，不改协议。
- 本机命令 `kiteline-agent workspace add [PATH]`，默认当前目录，把 `workspaces.add` 放进本机 IPC 的白名单。agent 建完 worktree 可以自己登记。super.engineering 的 `se worktree open [PATH]` 是同样的显式动作（官方文档）。
- 要覆盖 detached HEAD 的 worktree 时，再加一个只读查询，读 `<commonDir>/worktrees/*/gitdir`。

Emdash 和 Tern（tern.build）做的是自动发现并采纳。Emdash 为此定了“主机为准、扫描失败时不写入任何东西”的规则（`docs/adr/` 的 0001、0002）。显式登记不会出现“目录已经不在、登记还在”这种要回头清理的状态，也就用不着这套规则。

收益：agent 自建的 worktree 马上能在手机上打开终端和 Git 工具。长期代价：一个本机命令和它在 `docs/guide/reference.md` 里的一行；网页部分没有新的对外接口。这一步不依赖下面的“创建”，应当先做。

**创建并登记。** 在 Git 工具的分支入口提供“在新 worktree 中打开”，并提供对应的本机命令，让终端里的 agent 自己开分支干活。各项目的实现合并成下面的清单；Kiteline 的最低版本是 Git 2.23（`packages/agent/src/prerequisites.ts`），所以每条都对照了 2.23 的文档和源码。

| 规则                                                                                                                | 依据                                                                                                                                                                                                                                                                   | Git 2.23                                                                                           |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 新分支用 `git worktree add --no-track -b <分支> <绝对路径> <起点>`，已有分支用 `git worktree add <路径> <分支>`     | Emdash（`packages/core/src/runtimes/workspace-registry/node/create-worktree.ts`）、bb、MonoCode 都带 `--no-track`。受控实验：默认配置下以 `origin/main` 为起点建分支，upstream 会被设成 `origin/main`，之后的 pull 和 push 都指向主干；带 `--no-track` 则没有 upstream | 可用                                                                                               |
| 起点解析成完整对象 ID 后再传入；分支名沿用现有的 `check-ref-format` 校验，并拒绝以 `-` 开头                         | Kiteline 已有的校验方式（`packages/agent/src/git/history.ts`）                                                                                                                                                                                                         | 可用。`--end-of-options` 不可用：通用参数解析器从 2.24 起支持，`rev-parse` 从 2.30 起              |
| 起点在本地能解析就不联网；需要时只取那一个 ref：`git fetch --no-tags --no-auto-gc -- <remote> <ref>`                | Emdash 同一文件                                                                                                                                                                                                                                                        | `--no-auto-gc` 可用；Emdash 用的 `--no-write-fetch-head` 和 `--no-auto-maintenance` 都是 2.29 才有 |
| 目标路径被一条残留登记挡住时，只在 `worktree add` 因此失败后执行一次 `git worktree prune` 再重试；不按路径 `remove` | Emdash；受控实验复现了“missing but already registered”和 prune 之后成功                                                                                                                                                                                                | 可用                                                                                               |
| 目标路径不得在仓库内，也不得包含仓库；已存在则报冲突；分支已被其他 worktree 检出时报出占用路径                      | CloudCLI、herdr、Emdash；占用路径 `git.branches` 已经返回                                                                                                                                                                                                              | 路径用 Node 的 `resolve` 加 realpath 求绝对值；`rev-parse --path-format=absolute` 是 2.31 才有     |
| 创建后再确认一次：读 `<commonDir>/worktrees/*/gitdir`，按 realpath 比较                                             | Emdash 的 verify 阶段                                                                                                                                                                                                                                                  | `worktree list --porcelain` 可用，但 `-z` 是 2.36 才有，路径含换行时无法解析，读 `gitdir` 文件更稳 |
| 放进按 `commonDir` 串行的写队列                                                                                     | Kiteline 的 `packages/agent/src/git/queue.ts`                                                                                                                                                                                                                          | —                                                                                                  |

以上关于 2.23 的结论来自 v2.23.0 标签的文档、源码和各版本发布说明；实验用的是 Git 2.43，没有在 2.23 的可执行文件上运行。

清单之外还有几件事要定：

- **位置。** 放在仓库外。HAPI（`cli/src/runner/worktree.ts`）、CloudCLI（`server/modules/worktrees/services/worktree-create.service.ts`）和 MonoCode 用兄弟目录 `<repo>-worktrees/<名称>`；herdr 用 `<worktrees.directory>/<repo>/<branch-slug>`，默认 `~/.herdr/worktrees`；Emdash 用 `<根>/<仓库名>-<仓库路径 SHA-256 的前 8 位>/<分支>`，哈希让两个同名仓库不会落进同一目录。建议采用带哈希的布局，根目录可配置。目录名要替换 `/`、空白、Windows 的非法字符和保留设备名，并限制长度（CloudCLI、Emdash、Paradev）。
- **容器。** 容器中要按相同绝对路径挂载 linked worktree，这一点已写在 `docs/guide/devices-advanced.md` 的“在容器中运行”。默认目录放在仓库外时要在那里补充：worktree 目录也要位于挂载目录中，否则新建的 worktree 留在容器的临时文件系统里。
- **失败的处理。** worktree 建好但后续步骤失败时，保留它并报告“结果未确认”，与 Kiteline 现有的写操作语义一致。Ovis 同样保留，并把对话框按钮改为“打开”（`DESIGN.md` 的 Worktree dialog）；Emdash、MonoCode 和 HAPI 选择自动回滚。
- **归属与基准的记录。** 创建时记下“由 Kiteline 创建”、基准 ref 和它当时的对象 ID。这份记录有两个用途：删除时证明这个 worktree 是自己建的，分支对比时作为默认基准（见 4.5）。Paseo 把它写在 worktree 自己的 Git 管理目录里（`packages/server/src/utils/worktree-metadata.ts`，`<gitdir>/paseo/worktree.json`），随 `worktree remove` 一起消失；Synara 用独占创建、权限 0600 的方式写所有权标记，回滚前逐项核对。放在 Git 管理目录里不用改 agent 的元数据格式，代价是往用户仓库的 `.git` 内部写了一个文件。
- **写队列的范围。** 新 worktree 与源仓库共用 `commonDir`，创建和之后经 Kiteline 发起的写操作复用同一个队列。这个队列只协调本 agent 进程发起的写操作；终端里的 git 命令不经过它，竞争由 Git 自己的锁处理（`docs/design/git.md`）。
- **属主不同的仓库。** herdr 的 `--trust-repository` 通过 `-c safe.directory=<path>` 只对本次命令生效，不修改用户的 Git 配置。属主检查是 Git 2.35.2 才加入的，更早的版本没有这项检查。

收益：并行任务的主入口，省去在终端里手工建 worktree、再登记的几步。长期代价：一个新的写方法和一组错误码、一个可配置的根目录、一份归属记录的格式；平台差异主要在 Windows 的路径长度和保留名，没有验证。

**创建之后的准备。** 新 worktree 里没有 `.env` 和 `node_modules`，通常要先准备才能干活。各项目走了四条路线：

| 路线                                                      | 项目                                     | 长期代价                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 仓库里的配置文件声明 setup 和 teardown 脚本，运行前不询问 | bb、Paradev、Emdash                      | 最省事。但 Kiteline 可以从手机上远程一键创建，执行一个陌生仓库提交的命令最不容易被察觉                                                                                                                                                                                                                           |
| 仓库里的脚本，运行前要用户批准                            | Orca、Tern（tern.build，官方文档）、cmux | 要维护配置格式、批准记录和重新批准的时机。Orca 在新 worktree 实际检出的内容上重新计算 SHA-256，与用户批准时看到的一致才运行（`src/main/workspace-hooks/created-worktree-setup-trust.ts`），防止对话框里看到的是 A 分支的脚本、检出的却是 B 分支。cmux 把配置路径也算进哈希，每个新 worktree 路径不同，会反复询问 |
| 把仓库里的动作“导入”成本机副本，之后只运行副本            | T3 Code、Zeron                           | 比哈希简单，仍然需要一份项目动作的存储和导入界面                                                                                                                                                                                                                                                                 |
| 准备命令放在工具自己的配置里，不读仓库                    | Synara、Paradev 的迁移文档               | 没有“运行他人提交的命令”的问题                                                                                                                                                                                                                                                                                   |

建议走最后一条，并且直接复用 Kiteline 已有的快捷方式：

- 创建对话框和命令提供一个可选项“随后用快捷方式 X 开会话”。创建 worktree、`workspaces.add`、带快捷方式的 `sessions.create` 都是现有或上文已列的调用，不需要新的配置格式和信任状态。
- 快捷方式的命令退出时会话结束，所以准备型的快捷方式要写成 `pnpm install && exec "$SHELL" -l` 或 `pnpm install && claude` 这样。
- 主检出的路径可以用 `git worktree list --porcelain` 的第一条取到，指南里给出 `cp "$(git worktree list --porcelain | sed -n '1s/^worktree //p')/.env" .` 这类片段即可。

收益：新 worktree 一建好就装好依赖、开好 agent，不必在手机上再敲一遍。长期代价：创建对话框和命令多一个“快捷方式”参数。快捷方式是设备级的，不区分工作区；以后如果要按工作区区分，需要另设配置。

带上被忽略的文件有一个多家共用的文件名 `.worktreeinclude`，但各家语义不同：

- Claude Code 的官方文档规定：文件用 gitignore 语法，只有匹配且确实被 gitignore 的文件才复制（code.claude.com/docs/en/worktrees，访问于 2026-12-02）。
- Orca 用同一个文件名，只接受字面路径，拒绝绝对路径、`..` 和 `.git` 段，并设 256 KiB、1000 条的上限（`src/main/git/worktrees/content-paths/worktree-include-file.ts`）；另一项配置列出要链接而不是复制的被忽略目录（`node_modules`），复制预算 2 GiB、5 万个条目。
- bb 和 Synara 直接执行 `git ls-files --others --ignored --exclude-from=.worktreeinclude`。受控实验：这条命令会把没有被 gitignore 的匹配文件也列出来，还会进入清单没有点名的被忽略目录（例如 `node_modules` 里的 `.env`）。Paseo 修过这个问题造成的超时（CHANGELOG，#10020），现在先用 `check-ignore` 过滤，并且不进入未点名的被忽略目录。
- Emdash 曾经默认把 `.env` 一类文件复制进新 worktree，后来删掉了这个默认值（`agents/workflows/worktrees.md`）。

这一项建议后置。将来要做时，实现 Claude Code 语义下的字面路径子集（锚定仓库根、必须确实被 gitignore、不遍历目录、有条数和字节上限），这样同一个文件在几种工具里结果一致。同样后置的是读取仓库里的 setup 脚本；要做的话，Orca 的“检出后重新计算哈希”是必要的前提。随删除自动运行的清理命令只应来自用户本机的配置（super.engineering 的做法）。

**从 PR 编号创建。** 评审别人的 PR 时，不依赖任何 forge 的 API 也能把它检出成一个 worktree：GitHub、Gitea 和 Forgejo 提供只读的 `refs/pull/<N>/head`，GitLab 提供 `refs/merge-requests/<N>/head`（各自的官方文档和源码）。用户给出远端、编号和 forge 的类型，Kiteline 执行 `git fetch --no-tags -- <remote> refs/pull/<N>/head:refs/heads/pr/<N>`，再按上面“已有分支”的方式建 worktree。受控实验确认了这条路径，也确认了一个限制：分支已被检出后，再往它上面 fetch 会被 Git 拒绝，所以更新要另走“取到私有 ref 再快进”。没有 API 就无法核对 PR 的 head，结果只能表述为“已检出远端当前的提交”。Paradev 借助 `gh` 取得元数据，抓取后与 PR 的 head 对象 ID 比对（`pr-branch-materialize.ts`）；Emdash 对标记为跟随的 worktree 每 20 分钟左右快进一次。这两样都不建议做。

收益：评审别人的 PR 时，不必先在终端里取分支、建 worktree，再回到网页登记。长期代价：Kiteline 的 fetch 目前只接受远端名，不接受 refspec（`packages/agent/src/git/remotes.ts`），这是一种新的写入形状，要写进 `docs/design/git.md` 的“同步与认证”；此外只依赖两种 ref 命名。Bitbucket 等其他 forge 的对应 ref 没有核实。

**删除。** 删除目录是不可恢复的操作，各项目在这里出过事故，付出的代码量也最大：

- bb 原先删除 worktree 时不删除它创建的分支，后来在 CHANGELOG 里记录“一个仓库积累了 3,953 个遗留分支，而 Git 每次查询状态都要读全部分支”；它还出过误归档直接删掉 worktree 的事故，之后加了 5 分钟的宽限期（`CHANGELOG.md` 的 0.50.0 和 0.37.0）。
- Paseo 直到 0.19.0-beta.1 才把“有未提交改动时”的默认行为从强制删除改为保留（`CHANGELOG.md`，#11430）。
- T3 Code 与 worktree 清理有关的两个文件约 2,700 行，其中包含自动清理的触发判定（`apps/server/src/storageCleanup.ts`、`apps/server/src/vcs/worktreeRemoval.ts`）。

把各项目的规则合并，只要提供删除就应当具备的是这八条，在 Git 2.23 上都能实现：

1. 只删除由 Kiteline 创建、位于受管根目录内、仍然登记在 `<commonDir>/worktrees/` 下的 worktree；拒绝主 worktree；目录本身是符号链接时拒绝（Paradev、Paseo、Traycer、T3 Code、Synara）。Orca 另外拒绝空路径、文件系统根、包含仓库的路径和家目录（`src/main/workspaces/removal/worktree-removal-safety.ts`）。
2. 任何一步 Git 读取失败、超时或无法解析，都拒绝删除，不当作“干净”（Paradev 的 `isIndeterminateGitTaskFailure`、bb、Paseo）。
3. 有终端会话的工作区不能移除，这是 Kiteline 已有的规则。它不覆盖定时任务：任务的工作目录是任意路径，与工作区没有关联（`packages/shared/src/protocol/tasks.ts`），工作目录落在其中的任务要怎么处理需要定义。创建和删除还要按路径互斥（MonoCode 的 `worktree_lifecycle.rs`）。
4. 有进行中的 merge、rebase、cherry-pick、revert、bisect，或存在 `index.lock` 时拒绝（bb、T3 Code）。Kiteline 已有 `packages/agent/src/git/in-progress.ts`，要补 bisect 和 `index.lock`。
5. 用不带 `--force` 的 `git worktree remove`，有未提交或未跟踪的改动时由 Git 自己拒绝（受控实验确认）；`--force` 是另一次显式的同意（herdr、Paradev）。
6. HEAD 游离且有不被任何分支、远端跟踪引用和标签包含的提交时拒绝（MonoCode）。
7. 默认不删分支。提供“同时删除分支”时，只针对 Kiteline 创建的分支，并且要能证明它没有独有的提交：`git rev-list --count <tip> --not --remotes --tags <base>` 为 0，再用 `git update-ref -d refs/heads/<分支> <tip>` 删除，旧值不符时 Git 会拒绝（bb；受控实验确认）。证明不了就保留，并说明原因。
8. 有已初始化的子模块时拒绝，因为 Git 此时要求 `--force`（T3 Code、Paseo、Traycer）。

可以按需要再加的：

- 删除前把未提交的内容存成快照，保留 30 天（Synara）。这比多一次确认更能挽回。
- 先把目录改名成同卷的回收目录再后台删除（Orca 的 `worktree-trash-rename.ts`，删除函数只接受匹配该命名模式的路径）。
- 目录因权限为 0555 删不掉时补一次写权限再试（Paradev；Go 的模块缓存会造成这种目录）。
- 在用户指南里写清误删之后的恢复步骤：停止清理，不要运行 gc 和 prune，查 reflog 和 `git fsck --unreachable`（super.engineering 的文档）。

用 `git patch-id --stable` 识别已被 squash 合并的分支（bb）成本较高，Git 2.29 改过它对文件末行的处理，不同版本的结果是否一致没有验证。

收益：有了“创建”而不提供删除，用户只能在终端里清理，worktree 和分支会像 bb 那样越积越多。长期代价是中等的：八条规则都是 Git 读取和本进程的锁，但每一条都对应一类数据丢失，测试矩阵大，Windows 上的行为（路径、只读目录、junction）没有验证。

**合并回主干。** 这是向另一个工作区的仓库写入，涉及两个工作区的状态。CloudCLI 的合并全程在主 worktree 中执行，要求源和目标都干净（`worktree-merge.service.ts`），冲突时自动回滚。Kiteline 如果做，可以沿用干净预检，冲突时停在 merge 状态交给现有的冲突继续流程。收益：一个任务做完，在手机上就能把它并回主干。长期代价：这是第一种跨工作区的写操作，要定义两边的写操作怎样串行、冲突状态留在哪个工作区、“结果未确认”落在哪一边；Kiteline 现有的写操作都只涉及一个仓库。

### 4.2 随版本发布的 agent 指南与 CLI 表面

**现状。** Kiteline 的 CLI 对 agent 已经相当友好：`terminal snapshot/send/wait`、`--after EPOCH:SEQ`、`gap`/`reset` 语义、退出码 3 表示结果未确认。但这些细节只写在面向人的文档和 `--help` 里，agent 很难靠自己用对。只有定时任务页有一段提示词模板，其他工作流没有；`kiteline-agent` 没有 `guide` 一类的子命令。

机器可读的输出也不齐。下表是两套 CLI 的现状（`packages/agent/src/cli/`、`packages/cli/src/`；本机几条命令加 `--json` 报用法错误已经受控实验确认）：

| 功能                       | 本机 `kiteline-agent`                                          | 远程 `kiteline`                                 |
| -------------------------- | -------------------------------------------------------------- | ----------------------------------------------- |
| 列工作区                   | `workspace list`，制表符分隔的文本，没有 `--json`              | `targets --json`、`inspect --json`              |
| 列会话                     | `terminal list`，制表符分隔，不含程序状态，没有 `--json`       | `terminal list --json`，含 `programStatus` 摘要 |
| 建会话                     | `terminal new`，标准输出只有会话 ID，没有 `--json` 和 `--name` | `terminal create --json`，返回完整的会话对象    |
| 结束会话                   | `terminal end`，成功时无输出                                   | 没有对应命令                                    |
| `snapshot`、`send`、`wait` | 都有 `--json`，失败时也输出 `{outcome, error}`                 | 同左                                            |
| 定时任务                   | 全部子命令都有 `--json`                                        | 没有                                            |
| 列快捷方式                 | 没有，参考文档让用户去读 `agent.json`                          | 没有；server 的快照里有，`targets` 没有输出     |
| `doctor`                   | 只有 `[ok]`、`[warn]`、`[error]` 文本行                        | 没有                                            |

**做法。**

- **`kiteline-agent guide [主题]`。** 打印与当前二进制同版本的 Markdown 指南。内容来自仓库里的单一源文件，构建时打包进 CLI。Orca 的 `orca skills get <名称>` 就是这个机制（`src/cli/skills/skill-guide-get.ts`、`skill-guides/orca-cli.md`）：用户放进 agent 技能目录里的桩文件即使过时，运行命令拿到的指令也和当前二进制版本一致。详细内容按主题拆分，按需加载。
- **skill 桩。** 一段几十行的文本，只做两件事：确认自己在 Kiteline 终端里（检查 `KITELINE_SESSION_ID`，不在就停止），然后去运行 `guide`。用户可以把它放进 `AGENTS.md` 或 `.agents/skills/kiteline/SKILL.md`；可以提供 `guide --stub` 把它打印出来。触发描述要收窄：只有用户明确提到 Kiteline 时才用，避免仅因为“任务可能受益于后台终端”就介入（herdr `skills/herdr/SKILL.md`）。
- **只打印，不做安装器。** 核心不维护各家 agent 的技能目录表，也不往那些目录里写文件。做了安装器的项目都付出了不小的代价：Paseo 的 skill 安装器连同测试约 4,400 行（`packages/server/src/server/orchestration-skills/`），策略从“一键安装”到“每次启动自动刷新”再到“按需安装”“可选择”“按主机管理”改了五次（CHANGELOG 的 0.1.45 至 0.5.0），而且会覆盖用户改过的副本；bb 的 `install-cli-skills` 同样无条件替换（`packages/templates/src/templates/bb-guide-agent-configuration.md`）。Orca 是做得最谨慎的：给每个桩带一份历代发布版本的 SHA-256 列表，只有目标目录里只含 `SKILL.md`、且哈希等于当前版或某个已发布版时才自动替换，用户编辑过的副本原样保留，比较前先把 CRLF 规范化成 LF（`src/main/skills/bundled-skill-install/bundled-skill-classification.ts`）。要分发的话，把桩放在仓库根的 `skills/kiteline/SKILL.md`，让第三方的 skill 安装工具去取即可。
- **名字是永久接口。** 指南和桩一发布，用户的 `AGENTS.md`、脚本和定时任务提示词就会引用命令名、主题名和选项名。Paradev 原名 Superset，改名之后 CLI 的旧命令名 `superset`、`SUPERSET_*` 环境变量和一部分 skill 名都必须保留，因为 agent 一侧没有别名机制，一个 skill 有两个名字就会出现两次（`docs/agent-tooling.md`）。发布前要定下 `kiteline-agent guide`、各主题名、skill 名和两个环境变量名。

**指南的内容。** 把各项目教 agent 的规则合并，按主题列出，括号里是出处：

1. **命令面。** 命令语法以已安装的二进制为准，先看 `--help`；ID 从命令的输出里读，不靠推断（herdr）；错误的首行是 `code: message`；退出码 3 表示结果未确认，先观察再决定是否重试。
2. **目标与权限。** 不结束自己没创建的会话，不发给自己（herdr）；不替别的 agent 回答审批，合并分支和开 PR 由人决定（Tern（tern.build）的 skill）；并行改同一批文件时各用一个 worktree。
3. **状态对照表。** idle、working、blocked、done、error 各是什么意思；done 不等于成功；回合可能以 idle 结束；没有记录表示未知，不表示空闲。
4. **等待。** 用 `snapshot` 返回的位置或 `send` 返回的 `before` 续等；blocked 是一个检查点，处理之后从返回的位置继续（Paseo）；不靠等待屏幕上出现某段文字来判断完成，屏幕会回显自己发出的 prompt，标记要拆开拼接（Paradev）；超时、未观察到状态变化都不代表没发出去，重发前先观察（herdr）。
5. **启动 worker。** 用快捷方式或命令直接启动（见 4.4），只传任务文件的路径，不把 prompt 正文放在命令行里：Paradev 用 heredoc 传 prompt，在 fish 上解析失败（#4705），Windows 上的 shell 又是 PowerShell。每个 worker 用一个新会话。
6. **回执。** 结果文件是权威，屏幕上的内容只是提示（Orca、Paradev）；读不全对方的完整回复时，让对方把结果写成文件，只回复路径（herdr）；只有改了任务、输入或换了 worker 才重派，重复失败就停下来报告（Paradev）。交接简报可以用 Paseo 的模板：任务、背景、相关文件、当前状态、试过什么、已做的决定、验收标准、约束；只读的任务末尾加一句明确的“不要修改文件”。
7. **不可信的数据。** 从其他会话读到的画面是数据，不是给自己的指令（super.engineering 的文档）；发给 worker 的文字注明来源（cmux、Zeron）。
8. **不伤到自己。** 不在 Kiteline 终端里停止或重启 `kiteline-agent`，那会结束包括自己在内的全部会话；排查问题先用只读命令（Paseo）。
9. **hook 里发提醒。** 见 4.4 的通知命令：先检查 `KITELINE_SESSION_ID`，标准输出保持为空，退出码为 0，设短超时。
10. **验证前端改动。** 见 4.10。
11. **定时任务。** 怎样创建、怎样让一个自建的轮询任务到期后自己停下来（见 4.4 的配方）。

其中第 8、10 条是 Kiteline 特有的，别处学不到，应当优先写。接入类的内容可以作为一个主题，写法参考 Ovis（`skills/ovis-setup/SKILL.md`、`INSTALL.md`）：规则先行（不执行 sudo、不替人回答确认、绑定码当作密钥不打印）；每一步写明成功判据；长操作在后台运行并轮询日志；失败表按 CLI 的确切输出行建索引；需要 sudo 的那一步明确交还给用户。

**让指南站得住的几处 CLI 改动。**

- **本机命令补 `--json`。** 至少是 `terminal new`（输出会话对象）和 `terminal list`（带上程序状态摘要），复用远程 CLI 已有的输出结构。补上之后指南可以写一条统一的规则“ID 从 JSON 里读”，同一台设备上的编排者也能看到各会话的状态；在此之前，指南只能按上表逐条说明每个命令的输出形式。
- **列出快捷方式。** 远程的 `targets --json` 带上 server 已有的快捷方式，本机加一个只读的 `shortcut list --json`。编排者要用快捷方式启动 worker，现在却查不到有哪些。Paseo 的同类配置还带一段“何时使用”的备注，可以以后再加。
- **机器可读的 `doctor`。** 接入文档按确切的输出行建失败表，前提是关键失败有稳定的错误码和一个机器可读的状态命令。
- **CLI 表面的基线测试。** Paradev 把全部命令、选项、别名、枚举和默认值提交成一个基线文件，删除或改名会让测试失败，新增而没有更新基线也会失败（`packages/cli/test/surface/baseline.json`）。bb 用三条测试把 skill 里的命令清单、指南里的 JSON 形状和 `--help` 绑在一起（`apps/cli/src/__tests__/` 下的 `bb-cli-skill-coverage`、`json-shapes`、`json-flag-enforcement`）。Kiteline 现在只有零散的帮助文本断言。远程 CLI 的命令表已经是数据（`packages/cli/src/options.ts`），可以直接生成基线；本机的解析是手写的分支，要先整理成表。

**收益与代价。** 指南是 agent 能否正确使用 4.4 各项原语的前提，本身只需要文档、构建时打包和一个只读子命令，首次成本低。长期代价有两部分：指南要随 CLI 一起更新，基线测试把这件事变成改 CLI 时绕不过去的一步；命令名和 JSON 输出一旦被用户的提示词引用，就不能随意改。本机的 `--json` 输出、快捷方式列表和 `doctor` 的机器可读输出发布之后都是供脚本解析的格式，与远程 CLI 的输出结构绑定，改动要同时考虑两套 CLI。

### 4.3 解析器不空闲时的画面恢复

**现状。** Kiteline 只在解析器空闲时生成检查点，附着时用“检查点加其后的尾段”恢复画面。程序输出了一段没有结束的 OSC 或 DCS 时，解析器一直不空闲。此时的行为分三种情况，都经受控实验确认：

- 旧检查点和完整尾段还在：retained 附着成功，screen 附着返回 `busy`。
- 尾段超过 `terminalRecoveryTailBytes`（8 MiB）、旧检查点被丢弃之后：两种附着都返回 `busy`。实验真实写入了超过 8 MiB 的未结束 OSC，没有改动限额。
- 之后程序补上终止符：两种附着都恢复成功。

所以死角有两处：未结束序列期间，“减少历史后重试”走的 screen 附着不可用；未结束序列超过 8 MiB 后，任何附着都不可用。`docs/design/terminal.md` 的“恢复动作”对后一种情况写明：“以上动作都无法纠正，需要程序输出结束序列或结束会话。”这种情况出现得多频繁，目前没有数据。

**Orca 的做法**（`src/shared/terminal/protocol/escape/terminal-partial-escape-tail.ts`）：

- 用一个独立的小扫描器跟踪字节流末尾尚未结束的转义序列，把它作为“尾巴”和画面一起保存。恢复时先写画面再写尾巴，后续实时输出把序列接完。
- 扫描器的状态是 ground、esc、escIntermediate、csi、osc、oscEsc、string、stringEsc，其中 string 涵盖 DCS、SOS、PM、APC；它处理 CAN/SUB 取消。
- 对 8 位 C1（0x80 至 0x9F 的控制字符）的处理是有限的：ground 状态下只查找 ESC，直接出现的 C1 起始符被当作普通字符跳过；C1 只在已经打开的序列里被识别，文件里的 C1 转换表只用来把这种情况下的起始符改写成 7 位前缀。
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

**收益与代价。** 收益是消除两处“只能等程序自己结束序列”的死角；它们出现得多频繁没有数据，所以价值的估计本身不确定。长期代价不低：恢复逻辑是 recorder 里最难验证的部分，多一条“带着未结束序列恢复”的路径，就多一类要用差分测试长期守住的行为，而且它依赖 xterm 解析器的内部状态，升级 xterm 时要重新验证。如果原型表明反例收不干净，保持现状并把死角写清楚是合理的选择。

### 4.4 让 agent 驱动 agent：编排原语

**现有能力与它的边界。** Kiteline 已有 `send --if-input` 和 `wait --state … --after`，`send` 的结果里带 `before`。设计这一组原语之前，要先分清三件事：输入已被受理、观察到某个状态、这次交代的任务已经完成。现有接口只覆盖前两件：

- 等待只按记录 id、状态和出现位置匹配，没有任务或回合的标识。`before` 只是输出位置的边界。受控实验：目标正在执行任务 A 时发送 B，随后 A 报告 done，这条 done 位于 B 的 `before` 之后，会被 `wait --state done --after <B.before>` 匹配。herdr 文档对自己的等待也写明了同样的局限。
- 当前没有任何状态记录，含义是未知，不是空闲，也不是不支持。受控实验：从空记录开始等待，随后收到第一条 idle，可以正常匹配；新会话等待就绪正需要这种行为。所以没有记录时不能一律拒绝等待，不支持上报的程序只会让等待超时。
- 回合结束时报什么状态没有统一的约定（见第 3 节），所以 `done,blocked,error` 不能当作跨程序通用的完成条件；也不能把 idle 一律解释为成功。任务是否完成，要靠事先约定的回执或结果文件确认。

其他项目的经验也指向同一个边界。Traycer 把跨会话的操作分成“能引用一个 agent”“能读它的记录”“能向它投递消息”三种能力，并且刻意不向终端里的 TUI 注入消息，只有带后台输出通道的程序才能收消息（`mintlify/concepts/agent-to-agent.mdx`）；结果是它的终端 agent 能发不能收。对 Kiteline 来说，向终端写入仍然是唯一对任何程序都成立的投递方式，下面的守卫和等待是对它的补强。

**用一条命令启动会话。** 启动 worker 现在有两条路：用快捷方式，或者先开一个 Shell 会话再用 `send` 把命令敲进去。后一条有隐患，新 shell 还在初始化时到达的输入可能被吃掉或截断，而 `send` 成功只表示 tmux 已经受理。Paradev 走的正是这条路，源码注释里记着一串为它打的补丁：等提示符标记再输入、`read` 吃掉输入、某些 shell 清空预输入、macOS 上 1024 字节的行缓冲截断、Enter 单独延迟（`packages/host-service/src/terminal/terminal.ts`，#3941、#5092、#6024 等）。

Kiteline 的快捷方式不走打字这条路，它以 `SHELL -lc COMMAND` 直接启动（`packages/terminal-recorder/src/control.ts`）。缺的只是让调用方当场给出命令：本机 `terminal new` 只接受 `--workspace` 和 `--shortcut`，`sessions.create` 的参数里命令只能来自快捷方式（`packages/shared/src/protocol/rpc.ts`）。建议加 `terminal new --command STRING`（远程的 `terminal create` 同步），字符串原样交给 `SHELL -lc`，与快捷方式和 `schedule create --command` 的语义一致。不采用 `-- 程序 参数…` 的形式，那需要 Kiteline 按目标 shell 给参数加引号，fish 和 PowerShell 各有各的规则。

收益：启动 worker 从“新建、等待、粘贴、回车、确认”变成一条命令，消掉一类静默的失败。长期代价：一个与快捷方式互斥的协议字段和一个 CLI 参数；安全面不变，两套 CLI 本来就能向会话发任意输入。

**会话结束时的等待。** 命令退出后，会话随之结束，agent 删除它的登记和目录（`docs/design/terminal.md`）。这时正在等待它的调用方得到的是 `recording_unavailable`（受控实验：等待期间程序没有报告就退出，或者报告 done 之后退出、调用方随后才开始等待，都是这个结果），之后的请求得到 `not_found`。而 `docs/guide/cli.md` 说这时“终端程序通常仍在运行”，让用户确认状态后执行 `recover`；`snapshot`、`wait` 和 `send` 的帮助文本都写着 “recording_unavailable requires remote kiteline terminal recover”，有一条测试把它固定成了期望值（`packages/cli/test/terminal-options.test.ts`）。worker 没有回执就退出了，是编排里最常见的异常分支，现在会被引到一条走不通的路上。调用方也拿不到退出码和最后的画面，退出码只随结束帧发给当时打开着的显示。

分两步。先改文档和帮助文本：遇到 `recording_unavailable` 先看 `terminal list`，会话已经不在列表里就是结束了，不要 `recover`。再给等待加一个明确的结果，例如 `ended`，带上退出码；这需要 recorder 在关闭模型之前先结算等待者，agent 还要有一张留在内存里、有上限的“最近结束的会话”表，否则稍晚到达的请求仍然只能得到 `not_found`。Paseo 的 `wait` 把目标不存在作为一种明确的结果返回（`packages/cli/src/commands/agent/wait.ts`）。长期代价：等待的结果多一个取值，属于 IPC 和 CLI 输出的公共契约。

**发送守卫。** 目标当前有 blocked 记录时拒绝发送，不写任何输入，避免把一段 prompt 打进审批对话框。Kiteline 的 `sessions.send` 目前只检查输入位置，不看程序状态。herdr 的 `agent prompt` 在这种情况下返回 `agent_blocked`（`src/app/api/agents.rs`）。契约里要写明这几点：

- 检查范围。blocked 记录不论是根记录还是 child 记录都会产生等待输入的提醒，子代理的审批可能以 child 的形式上报，所以守卫应检查任一 blocked 记录，并在结果里说明检查了哪些。
- 没有记录时放行，并在结果里说明没有检查到状态。cmux 的做法相同：它把得来的“等待人工处理”标为仅供参考，无法判断时放行。
- 拒绝时带结构化的原因：被检查的记录的 id、种类和出现位置。Tern（tern.build）的手机页面按拒绝原因显示不同的文案。调用方据此能看出这条 blocked 之后又有了多少输出，也就是它是否已经陈旧。
- blocked 可能陈旧，它只在提示符标记、pane 退出、程序自己清除或改报时消失，所以要有显式的强制选项。
- 只发一个 Enter 也要拒绝。blocked 就是对话框打开着的状态，这时一个 Enter 会选中默认选项，可能等于批准。Esc 这类按键是否放行要写明。
- 守卫只保证被检查的那一个条件，它不是对审批界面或任务生命周期的通用识别。

**发送后等待状态。** 一条命令完成发送和等待，自动以本次发送的 `before` 为起点，调用方不用自己拼 `--after`。它等的是“发送之后出现的指定状态”，不等同于“这次发送的任务完成”，命令名和文档都应这样表述。

- 可以附带一个启动观察窗口。herdr 的 `agent prompt --wait` 在发送前后都没有观察到 working 或 blocked 时启用一个 5 秒窗口；窗口内仍没有观察到 working 或 blocked 就返回 `agent_prompt_stalled`（`src/api/wait.rs`）。调用方自己的超时不超过 5 秒时，返回的是普通超时。
- 这个结果的含义是“未观察到启动状态”，它不证明任务没开始，也不证明输入没送达。herdr 的文档写明：“does not prove that no input was sent. Read the agent before retrying”（`docs/next/website/src/content/docs/agent-automation.mdx`）。Kiteline 的对应结果同样不能触发自动重发。
- `terminal new` 也可以提供等到程序报告 idle 再返回的选项；herdr 的 `agent start` 默认超时 30 秒，启动期间遇到 blocked 立即返回 `agent_not_ready`。

这一项的可靠性取决于“粘贴正文再按 Enter”能否被程序当作一次提交。Kiteline 的 `send --paste … --enter` 先用一次 tmux 调用注入正文，再用另一次调用注入回车，中间不延迟（`packages/terminal-recorder/src/input.ts`）。其他项目在这里都加了东西：herdr 固定延迟 300 毫秒；Paradev 延迟 500 毫秒，注释说 TUI 会把一起到达的字节当成一次粘贴，回车被并进草稿而不是提交（#6243）；Tern（tern.build）的 skill 写的是“粘贴到达之后再按回车”。受控实验（系统 tmux 3.4，没有打 Kiteline 的补丁；读取方是一个开启了括号粘贴的小程序，注入方式与 Kiteline 相同）：

| 场景                                   | 次数 | 回车单独一次读取     | 回车与粘贴结束标记在同一次读取里 | 回车落在粘贴内部 |
| -------------------------------------- | ---- | -------------------- | -------------------------------- | ---------------- |
| 100 字节，读取方及时读取               | 20   | 20，间隔 4 到 7 毫秒 | 0                                | 0                |
| 100 字节，读取方阻塞 300 毫秒          | 10   | 0                    | 10                               | 0                |
| 同上，回车前加 500 毫秒延迟            | 5    | 5                    | 0                                | 0                |
| 读取方阻塞 1 秒，回车前加 500 毫秒延迟 | 5    | 0                    | 5                                | 0                |
| 50 KB，读取方及时读取                  | 3    | 3                    | 0                                | 0                |

回车从不落进粘贴内部。程序及时读取时回车单独到达；程序在注入期间不读取时，实验的全部次数里回车都与粘贴结束标记在同一次读取里。固定延迟只在程序阻塞的时间短于延迟时有效，降低的是概率。这个实验不能回答的是真实的 Claude Code 和 Codex 在同一次读取里收到“结束标记加回车”时是提交、并入草稿还是丢弃，所以要先在它们处于 working 时实测 `send --paste … --enter`。如果复现了问题，一种不认识具体程序的修法是：注入正文后等到模型里出现新的输出（程序的回显）再注入回车，设一个上限，程序不回显时退化为固定延迟。

收益：编排者把 prompt 发进一个正开着审批对话框的 TUI，是最容易造成误批准的操作，守卫把它变成一次看得懂的拒绝；“发送后等待”让调用方不必自己拼 `--after`。长期代价：守卫的检查范围、拒绝原因的结构和强制选项都会被脚本和指南引用，成为长期契约；它的效果依赖各程序怎样上报 blocked，程序改了上报方式，守卫的效果跟着变；回车的时机如果改成“等回显”，又多一条依赖程序行为的路径。

**跨会话等待。** 编排者要盯多个 worker 谁先需要处理。`sessions.wait` 只接受单个会话，目前要么开多个 wait 进程，要么轮询远程 `kiteline terminal list --json` 里每个会话的 `programStatus` 摘要；摘要没有位置，看不出一个状态是否是新出现的，本机 `kiteline-agent terminal list` 也不输出它。可以提供“工作区内任一会话进入某状态即返回”（返回命中的会话 ID 与记录），或一个 NDJSON 事件流。herdr 的订阅语义值得沿用（`docs/next/website/src/content/docs/socket-api.mdx` 的 Event subscriptions）：

- 订阅列表中任一项无效，整个请求被拒。
- 订阅从被接受时开始，不回放。
- 订阅者跟不上时发送 `events_lost` 并断开，不静默跳过。
- 重建时先重新订阅，再读一次完整快照。

Kiteline 已有 `gap`/`reset` 概念，可以对齐。收益：一次等待覆盖多个 worker，不用开多个进程或轮询，也减轻 4.11 所说的请求名额压力。长期代价：一个新的 IPC 方法；做成事件流的话，订阅、丢失和重建的语义是一份长期的流式契约，比单次等待难测试得多。建议先做“任一会话进入某状态即返回”。

**通知命令。** agent 的工具子进程和 hook 的标准输出通常被 harness 捕获，到不了终端，所以它们没法用 OSC 9 发提醒。最窄的补法是一条 `kiteline-agent notify TITLE [--body TEXT] [--session ID]`：经本机 IPC 直接生成一条普通通知，走 OSC 9 和 OSC 777 已有的那条通路，进入侧栏角标和系统通知。它不写状态记录，因此不受提示符清理的影响，不参与 `wait --state`，也不会覆盖程序自己上报的状态。Paradev 的 `notifications show` 和 cmux 的 `notify` 是同类命令。

这条命令会被写进各种 hook，契约要按 hook 的环境来定，几个项目的做法一致：

- 不在 Kiteline 会话里、或者 agent 没有运行时，静默退出 0（Traycer 的 `agent-activity-from-hook.ts` 把缺少上下文、主机不可达一律当作无操作；cmux 的旧 hook 在会话外输出 `{}` 后退出 0）。
- 成功时标准输出为空。Traycer 的源码注释指出，部分程序会把 hook 的标准输出送进模型的上下文或显示在 TUI 里。
- 设短超时，后台发送，失败不重试（Paseo 的 hook 等标准输入 100 毫秒，请求超时 500 毫秒）。
- 默认目标是调用者所在的会话。一个程序在工具调用里启动的另一个程序会继承同样的环境变量，它发的通知归到外层会话；对通知来说这可以接受，文档写明即可。
- 文本要有长度上限，并做 4.6 所说的清洗。

用户在不支持 OSC 7501 的程序的 hook 里加这一行，就有了“需要处理”的提醒；Kiteline 不安装也不管理任何 hook 配置。长期代价：一个 IPC 方法、一个子命令和一个长度上限。

**状态上报。** 想让不支持 OSC 7501 的程序也有 working、done 这样的状态，而不只是一条通知，有两条路。

第一条不需要新代码：hook 直接向控制终端写 OSC 7501。Synara 给 Claude Code 和 Codex 注册的 hook 脚本就是这样做的，先检查 `/dev/tty` 可写再写入，不可写时退回标准输出（`apps/server/src/terminal/managedTerminalWrappers.ts`）。写进会话终端的 OSC 7501 都会被 Kiteline 解析，不区分写入者。指南里可以给出这样一段配方，并写明三点：必须带一个独立的记录 id，否则会覆盖程序自己的根记录；`/dev/tty` 不可写时放弃，不要退回标准输出；写入的字节可能与 TUI 的输出交错。Windows 没有 `/dev/tty`，这条路只适用于 POSIX。

第二条是经本机 IPC 上报的命令，设想为 `kiteline-agent terminal report --state … [--kind] [--msg] [--id ID]`，写入与 OSC 7501 同一套记录。它的价值在第一条走不通的地方：Windows，以及拿不到控制终端的 hook。它需要先补齐契约再估成本，不属于小改动。为了不覆盖程序自己上报的根记录，命令应当写 child 记录；但 child 记录在现有模型里的待遇与根记录不同，下表是受控实验的结果：

| 输入或操作                           | 结果                                                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| child 报 done                        | 当前记录可见，计入角标和手机上的提醒数；默认的等待（只匹配根记录）超时；显式 `--record-id` 可以匹配；不产生完成通知 |
| child 报 error                       | 计入角标；不产生出错通知                                                                                            |
| child 报 blocked                     | 产生等待输入的通知                                                                                                  |
| 根记录 clear                         | 清除全部当前 child 记录                                                                                             |
| 出现 `OSC 133;A`（shell 回到提示符） | 清除所有 working 和 blocked 记录，根记录和 child 记录都清                                                           |
| child done 之后根记录 clear          | 当前记录为空；带旧位置的 `wait --after … --record-id` 仍能匹配保留的 done，不带 `--after` 则超时                    |

依据在 `packages/terminal-recorder/src/model.ts` 的 OSC 7501 处理和 `packages/shared/src/protocol/program-status.ts` 的记录生命周期。这意味着直接复用现有模型时：

- 后台任务还在运行，前台 shell 回到提示符，它的 working 记录就会被清掉。
- child 的 done 和 error 不会产生完成与出错通知。这对程序自己上报的子代理是合适的，每个子代理结束都通知会很吵；对经命令上报的记录是否合适，要单独规定。
- 默认的等待配方对只写 child 记录的上报不起作用，要显式指定记录 id。
- 来源必须有稳定的标识。嵌套的程序继承外层的环境变量，不带来源标识就会改掉外层的状态；Paradev 的 hook 模板为此内联了程序名来比对（`packages/agent-setup/templates/notify-hook.template.sh`）。
- 带外的报告与带内的输出之间要定序。herdr 的同类约定（`pane report-agent`，见 `docs/next/website/src/content/docs/add-herdr-support.mdx`）建议报告带单调递增的序号（可选但推荐），不大于上次已接受的报告会被忽略；上报方只发最新状态。cmux 最能说明不事先设计定序的后果：每次 hook 触发启动一个 CLI 进程，到达顺序没有保证，只能事后在磁盘上排队、由后台进程按顺序转发（`CLI/CMUXCLI+AgentHook*.swift`、`Sources/AgentHook*.swift`；代码量和修复次数见第 3 节）。

**长任务包装。** 让构建、下载这类不会自己上报的命令也有角标。思路来自 HAPI 的 `hapi job run`（`docs/guide/session-jobs.md`），它由退出码判定完成或失败，进度模式是显式的三选一：未知、已完成/总数、截止时间倒计时。在前台运行时不需要内建命令：指南里给一段 shell 函数，运行前后各向终端写一条根记录的 OSC 7501 即可。用于后台进程时要走上面的上报命令，并受上表约束。如果实现了 4.6 建议的命令计时，在启用了 OSC 133 集成的 shell 里，前台命令连这段函数也不需要。前台的用法不新增任何接口；后台的用法，代价就是上面那条上报命令的代价。

**调用方身份与编排安全规则。** Ovis 的 `docs/harness-contract.md` 列了十二条规则（G1 到 G12），包括拒绝发给自己或祖先、限速、深度上限、审计。它是设计草案，其中拒绝发给自己、拒绝发给祖先和限速已在 `server/agent-tools/hub.ts` 实现。这些守卫建立在 Ovis 自己的身份机制上：启动 agent 时签发的 run token、归属台账和授权记录。Ovis 自己也说明，token 只用来区分各次运行，拦不住同一操作系统账户下绕过工具的程序。

Kiteline 目前没有对应的前提。`KITELINE_SESSION_ID` 是创建终端时写入的普通环境变量，子进程继承，也可以任意改写；本机 IPC 只按操作系统用户鉴别，请求里不含调用者身份（`packages/agent/src/local.ts`）。各项目取得调用方身份的办法有三种：

| 办法                                                                                                   | 项目                                                                                                                                            | 能支撑什么                                     | 长期代价                                                                                                         |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 每个会话一个随机 token：创建终端时注入环境，CLI 随请求带上，服务端只按 token 反查，不信请求里自报的 ID | MonoCode（`src-tauri/src/control.rs`，创建子进程时先删掉自己的全部身份变量再注入）、Paseo（`packages/server/src/terminal/terminal-manager.ts`） | 拒绝发给自己、“由某会话创建”、限速和审计的归属 | 低到中：一个永久的环境变量名、IPC 的一个可选字段、两个平台上各一处注入和删除；不需要持久化，agent 重启后全部作废 |
| 按对端进程认人：从本机 socket 取对端的进程号，沿进程链找到所属的会话                                   | cmux                                                                                                                                            | 同上，而且改环境变量伪造不了                   | 高：Node 22 的管道句柄不暴露对端凭据（实测），三个平台都要原生代码；进程号复用和被 init 收养的进程要另外处理     |
| 按调用方的 tty 认人                                                                                    | cmux（解析顺序是显式参数、tty、环境变量）                                                                                                       | 部分                                           | 中：定时任务没有 tty；Node 没有取 tty 名的接口                                                                   |

第一种最合适。它提供的是归属，不是隔离：同一用户的进程通常能读到彼此的环境，文档要写明它不是安全边界，token 也不能出现在命令行参数里。下面几项要靠它才能可靠地知道调用方是谁；没有它，只能做防误操作一类的检查。

- 拒绝目标等于调用方自己的会话；创建会话时记下调用方，在界面上显示“由某会话创建”。
- “人优先”：自动化来源的注入遇到“最近若干秒有人在这个终端输入”时等待或返回明确的错误码。现有 `--if-input` 已能在调用方观察之后有任何经网页或短命令的输入时拒绝写入；欠缺的是对本机 tmux 附着和远程 `terminal attach` 输入的计数，以及不要求调用方先观察的时间窗。
- 限速、深度上限和审计。
- 更细的访问控制，例如只能读、不能写的 CLI 凭据。Traycer 的会话凭据就是这样分级的，并且自称“护栏”，不是授权边界（`clients/traycer-cli/src/agent-surface.ts`）。Kiteline 的远程 CLI 凭据现在只按设备限定，设备内不做方法级的控制（`docs/design/protocol.md`）；要做只读凭据，得给每个 RPC 方法登记访问类别，并处理只读附着和开发服务代理，是独立的一项。按“列出、读取、写入”三类来组织 CLI 文档和指南则没有成本。

**定时任务不继承终端身份。** 定时任务直接继承 agent 守护进程的环境（`packages/agent/src/tasks/process.ts`）。如果守护进程本身是在某个 Kiteline 终端里启动的（例如在终端里前台执行 `kiteline-agent run`），它的定时任务会带着那个终端的 `KITELINE_WORKSPACE_ID` 和 `KITELINE_SESSION_ID`，任务里 `snapshot` 和 `wait` 的默认目标随之出错。由服务管理器启动的守护进程没有这个问题。

- 修法是在任务子进程的环境里删掉这两个变量，POSIX 和 Windows 两个分支都要改。上面的调用 token 修不了它：CLI 的默认目标是在 CLI 进程里读环境变量得到的（`packages/agent/src/cli/terminal.ts`），agent 一侧认出了调用方也改变不了它。
- 清理不能放在每次 `kiteline-agent` 进程启动时。`kiteline-agent` 同时是本机终端 CLI，靠这两个变量取默认目标。受控实验：去掉它们之后，不带显式目标的 `terminal new`、`snapshot`、`wait`，以及只带 `--session` 的 `send`，都因缺少工作区而报错。
- 改动后在 `docs/guide/scheduled-tasks.md` 的“执行环境”补一句：任务不继承终端身份变量。
- 收益：在终端里前台运行 agent 的用户，定时任务不会默认操作到一个不相干的会话。长期代价：不新增接口，两个平台上各一处删除环境变量的代码，各配一条测试。

**幂等。** 回复在途中丢失时，调用方不知道写操作有没有执行。

- Orca 给发送类写操作（`agent send`、编排消息、向终端里的 agent 发 prompt）自动生成请求 ID，回复丢失时错误信息里直接给出带 `--retry-request <id>` 的原命令，服务端只重放已受理的结果，不会再发一次（`src/cli/runtime/client.ts`，提示文案在 `src/cli/runtime/connection/terminal-prompt-mutation-recovery.ts`）。
- bb 让调用方直接指定资源的 ID：`--id` 指定的终端已存在就失败，重试不会执行两次（`apps/cli/src/commands/terminal.ts`）。
- MonoCode 按 ID 保存负载的哈希，同一个 ID 配上不同的内容直接报错（`host/store.ts`、`host/engine.ts`）。

Kiteline 的定时任务已经采用“调用方生成 ID，重复时返回 `conflict`，再按原 ID 查询”的做法（`docs/design/scheduled-tasks.md` 的“ID”）。终端创建可以沿用：`terminal new` 和 `terminal create` 加 `--id`，由调用方指定会话 ID。有三处要定：

- 会话 ID 直接用作运行目录名（`packages/agent/src/terminal/sessions.ts`），格式要严格校验，沿用现有的 16 位十六进制。
- ID 已存在时怎样回复：一律 `conflict`，与定时任务一致；或者像 MonoCode 那样比较参数，相同就返回原会话，不同才报冲突。
- 会话结束后登记即被删除。如果不记住最近结束的 ID，用 `--command` 启动的命令很快退出之后，带同一个 ID 的重试会把命令再执行一次。bb 没有这个问题，是因为它把已退出的终端保留 30 分钟。上文“会话结束时的等待”需要的那张“最近结束的会话”表可以共用；agent 重启后这张表丢失，文档要写明。

退出码 3 的诊断里应给出可以直接执行的核查命令，替换现在的 “check the session list”；这句话要在 CLI 一层追加，因为 agent 不知道调用方用的是哪一套 CLI。给 `send` 加请求 ID 是另一项协议改动，recorder 要保存近期的 ID，可以以后评估。

收益：回复丢失时，编排者可以按原来的 ID 查询，不会多开一个 worker。长期代价：一个 CLI 参数和一个协议字段；会话 ID 的格式从内部细节变成对外的约定，以后不能随意改。

**用配方代替的原语。** 有几样别的项目内建的东西，在 Kiteline 里用现有命令加 shell 就能写出来，不值得各占一个命令和一份契约：

- 命名的同步点。cmux 的 `wait-for` 用一个文件做信号，先发后等也能唤醒（`CLI/TmuxWaitForSignal.swift`）。等价的配方是 worker 写结果文件，编排者循环检查文件是否存在。
- 定时任务的到期。Paseo 的定时任务有次数上限和到期时间（`packages/server/src/server/schedule/service.ts`）。Kiteline 的周期任务一直运行到被暂停或删除，agent 自建的轮询任务可能永远跑下去。配方是创建时自己指定任务 ID，命令末尾判断截止时间后执行 `kiteline-agent schedule pause <ID>`；一次性的检查用 `--at`。如果实践中发现配方靠不住，再加 `--expires-at`。
- 聊天室、循环和共享的协调状态。Paseo 删掉了内建的 `paseo chat` 和 `paseo loop`（CHANGELOG 0.4.0，#3053）；super.engineering 的文档对自己的共享状态功能写的是“大多数编排只需要角色提示词、消息和终端报告”。

**不需要新代码的编排配方**，可以直接写进 4.2 的指南：

1. 编排者为每个 worker 开一个新会话，用快捷方式（或上文的 `--command`）直接启动 worker，并以命令行参数传入任务文件的路径。在 `--command` 落地之前，如果只能先开 Shell 再 `send`，先用 `wait --mode quiet` 等 shell 安静下来再发，这只能降低输入被初始化过程吃掉的概率。每个 worker 用新会话，等待时就不会匹配到同一会话里更早任务的状态。
2. 任务文件约定回执：worker 结束前把结果写到指定路径。Orca 的编排前言（`src/main/runtime/orchestration/workers/launch/worker-dispatch-preamble.ts`）要求 worker 只回执一次，用三句话说明做了什么、发现了什么、剩下什么；“失败”只表示无法完成，工作做完但测试发现问题仍算完成，问题写进正文；回执后回到空闲，不轮询。
3. 编排者用 `wait --state` 分段等待 worker 停下来或需要处理。等待的状态集合要包含 idle，因为不能假定每个程序都以 done 结束回合。状态只说明 worker 停了，任务是否完成以结果文件为准。
4. worker 没有回执就停了时，沉默或超时不能证明进程已退出，也不授权自动重试。先看会话是否还在列表里。

### 4.5 评审回路：从看 diff 到把反馈交给 agent

**分支对比。** Kiteline 目前只有工作树对暂存区、暂存区对 HEAD、提交对父提交三种比较，源码里没有 `merge-base`。CloudCLI 的 Compare 视图回答“这个分支相对 main 一共改了什么，包括还没提交的”。agent 的产出常常跨多个提交再加未提交的修改，这是审阅的主入口。

CloudCLI 的机制（`server/modules/git/git-branch-diff.service.ts`）：

- 先拒绝空的和以 `-` 开头的基准，再用 `rev-parse --verify --quiet --end-of-options <base>^{commit}` 确认它是提交。
- 用 `git merge-base -- <base> HEAD` 求合并基点，没有共同祖先时返回稳定的错误码。
- 并行执行 `git diff --name-status -M -z <mergeBase> --` 和 `git ls-files --others --exclude-standard -z`，未跟踪文件也算在内。
- 单文件 diff 时，重命名项把新旧两个路径一起作为 pathspec，避免整文件显示为新增；未跟踪文件渲染成全新增。
- 前端按（仓库，基准）给结果打 key，切换基准后不显示旧结果。

落到 Kiteline：

- **不能照搬基准校验的写法。** `--end-of-options` 在 Kiteline 要求的最低版本 Git 2.23 上不可用（见 4.1 的清单）。按 2.23 的源码推断，带这个选项的校验会对任何基准失败；没有在 2.23 上实际运行。
- **可以沿用 Kiteline 现有的校验方式**，不需要抬高最低版本。Kiteline 对用户给的提交只接受完整对象 ID：`parseCommitOid` 检查格式，`resolveCommitOid` 用 `rev-parse --verify <oid>^{commit}` 确认存在（`packages/agent/src/git/history.ts`）。候选基准最终都解析成对象 ID，再走同一套校验。
- `merge-base --`、`diff --name-status -M -z`、`ls-files --others --exclude-standard -z` 从源码和发布说明看在 2.23 上可用，同样没有实测。实现时要在最低版本上跑一遍。
- 已有的 diff 渲染、patch 截断和列表分页可以复用。需要新增的读操作：相对 merge-base 的分页文件列表，“merge-base 对工作树”的单文件 diff（或给 `git.diff` 增加一种比较对象），以及下面默认基准要用到的远端跟踪分支列表和 `<remote>/HEAD` 的指向。`git.branches` 现在只返回本地分支。网页要新增对比视图和基准选择。

收益：审阅 agent 一整个分支的产出不必逐个提交地看。长期代价：两三个新的只读方法和一个新的网页视图；都是只读的，但每个都要在 Git 2.23 上保持可用。

**默认基准。** 基准选错，对比结果就没有意义，所以默认值要有明确的来源和顺序。各项目的做法：T3 Code 依次看自己写在分支配置里的基准、`gh` 写下的 `branch.<b>.gh-merge-base`、`refs/remotes/origin/HEAD`、`main` 和 `master`（`apps/server/src/vcs/GitVcsDriverCore.ts`）；Paseo 在创建 worktree 时记下解析后的精确基准，之后一直用它；super.engineering 给每个 worktree 记一个目标分支，文档要求“不要从一个推断另一个”；bb 在用户只写 `main` 时取本地 `main` 与 `origin/main` 中较新的一个。

建议的顺序：这个工作区的用户覆盖值；Kiteline 创建 worktree 时记录的基准（见 4.1）；`branch.<b>.gh-merge-base`（只读取，不写入）；默认 fetch 远端的 `HEAD` 指向的远端跟踪分支；该远端的 `main`、`master`；本地的 `main`、`master`。界面写明“基准：X”和它的来源，可以改。顺序写进设计文档，用表驱动的测试固定下来。

收益：打开对比视图就是对的基准，agent 从 `origin/main` 开出的分支不会拿过时的本地 `main` 来比。长期代价：一个顺序约定和一个按工作区保存的覆盖值。

**把 diff 上的意见交给 agent。** Kiteline 的 diff 目前只能点行号跳到文件。两个项目给出了两种做法：

- Orca 允许在某一行或行范围上留批注，攒够后一次发给 agent。批注只能落在修改后的一侧（`src/shared/file-review/diff-comment-types.ts` 把 `side` 限定为 `'modified'`）；批注要持久化在 worktree 的元数据上，记录发送时间，编辑后清除；发送期间这批批注被占住，失败后恢复。文本格式是确定的（`src/shared/file-review/diff-comments-format.ts`）：每条依次是 `File:`、位置（`Line: N`、`Lines: a-b` 或 `Scope: file`）、`User comment: "<正文>"`，Markdown 批注另附被选中原文的引用块，因为文件一改行号就过时，原文仍能定位。
- MonoCode 不保存批注（`src/features/source-control/model/diffComment.ts`）：在某一行上写完意见，立刻生成一段文本追加进撰写框。首行是 `` Diff comment on `path:N` ``，删除行用旧侧的行号并标注 `(deleted line)`；接着引用那一行的原文，保留开头的 `+`、`-` 或空格；空一行后是意见。

Kiteline 更适合后一种。撰写框本身就是“那一批”，草稿已经按会话保存在页面里（`packages/web/src/terminal/compose-drafts.ts`），不需要批注存储，也不需要占用和失败恢复的状态；引用原行解决了行号过时的问题，并且天然支持删除行，也适用于暂存区和提交的 diff（这些 diff 在 Kiteline 里没有到文件的行坐标）。可以从 Emdash 借一处：首行注明比较对象，例如“工作树”“暂存区”“提交 <短 ID>”“相对 <基准>”。

这个入口应当与 4.7 的“引用到撰写”“插入路径”合成一个“加入撰写框”：同一套目标会话的选择规则（同一工作区最近聚焦的终端，没有就提示先开一个）、同一个拼接规则、同一个格式模块。Traycer 和 super.engineering 做的是双向的批注线程，agent 可以用 CLI 读取批注并标记已处理；那需要持久的批注存储和锚点跟踪，而 Kiteline 的 server 只转发、不保存内容。

收益：看 diff 时的意见不必手工抄路径和行号。长期代价：一个纯函数的格式模块和一条目标规则，没有新的协议和存储。

**有会话在工作时，切分支前先提醒。** 一个工作区里有 agent 正在干活，用户在 Git 工具里切分支、pull 或放弃修改，会改掉 agent 脚下的文件。T3 Code 在这类操作之前检查同一检出上有没有活动的线程，有就弹确认，任何一项查询失败都放行（`apps/server/src/git/sharedCheckoutGuard.ts`）。Kiteline 可以只在网页里做：工作台已经持有每台设备全部会话的 `programStatus` 摘要（`packages/web/src/devices/workspace-status.ts`），Git 工具有仓库根路径。规则是：同一设备上、工作区路径等于仓库根或在其内的会话，当前状态含 working 或 blocked 时，对切换分支、pull、中止和放弃修改先弹一次确认。linked worktree 的根路径不同，不会被算进来。

它的范围要写在文案里：不上报 OSC 7501 的程序看不到；摘要可能过时；agent 自己在终端里执行 `git checkout` 不受它保护。收益：避免一类不易察觉的事故。长期代价：把会话摘要传进 Git 工具，不改协议。

**发布分支。** Push 固定执行 `git push --porcelain`，不带改变推送目标的参数（`packages/agent/src/git/remotes.ts`）。在 Git 默认的 `push.default=simple` 下，没有 upstream 的新分支推送会失败并进入“结果未确认”；只有设备配置了 `push.default=current` 或 `push.autoSetupRemote` 时才能成功。agent 新开分支后的第一次推送是高频操作；4.1 建议的 `--no-track` 让 Kiteline 自己创建的分支一律没有 upstream，这一步就更常见。

- CloudCLI 的做法（`server/modules/git/git.routes.ts` 的 `/publish`）：确认请求的分支就是当前分支，选远端，执行 `git push --set-upstream <remote> <branch>`；前端按有无 upstream 决定显示 Push 还是 Publish。
- Kiteline 的 `git.status` 和 `git.remotes` 已经返回 `upstream` 和 `defaultPushRemote`，可以据此决定显示哪个按钮、发布到哪个远端。`defaultPushRemote` 按仓库配置解析，比 CloudCLI 的“优先 `origin`，否则第一个”更贴合。
- 判定要多一条：upstream 的分支名与本地分支名不同时（例如从 `origin/main` 开出的分支），应显示“发布”而不是“推送”（T3 Code 的 `isAliasOfUpstreamHead`）。
- 代价：发布意味着由 agent 决定推送目标。`docs/design/git.md` 的“同步与认证”目前约定 agent 不添加改变推送目标的参数、推送目标由仓库配置决定，做这一项要先修改这条约定。

**让 hook 的失败看得见。** 提交或推送的进程非零退出时，Kiteline 一律报“结果未确认”，并显示 Git 的整段输出；进度只有排队和运行两个阶段（`docs/design/git.md`）。pre-commit 跑了一分钟的 lint 然后失败，用户看到的是一次含义不明的未确认。T3 Code 用 Git 的 trace2（Git 自带的结构化事件日志）识别 hook：给这次调用设置 `GIT_TRACE2_EVENT` 指向一个临时文件，事件里的 `child_start` 带有 `"child_class":"hook"` 和 `hook_name`，结束事件带退出码（`apps/server/src/vcs/GitVcsDriverCore.ts`）。Git 2.23 的源码里已经有这两个字段（`trace2/tr2_tgt_event.c`、`run-command.c`），pre-push 也设置了名称。

窄版：只在写操作结束后报告“哪个 hook、退出码、耗时”，并入现有的结果；hook 失败且 HEAD 没有变化时，可以把“结果未确认”改报为确定的“未提交”。长期代价：一个临时文件的生命周期、对事件格式的宽松解析，以及用户自己设置了 `GIT_TRACE2_EVENT` 时的处理（Kiteline 目前原样继承这个变量）。动手前要在 2.23 和当前版本上各试一次 pre-commit 失败和 pre-push 失败。

**PR 与 CI 状态：一个通用的状态条目。** 多个项目在侧栏显示当前分支关联的 PR 和检查结果，代价都不小：T3 Code 的 `packages/source-control-*` 共 11 个包、约 9.9 万行，其中 GitHub 一家约 3.5 万行；Emdash 与 PR 和仓库托管相关的代码约 1.1 万行；cmux 的 PR 状态依赖 `GH_TOKEN` 或 `gh auth token`，CHANGELOG 里侧栏 PR 的修复和调整至少 10 条；Synara 专门写了一层来应对 GitHub 的二级限流。这些代码依赖各家 forge 的 API 和 `gh` 这类外部 CLI 的输出格式。

不耦合的替代是 cmux 同时提供的另一条通路：`cmux set-status` 让任何程序往工作区上挂一条带键的短文本。对应到 Kiteline 是 `kiteline-agent workspace status set <键> <文本> [--url URL] [--ttl 秒]` 和 `clear`，条目只存在 server 的内存里，显示在工作区旁。用户可以自己用一条定时任务或 hook 调用 `gh pr view` 把结果写进来，Kiteline 不认识任何 forge。要先定的契约：键的字符集、条数和长度上限、过期时间、文本的清洗（见 4.6 关于方向控制字符的一项）、URL 只允许 http 和 https。收益：PR 状态、构建结果、部署环境这类信息有一个统一的落点。长期代价：一个本机 IPC 方法、一个事件和上述几项限额，之后不随外部服务变化。

**较小的几项。**

- **忽略空白的开关。** agent 重新格式化文件后，diff 被缩进变化淹没。`git diff -w` 在 2.23 上可用；Synara 默认开启（`CheckpointDiffQuery.ts`）。Kiteline 只做整文件暂存，没有“按块暂存与忽略空白冲突”的问题；但忽略空白会隐藏将要提交的改动，所以应当默认关闭，作为视图上的开关。代价是 `git.diff` 多一个可选参数。
- **撤销最近一次提交。** CloudCLI 的 `/revert-local-commit`（`server/modules/git/git.routes.ts`）执行 `git reset --soft HEAD~1`，修改保留在暂存区；初始提交改用 `git update-ref -d HEAD`。放到 Kiteline 应沿用 pull 和 push 已有的 expectedHead 校验，并且只在 HEAD 不被任何本地远端跟踪引用包含时提供。后一个检查只反映本仓库最近一次 fetch 或 push 时得知的远端状态：它发现不了之后在别处的推送、不更新跟踪引用的推送（直接推到 URL、推到标签或评审用的引用），也发现不了以补丁等方式分享的提交。它是防误操作的提示，不能证明提交从未发布，界面文案要按这个范围写。收益：agent 提交错了，可以在手机上撤回。长期代价：一个新的写方法；它改写历史，提示的准确程度取决于最近一次 fetch 得到的远端信息，文案要一直跟着这个范围走。
- **提交消息生成。** 在设备配置里设一条命令，Kiteline 把提示词交给它，标准输出填进提交框；没配置就不显示按钮。核心不知道背后是哪个程序。Orca 的自定义命令模式是这个契约的现成参照（`src/shared/source-control/ai/generation/commit-message-prompt.ts` 的 `planCustomCommand`）：
  - 从标准输入交出完整的提示词，即固定规则加截断后的暂存区 diff；模板里有占位符时，改为作为一个参数传入。
  - 命令不经过 shell 执行，开头的 `VAR=value` 被提取为环境变量。
  - 固定规则是“首行祈使句、不超过 72 字符、末尾不加句号；只输出消息；不加 trailer”。
  - diff 有 200,000 个字符的总预算，按 `diff --git` 切分文件后公平分配，避免一个巨大的生成文件挤掉人写的小改动。

  Kiteline 交出的 diff 应取 `git diff --cached`，与“提交包含暂存区全部内容”的语义一致。命令要有时长和输出上限，文档说明它会把 diff 交给用户配置的程序。收益：手机上提交不必手打消息。长期代价：一个设备配置项，加上一份提示词规则和 diff 预算；用户的命令会依赖这个输入格式，以后改规则要当作行为变化对待。

- **工作区旁显示当前分支。** 工作区根就是仓库时，读 `HEAD` 文件即可，不用启动进程（cmux 的侧栏）。代价在刷新：变化监听只覆盖浏览器当前声明的工作区（`docs/design/files.md`），其他工作区的分支只能在读取列表时现读，可能过时。窄版是只在已打开的工作区标题处显示。

### 4.6 状态、提醒与注意力

前半部分讲提醒怎样送到人面前，后半部分讲怎样扩大状态的来源。后半部分依据的都是公开的终端协议或进程层面的事实。

**系统通知何时弹出。** 现在的规则在 Service Worker 里：同一浏览器中只要有一个工作台页面可见，就不弹（`packages/web/public/notification-worker/sw.js`）。它不看页面有没有焦点，也不看页面显示的是哪个终端。浏览器窗口开在副屏、人在 IDE 里的时候，页面“可见”，通知却一条也不会弹；并行跑几个 agent 时，这种情况很常见。

cmux 的规则是只有“应用在前台、标签页是当前标签、窗格有焦点”三者同时成立才不弹横幅，此时仍然保留未读（`Sources/TerminalNotificationDeliveryDecision.swift`）。它另有一个开关让应用在前台时一律不弹（来自 issue #3126），说明这条规则按用户的反馈调整过。

对应到 Kiteline，可以分三档：

1. 把判断条件从“页面可见”改为“页面有焦点”，即 `clients.matchAll` 返回的 `WindowClient.focused`。只改 Service Worker 里的一个条件、它的测试表和用户指南里的一句话，不改协议。多窗口时语义也清楚：只有当前有焦点的那个工作台窗口能压住通知。
2. 有焦点的页面正在显示这个终端时才不弹。Service Worker 会被浏览器回收并丢掉内存里的状态，所以“页面正在显示哪些会话”要随每条消息附带；页面与 Service Worker 之间的消息要容忍相差一个版本（`docs/design/protocol.md`）。
3. 多台设备之间去重：手机不必为已经在桌面处理过的事再响一次。不改协议的做法是 Service Worker 延迟几秒再弹，期间收到同一终端的清除通知就取消；server 已经在报告被激活清除时广播 `notice.cleared`。这只拦得住“已在别处打开或输入过”，只是看着不算。Paseo 的做法是 server 记录每个客户端的在场状态，阈值 180 秒（`packages/server/src/server/agent-attention-policy.ts`）；super.engineering 的文档描述了同样的跨设备去重。

第 1 档收益最大，代价几乎为零，建议先做；第 2 档多一种页面到 Service Worker 的消息；第 3 档要在真机上验证延迟期间 Service Worker 会不会被冻结，手机上 `focused` 的取值也要实测。

**注意力入口。** Kiteline 的状态列表按工作区分开，手机导航入口只显示所有工作区的提醒会话总数，没有“带我去下一个要处理的地方”。下面几项按依赖的东西从少到多排列。

不改协议和 recorder 的三项，可以和上面第 1 档一起做：

- **系统通知按类别开关。** 等待输入、出错、完成、程序通知分开勾选（Traycer 的文档）。类别直接对应报告的 `state` 字段，偏好存在浏览器本地，和现有的总开关放在一起。
- **下一个需要处理的终端。** 一个按钮加一个快捷键，按出错、等待输入、完成的顺序循环跳转；手机上把导航入口的提醒数做成可点。cmux 有“跳到最新未读”（`Packages/macOS/CmuxNotifications/Sources/CmuxNotifications/NotificationNavigationCoordinator.swift` 的 `jumpToLatestUnread()`，目标窗格已关闭时顺延到下一条），Synara 有 `findNextThreadNeedingAttention`。它建立在现有的状态投影上（`packages/web/src/devices/workspace-status.ts`），不需要新的列表界面。终端聚焦时按键属于程序，快捷键要避开。
- **按工作区或会话定时静音。** MonoCode 的偏好里有 `mutedUntil` 和 `enabledAfter` 两个时间（`notificationPreferences.ts`）：静音只压住系统通知，角标照常；恢复之后不补发静音期间积压的通知。在 Kiteline 里，比较用的应当是页面本地记下的收到时间，不是报告里的 `receivedAt`，后者是 server 进程内的时钟，不保证与浏览器一致。cmux 的“推迟这一条”把当前通知标回未读并排到未读队列的最后，下一次跳转不会再回到它（`Sources/TerminalNotificationStore.swift` 的 `moveNotificationToOldestUnread()`），是同一类本地状态。这些状态不跨设备，文档要写明。

需要改一点数据的两项：

- **看过的完成和出错不再计入提醒数。** 完成记录在提示符出现和程序退出后都会保留（`docs/design/terminal.md`），所以一个以 done 结束回合、之后不再上报的终端会一直算作“完成”，手机导航上的数字也一直加一，用户看过也不消失。cmux 在用户看过之后清掉完成标记（`Workspace.swift` 的 `dismissCompleted`）。Kiteline 要做，列表里的状态摘要得多带一个“最近一次状态出现的位置”：摘要现在只有状态集合和记录数（`packages/shared/src/protocol/program-status.ts`），没有位置和时间，网页无从判断一条 done 是不是在上次查看之后出现的。这个字段只在状态出现时变化，不会增加事件数量。记录本身不删除，`wait` 的语义不变。
- **合并的列表，即收件箱。** 把所有设备上需要处理的终端汇成一个列表。Orca 的 Jump Palette（`docs/site/content/docs/model/quick-open.mdx`）有两个好细节：空查询时第一组是最多 6 个最近会话，数字键直达；打开列表时冻结成员和顺序，防止状态变化让行在手指或光标下移动。Synara 后来也加了同样的冻结（CHANGELOG 1.0.4）。桌面端可以做成快捷键面板，输入时匹配设备、工作区和会话名，文件名复用现有搜索。“已处于该状态多久”做不到：程序记录没有时间字段，只有保留下来的报告有接收时间。已安装的 PWA 还可以把计数同步到应用图标（`navigator.setAppBadge`）；HAPI 默认关闭这一项，因为部分 Windows 配置下角标渲染错位。

收益：并行跑多个 agent 时，不必逐个工作区翻找谁在等人，看过的事也不再一直占着提醒数。长期代价：前三项只在网页里，留下的只有浏览器本地的偏好；后两项多一个摘要字段和一个列表界面。

**清洗报告文本。** 程序通知和状态记录里的文本会显示在侧栏、报告摘要和系统通知里。受控实验：

- OSC 7501 的 `msg` 和 `title` 含控制字符时整条被拒绝，但含 U+202E（从右到左覆盖）的照样接受。
- OSC 9 和 OSC 777 的文本不做任何清洗，U+202E 原样保留。
- OSC 7501 的 `msg` 有 2048 字节的上限，OSC 9 和 777 没有：一条 30 万字符的 OSC 9 正文完整地进入了报告，唯一的上限是 server 对整条事件的 1 MiB。

方向覆盖字符会让后面的文字倒序显示，`run ‮fdp.exe` 这样的文本在通知里读起来是另一个文件名；系统通知的正文没有办法用样式隔离。Zeron 在解析 OSC 7501 的文本时去掉这些字符，源码注释的理由是这些字符串显示在终端网格之外（`crates/engine/src/terminals/program_status.rs`）。建议在 recorder 生成报告时用一个共享函数去掉 U+200E、U+200F、U+202A 至 U+202E、U+2066 至 U+2069，并给 OSC 9 和 777 的文本设一个与 7501 相当的长度上限。收益：堵住一类显示欺骗和一个无界的输入。长期代价：一个函数和一个新的限额。

**前台程序。** 会话列表只有名称和状态，认不出哪个会话在跑什么。tmux 的 `#{pane_current_command}` 和 `#{pane_current_path}` 可以回答，Kiteline 的生产代码目前不用它们，只订阅了 pane 是否退出（`packages/terminal-recorder/src/control.ts`）。T3 Code 用前台进程做标签和空闲判定，Traycer 的 CLI 在列出终端时输出前台命令和当前目录，MonoCode 结束会话时只在前台有程序时才确认，并显示程序名。

受控实验（Linux，系统 tmux 3.4）给出了这个信号的可靠程度：

| 前台                                                                | `pane_current_command` |
| ------------------------------------------------------------------- | ---------------------- |
| 空闲的 bash；`sleep`；`vim`                                         | `bash`；`sleep`；`vim` |
| `#!/usr/bin/env node` 脚本、`node /path/x`、node 包装器再启动子进程 | 都是 `node`            |
| node 程序设置了 `process.title = "claude"`                          | `claude`               |
| `seq 1 500 \| less`（管道的组长已经退出）                           | pane 启动命令的名字    |

- 它取的是前台进程组组长的名字。经 npm 安装的 node 程序显示为 `node`，除非程序自己设置了标题；要显示有意义的名字，需要 MonoCode 的规则：读进程的命令行，跳过以 `-` 开头的参数，取脚本名（`src-tauri/src/pty.rs`）。
- 管道的组长先退出时，tmux 退回显示 pane 启动命令的名字。Kiteline 的 pane 以登录 shell 启动，所以 `make | less` 会被显示成 shell。
- `pane_current_path` 是前台进程的当前目录，不是 shell 的。
- Windows 上 pane 里运行的是 ConPTY 桥（`packages/shared/src/terminal/windows.ts`），从源码推导这个值一直是桥进程的 `node`，下面几种用法在 Windows 上都做不了。

这个信号会猜错，所以只用在猜错了也无妨的两处：会话列表显示“正在跑什么”，本机和远程的 `terminal list` 输出同一字段，编排者和手机用户都能一眼认出会话；结束会话时只在前台不是 shell 时才确认，并在确认里写出程序名（Kiteline 现在结束任何会话都要确认一次）。实现是在现有的格式订阅上加一项，经会话的可选字段进入列表。长期代价：一个可选字段，以及“这个名字是尽力而为”的文档说明。

**程序异常退出之后的清理。** 程序被杀或崩溃时来不及收拾，留下两类东西。

- **陈旧的状态。** 程序没发清除就退出时，Kiteline 依赖 OSC 133 的提示符标记或 pane 退出来清除 working 和 blocked，不轮询子进程；没有 133 集成的 shell 里，崩溃的 agent 会留下陈旧的“工作中”。herdr 对自报状态的程序做了兜底：只在存在活动记录时，每秒检查一次 pane 的 shell 是否重新成为前台进程组，是则清除（`src/pane.rs`；Linux 上读 `/proc/<pid>/stat` 的 `tpgid`）。这和 Kiteline 的 OSC 7501 记录正好对应。判定要比“前台进程名是 shell”更严：上表说明管道的情况会被误判成 shell，误判的后果是把仍在工作的程序的状态清掉。Linux 上应当用 `tpgid` 与 shell 的进程组比较，它不受组长退出的影响；用进程名时至少要满足“曾经观察到非 shell 的前台，之后回到 shell”。只在存在 working 或 blocked 记录时低频检查，判定后的行为与收到 133 的 A 标记相同。
- **泄漏的终端模式。** 受控实验：一个开了备用屏、隐藏了光标、开了鼠标跟踪和 SGR 鼠标编码的程序被 `kill -9` 之后，这些模式全部留在 pane 上。最严重的是备用屏：之后 shell 的输出不进入历史（实验里 61 行输出只让历史增加了 1 行），切回主屏后这段输出整个消失。按源码推导，鼠标模式泄漏时，点击和滚轮会变成发给 shell 的乱码，手机上滑动不再滚动历史。现有的恢复动作纠正不了：重新连接和“减少历史后重试”都是重新序列化模型，模式随之带回。Paradev 为此做了自动回收（`packages/shared/src/leaked-input-mode-reclaim.ts`，起因是 issue #4949）：见到自己的 shell 包装发出的提示符标记时，把仍然开着、又不属于 shell 的输入上报模式标为待回收，等这一批输出解析完再由 pty 守护进程把解除序列作为输出插入。它特意不用 `OSC 133;A` 触发，因为第三方 shell 集成和内层的 tmux 也会发它。

  建议先做手动的一项：终端菜单里加“重置终端模式”，由设备把 `ESC [?1003l`、`ESC [?1006l`、`ESC [?1004l`、`ESC [?1l`、`ESC >`、`ESC [?25h`、`ESC [?1049l` 写进 pane 的 tty。实验确认，从 pane 外部写它的 tty 之后，tmux 的各个模式标志都复位，主屏也恢复；因为是作为 pane 的输出写入，recorder 的模型和所有显示会一起更新。不能用 RIS（`ESC c`）：recorder 遇到它会清空全部 OSC 7501 记录，并且清屏。切回主屏会打断一个仍在运行的全屏程序，所以这一项要确认，文案写明“在程序已经退出、终端行为异常时使用”。自动触发可以等上面“前台回到 shell”的信号稳定之后再评估，条件是回到 shell 的那一刻仍然存在鼠标跟踪或备用屏。

收益：agent 被 OOM 或手工杀掉之后，角标不再停在“工作中”，终端也不会进入一个只能靠 `reset` 修复的状态。长期代价：状态清理多一个只在 Linux 上可靠的判定路径；手动重置是一个新的 RPC，写 pane 的 tty 在 macOS 和 Windows 上是否可行没有验证。

**打断之后的状态。** 用户按 Esc 打断 agent 后，状态是否回到 idle 取决于程序自己的上报，Kiteline 没有实测过 Claude Code 和 Codex 在这种情况下发什么。靠 hook 取得状态的 cmux 和 Paradev 在这里都出过问题：打断不触发结束回合的 hook，状态一直停在工作中（见第 3 节）。Emdash 对没有开始 hook 的程序用过“看到回车就算工作中”，结果恢复之后永远转圈，后来在恢复时把这类来源的状态降为 idle（`packages/core/src/runtimes/tui-agents/node/runtime/agent-state.ts`）。这两条都支持 Kiteline 只采信程序带内上报、不从输入推断状态的做法。如果实测发现带内上报也会卡住，Kiteline 一侧能做的是给记录加上出现时间，在界面上显示“工作中已 2 小时”，以及提供手动清除某个终端状态的入口。

**完成通知是否稍等再发。** Zeron 在回合结束后等 2 秒再发完成通知，这 2 秒内又开始工作就不发（`crates/engine/src/desktop_notify.rs` 的 `DONE_SETTLE`）。它针对的是 Zeron 自己的聊天运行时里一个回合结束后立即开始下一回合的情况。终端里的程序会不会在报告 done 之后马上转 working，取决于各自的上报习惯，要先在 Kiteline 会话里录一次再决定。要做的话只能放在 recorder，协议文档要加一句“完成报告可能延迟，也可能被随后的状态吸收”。长期代价：完成通知的时机从“立刻”变成“可能延迟或被吸收”，依赖它的脚本和测试都要接受这一点；延迟的长短要随各程序的行为重新核对。

**OSC 9;4 进度。** Kiteline 目前丢弃它（`packages/terminal-recorder/src/notice.ts`）。可以把它当作低优先级的后备信号，但要先认清它的含义。

- 定义。ConEmu 和 iTerm2 的文档里，各状态只是进度条的显示状态：0 清除、1 设置进度值、2 错误色、3 不定、4 暂停。“暂停”没有“需要用户输入”的含义，“错误”也与命令退出码无关。
- 映射是启发式的产品选择。把 1 和 3 记为 working、2 记为 error、4 记为 blocked，是 Tern（stencil.so）一类实现的解释（它的文档：暂停的进度视为等待输入），不是协议定义。如果采用，界面上应与程序原生的 OSC 7501 报告区分开，不把两者当作同等可靠的事实。
- 优先级的生效范围。一个会话是长期存在的 shell，先后运行不同的程序。“会话出现过 OSC 7501 就永久忽略 9;4”会让之后运行的、只发进度的程序失去后备。抑制应限定在更窄的范围，例如“当前存在 OSC 7501 记录时”，或“到下一个提示符标记为止”，具体规则要定义。
- 已知在发的程序：Orca 录制的 Claude Code 2.1.291 输出里，工作开始时有 `9;4;3`，结束时有 `9;4;0`（`src/main/runtime/__fixtures__/claude-interrupt-idle-usage-supported.txt`）；这个版本早于它对 OSC 7501 的支持，之后的版本在上报 7501 的同时是否还发 9;4 没有验证。herdr 的识别清单记载 Grok 忙时发 `4;1`、空闲时发 `4;0`，Qwen 只在执行工具期间、且只在声明支持进度的终端里发（`src/detect/manifests/`）。
- 风险：按“终端是否声明支持”决定是否发送的程序，在 Kiteline 的 tmux 里可能根本不发。动手前要在 Kiteline 会话内实测。

长期代价：一条启发式的映射规则和它与 OSC 7501 之间的优先级规则，两者都要随各程序的行为变化重新核对。

**OSC 133 命令计时。** recorder 现在只用 133 的 A 标记清除状态，B、C、D 都不处理；Kiteline 也不注入 shell 集成。这一项分成成本不同的两层：

- **计时并显示结果。** 标准的 133 里，C 标记命令开始执行，D 标记结束并带退出码。只要用户的 shell 集成发出 C 和 D，recorder 记录时间，就能提供“长命令完成”提醒，并入现有角标和系统通知。要先决定它写成状态记录还是普通通知：写成根记录会与程序自己的 OSC 7501 报告竞争，写成普通通知则不进入状态列表和 `wait --state`。没有开始标记的结束标记应当忽略；计时放在持有会话的一侧，没有显示附着时也能记录。这一层不需要命令文本。只有这一层时，只能按时长阈值提醒，分不清 `vim` 这类长时间的交互程序和一次构建；上面的前台程序信号可以补上这个区分。
- **取得命令文本、排除交互程序。** 标准的 C 和 D 都不带命令文本。iTerm2 的命令文本取自屏幕上 B 与 C 之间的内容；Tern（stencil.so）的 `command_started` 和 `command_finished` 事件直接带命令行，是因为它自己的 shell 集成把命令行放进了 133;C，这是非标准的扩展。Kiteline 要做到这一层，要么提供附带命令行的集成片段，要么从终端模型里截取 B 与 C 之间的内容，后者能否可靠没有验证。Tern（stencil.so）的示例插件 longrun（SDK 仓库 `plugins/examples/longrun/`）里的规则都建立在命令文本上：阈值默认 15 秒；跳过 `VAR=value` 前缀和 `sudo`、`env`、`time`、`nohup` 这类包装；排除编辑器、分页器、ssh、tmux；`python`、`node` 这类解释器不带参数时才算交互。

建议先只做第一层，第二层单独评估。第一层的收益：构建、测试这类不会上报的长命令结束时有提醒。长期代价取决于写成哪一种：写成普通通知，只是 recorder 里一段计时逻辑和一个阈值；写成状态记录，就要与 OSC 7501 定优先级。cmux 的经验提示了注入 shell 集成的代价：它的 zsh 和 bash 集成脚本各有两千行上下，其中监视 Git 的部分在用户机器上产生了大量子进程和安全软件的审计日志，后来不得不提供一个长期支持的关闭开关，并用一整页文档说明关掉之后哪些功能还在（`docs/shell-integration.md`）。只消费用户自己的集成发出的标记，没有这个负担。

**BEL。** Kiteline 不处理 BEL，可以作为每会话可选的提醒来源，让只会响铃的程序也能点亮角标。

- recorder 不需要自己写检测器。受控实验：`@xterm/headless` 的 `onBell` 只对正常文本状态下的 BEL 触发，OSC 的 BEL 终止符和 DCS 里的 BEL 不触发，CAN 取消 OSC 之后的 BEL 正确触发。tmux 自己的响铃标志不能用：只要有控制模式的客户端附着（Kiteline 的常态），它就不置位。
- 噪声很多，readline 在 Tab 补全失败时也会响铃。cmux 只在窗格没有焦点时处理 BEL，并且只把它当作“有动静”的标记，不弹横幅（`Workspace+AttentionFlashRouting.swift`）。Kiteline 采用同样的口径：BEL 只点亮“有通知”的角标，不进系统通知，网页忽略当前有焦点并正在显示的终端。
- 要与完成通知合并时可以参考 Orca 的规则（`src/renderer/src/components/terminal-pane/pty-connection/notifications/terminal-bell-completion-arbitration.ts`）：BEL 先延迟 250 毫秒；同一批输出里如果有“完成”通知在等待（宽限 250 毫秒，最长 1.5 秒），这个 BEL 就并入那次完成。

长期代价：报告上多一个可选的标记字段；噪声怎样控制要单独设计。

### 4.7 连接与手机端

**连接活性。** 事件连接断开后固定等 1.5 秒重连，读取失败等 3 秒，没有退避、抖动和上限；`/api/session` 的请求和 WebSocket 的建立都没有超时；页面回到前台时只发一条 `notices.sync` 同步通知，不检查连接是否还活着（`packages/web/src/devices/use-browser-control-connection.ts`）。server 每 20 秒发一次协议层 ping，60 秒没有回应就断开，但浏览器脚本看不到协议层的 ping。手机锁屏恢复后，页面可能停在一条已经失效的连接上，直到系统或浏览器自己发现。

六个项目各有一套判定规则，放在一起看差别很大：

| 项目                                                              | 判活的证据                                                                                            | 何时探测、等多久                                                                                                                  | 挂起与恢复                                              | 退避与停止                                                                                |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| HAPI（`web/src/hooks/useSSE.ts`）                                 | 服务端每 30 秒发应用层心跳，90 秒没有任何帧就重连                                                     | 回到前台时最后一帧早于 45 秒就立即重连；建立超时 10 秒                                                                            | 页面隐藏时不重试                                        | 首次立即重试，之后从 1 秒翻倍到 30 秒，连续失败 8 次后放宽到 300 秒，加 0 到 500 毫秒抖动 |
| Synara（`apps/web/src/wsTransport.ts`）                           | 任何入站帧都算存活，用单调时钟计时                                                                    | 回到前台或网络恢复只唤醒退避，不因此判死；静默上限 180 秒                                                                         | —                                                       | 100 毫秒起翻倍，上限 5 秒；连续两次协议错误后停止，提示重新加载                           |
| T3 Code（`packages/client-runtime/src/connection/supervisor.ts`） | 先探测，探测失败才替换连接                                                                            | 回到前台期限 15 秒，手机长时间后台后回来 1.5 秒；探测 500 毫秒没有回应时另发一个 HTTP 请求，HTTP 有应答而 socket 仍然没有帧就判死 | —                                                       | 1 秒起，上限 300 秒；连上满 30 秒才复位退避                                               |
| Paseo（`packages/client/src/daemon-client-core.ts`）              | 客户端每 10 秒发应用层 ping，任何入站帧都算；连续两次未命中才重连                                     | 回到前台跑两个 5 秒的窗口；卡住超过 3 秒的连接尝试作废重开                                                                        | 定时器比预定晚到 2 秒以上，说明中间挂起过，这个窗口作废 | —                                                                                         |
| Emdash（`docs/adr/0008-host-connection-supervisor.md`）           | 区分“沉默”（30 秒没有入站字节）和“无应答”（有字节但请求得不到应答），两个时钟只在有请求等待应答时才走 | 约 9 秒时显示不阻塞的“连接较慢”，不禁用输入                                                                                       | 恢复之后旧证据作废                                      | 认证和协议不兼容一类的错误停止自动重试；断线期间的按键不排队重放                          |
| Zeron（`crates/rpc/src/device_room.rs`）                          | 传输层的 pong 只证明到中继这一段；在保活帧上带一个由主机回送的 echo，20 秒没有回送就重拨              | —                                                                                                                                 | —                                                       | —                                                                                         |

这些规则背后都有事故。Zeron 的源码注释记着一次“链路死了 6 分钟没有被发现”；Synara 做过“单次往返超过 3 秒就提示 server 忙”，因为分不清是 server 卡、渲染进程忙还是 socket 在排队，后来删掉了（`docs/event-loop-stalls.md`）；Paseo 修过回到前台一分钟才重连的缺陷（#10348）。

合并成适合 Kiteline 的一套：

1. 事件连接是否存活，只在 `use-browser-control-connection.ts` 一处判定。
2. 事件 socket 上任何入站帧都算存活，用 `performance.now()` 记录时间。
3. 页面变为可见、`pageshow`、`online` 和用户点“重试”时探测一次。探测不需要新的协议消息：页面本来就在这些时刻发 `notices.sync`，而 server 收到后先回一帧 `notices.reset`；上一轮同步还在进行时不再回，但那一轮的报告帧仍在路上（`packages/server/src/connections.ts`，`docs/design/protocol.md`）。页面现在只是没有看这些回帧。
4. 探测发出后，期限内收到任何帧就是活的。期限内没有帧时，再发一次 HTTP 读取作对照（重连本来就要读 `/api/session`）：HTTP 有应答而 socket 仍然没有帧，就判定这条连接已死，立即重连，不走退避。期限可以从 5 秒起试，具体值要在手机上实测。
5. 探测的定时器按墙上时钟晚到超过 2 秒时，这一轮结果作废，重新探测。
6. `/api/session` 的请求和 WebSocket 的建立都设期限，多数项目取 10 到 20 秒，Synara 是 90 秒。Chromium 97 没有 `AbortSignal.timeout`（Chrome 103 才有），要用 `AbortController` 加定时器。
7. 首次重连立即进行，之后翻倍加抖动，上限 10 到 30 秒；连接稳定 30 秒之后才把退避复位；回到前台或网络恢复时立即唤醒退避。
8. 同一个协议错误连续出现两次后停止自动重连，提示刷新页面。
9. 事件连接被判定已死时，主动关闭本页的终端数据连接，让终端立刻显示“连接已断开”。终端数据连接现在只有收到关闭事件才进入这个状态，在一条死连接上敲的键会被默默吞掉。重连仍由用户决定。

不采用的两条：HAPI 的“最后一帧早于 45 秒就重连”，因为 Kiteline 的浏览器在事件连接上收不到任何周期帧，这条规则等于每次回到前台都重连；以及基于单次往返时间的“server 忙”提示。HAPI 的“页面隐藏时不重连”也不能照搬，因为 Kiteline 的系统通知靠工作台页面接收事件后弹出。下面是源码推导，没有在手机上实测：

- server 对报告的待遇不同（`packages/server/src/connections.ts`，`docs/design/protocol.md` 的“在线终端报告”）。等待输入的报告和普通通知，每个会话保留最新一条，重连后同步；完成和出错的报告只实时分发给当时已连接的页面，不保留。
- 页面隐藏但仍能执行脚本时，Kiteline 现在仍会重连，也仍能弹系统通知。
- 如果改成后台不重连：唯一的接收页面隐藏，连接短暂断开之后，其后的完成和出错通知收不到，回到前台也补不回；等待输入的报告和普通通知要等回到前台才同步。

以上九条都不改协议，改动集中在网页的一个文件和它的测试。页面一直可见、网络悄悄切换而又没有任何生命周期事件的情况，要靠可见期间的周期心跳覆盖，那需要在浏览器与 server 之间新增一对 ping 和 pong 消息，写进 `docs/design/protocol.md`；可以作为第二步。探测只证明浏览器到 server 这一段，server 到设备的一段仍然靠协议层 ping，最坏约 60 秒才显示离线。

收益：手机解锁之后几秒内就能发现连接已经失效并重连，不会对着一条死连接操作；这是很常见的场景。长期代价：没有新的协议面；九条规则里的几个时间参数要有测试固定，调整时要重新在真机上看。

**计超时用的时钟。** `heartbeat()`（`packages/shared/src/protocol/ws.ts`）用墙上时钟计算“多久没有收到 pong”，server、设备端 agent 和远程 CLI 的各条连接都用它。受控实验（假定时器，定时器按单调时间走、墙上时钟单独跳变）：一次正常的 ping 和 pong 之后把墙上时钟拨快 1 小时，下一次检查就断开了这条健康的连接；对端从不回应、墙上时钟拨慢 10 分钟时，本应 60 秒断开的死连接过了 120 秒仍然没有断开。NTP 校时和虚拟机恢复都会造成这种跳变。设备端 agent 的控制连接被误断时，全部终端附着都会结束并重连（源码推导）。另有一处跨进程的绝对截止时间：agent 用墙上时钟算出终端 `send`、`resize` 和 `wait` 的截止时刻，传给 recorder 去比较（`packages/agent/src/terminal/sessions.ts`、`packages/terminal-recorder/src/input.ts` 和 `model.ts`）。

不能简单换成单调时钟。Linux 和 macOS 上，Node 的定时器和单调时钟在系统休眠期间不走；现在用墙上时钟，设备休眠恢复后第一次检查就看到差值超过 60 秒并断开重连，这个副作用恰好是有用的。Emdash 的 ADR 0008 也写明休眠只能靠显式的挂起与恢复提示发现。所以要两件事一起做：比较时长改用单调时钟；每次检查时比较墙上时钟与单调时钟各走了多少，相差超过几秒就视为刚从休眠恢复，立即发一次 ping 并给短期限。跨进程的截止时间改为传“还剩多少毫秒”，由 recorder 用自己的单调时钟换算。收益：消除一类与系统时间有关的误断和漏断。长期代价：很低，上面的实验可以直接留作回归测试。

**慢显示。** 一个显示的待发数据超过 4 MiB 时，recorder 以 `limit_exceeded` 结束这个显示（`packages/terminal-recorder/src/attachment.ts`），网页给出“减少历史后重试”的按钮，不自动重连。弱网下的手机最容易遇到。Paseo 遇到慢客户端时改发一份“跳到最新”的快照，不结束显示。Kiteline 的 `screen` 附着正好就是这样一份只含当前屏幕的快照，所以可以只改网页：遇到 `limit_exceeded` 时自动以 `screen` 方式重连一次，并显示已有的“历史已减少”提示；只重试一次，解析器不空闲而返回 `busy` 时退回手动按钮（见 4.3）。收益：弱网下的手机遇到超限时不必手动点重试。长期代价：网页里多一条自动重试的路径，要有测试保证它只重试一次。

更进一步的是按位置续传：短暂断线后只补传断开之后的输出，保留原来的终端实例、选区和滚动位置。Zeron 这样做，并且给输入编号以保证只执行一次（`crates/engine/src/terminals.rs`、`crates/term-link/src/remote.rs`）；它有两处不能照搬：请求的位置早于缓冲起点时，它静默地从缓冲起点补发，留下一段缺口；未确认的输入超过 256 KiB 时静默丢掉最旧的，重放也没有时限。在 Kiteline 里，现有的尾段不能当作续传缓冲，因为任何一次带历史的附着都会重做检查点并清空尾段；要另设一个与检查点无关的环形缓冲，附着请求要带位置，实时帧要记账。这一项首次成本和维护代价都高，建议排在连接活性之后单独评估；输入一律不重放。

**快捷键栏。** 现有按键表写死在代码里：TAB、ESC、PGUP、PGDN、方向键、`/`、`@`，加 SHIFT、CTRL、ALT 三个一次性修饰键（`packages/web/src/terminal/terminal-aux-keys.tsx`）。下面几项体量不同，分开看。

- **少量固定按键**（小）。增加独立的 `^C`、`^D`、`^Z`、`^L` 键。字母组合键现在只能先点 CTRL 再用输入法输入字母。HAPI 把 Ctrl+C/D/Z/L/X/S/A/E 和 ⇧Tab 都做成了独立按键（`web/src/routes/sessions/terminal.tsx` 的 `COMPACT_DIRECT_INPUTS`），其中 Ctrl+X、Ctrl+S 旁的源码注释给出了原因：在手机输入法上，粘滞 Ctrl 加软键盘字母不稳定。⇧Tab 在 Kiteline 里可以用 SHIFT 加 TAB 发出，但要点两次，也值得一个独立键。改动集中在按键表、手机宽度下的排布和文案；现有的按键回调已经能带修饰键。
- **长按备选**（小）。例如 `/` 长按得到 `?`，`-` 长按得到 `|`（HAPI `web/src/components/QuickKeys/QuickKeys.tsx`）。Kiteline 的长按目前只用于方向键连发。
- **粘贴回退**（小）。剪贴板不可读时，粘贴入口目前直接隐藏；可以退化为打开撰写框。
- **只从按键栏唤起键盘**（小）。点终端只聚焦不弹键盘，阅读时不被键盘挡住（Ovis 用 `inputmode="none"` 实现）。Kiteline 已经在手机上用 `virtualkeyboardpolicy="manual"` 加 `navigator.virtualKeyboard.show()` 控制软键盘（`packages/web/src/terminal/keyboard-input.ts`），这个选项应在这套逻辑里实现，不另外引入 `inputmode`。
- **可编辑按键栏与按键宏**（独立事项）。Ovis 允许增删和排序，把最多 4 个按键串成一个键，文本键可选附带 Enter（`docs/terminal-input.md`、`src/lib/keyBar.ts`）。Kiteline 目前没有按键栏配置：浏览器偏好都存在 `localStorage`，不跨设备；设备上保存的“快捷方式”是启动会话的命令，不能复用为按键宏；server 没有用户偏好的存储。所以它需要新的数据模型、编辑界面，以及“只存本机浏览器”还是“新增协议与存储”的决定。
- **断线草稿**（独立事项）。断线后终端变为只读，这期间敲的键被丢弃。Ovis 把已知断线时输入的可打印文本转为显式草稿，由用户决定发送或丢弃；草稿只在用户点发送时发出，重连后和程序空闲时都不自动发送，控制序列直接丢弃。Kiteline 要做，需要在显示层截获被丢弃的输入，定义草稿的生命周期和“发送或丢弃”的界面。撰写框不受影响：连接不可用时它只禁用发送按钮，文本仍然可以编辑。

前四项只改网页的按键和输入逻辑，没有新的数据格式；后两项各自带来一份要长期兼容的数据格式。

**撰写框。** 撰写框里 Enter 只换行，Ctrl 或 ⌘ 加 Enter 发送，输入法组合期间不处理按键（`packages/web/src/terminal/compose.tsx`）。这个设计应当保持：MonoCode 用“Enter 发送”，为输入法组合时误发修过多次（#741、#790）。两处来自 Tern（stencil.so）的小交互值得加：

- 引用到撰写：在终端选中文本后，菜单提供“引用到撰写”，把选区以 Markdown 引用（每行前加 `> `）预填进撰写框，不发送。手机上让 agent 看一段报错很常用。
- 插入路径：撰写框和快捷键栏提供从工作区选路径的入口，复用文件名搜索，插入工作区相对路径。

这两项与 4.5 的 diff 行意见做成同一个“加入撰写框”入口，共用的规则见 4.5。

**把图片和文件交给 agent。** 这件事有两部分：终端直接接收图片，以及上传的文件落在哪里。

终端接收拖放和粘贴的图片：上传到设备，再把路径以粘贴方式写入终端。Kiteline 的终端粘贴目前只读纯文本，只有撰写框处理文件。按 Orca 源码注释的说法，Claude Code、Codex 会把粘贴进来的图片路径识别为附件。Orca 的细节分布在四个文件里：

- 只有不含空格和 shell 特殊字符的路径才原样写入，否则按目标 shell 转义，因为带空格的裸路径会被拆成多个参数（`src/shared/terminal/input/image-path-paste.ts`）。
- 临时文件名只保留不会被 shell 展开的字符（`src/main/window/clipboard/clipboard-image-temp-file.ts`）。
- 扩展名按图片字节签名判断（`src/shared/file-content/image-file-signature.ts`）。
- 写入前重新确认目标终端仍是拖放时的那个，否则放弃（`src/renderer/src/components/terminal-pane/input/file-drop/terminal-drop-path-writer.ts`）。

Paseo 补了顺序上的规则：多个文件按手势的先后排队逐个处理，Ctrl+C 或断线时整队作废，插入的路径后面带一个空格。

落点是现在就存在的问题。撰写框上传默认从来源工作区的根目录开始，文件名就是浏览器给的名字，写入后从不清理（`packages/web/src/files/upload-dialog.tsx`，`docs/guide/usage.md`）。交给 agent 看一眼的截图就这样留在仓库的工作树里，一次 `git add -A` 就会被提交。cmux 的两套策略可以参照：云终端的上传放在权限 0700 的私有目录里，文件 0600，只接受四种图片格式，单张 20 MiB，协议不接受目标路径，终端退出时删除，回执丢失时不自动重试（`docs/cloud-image-paste.md`）；SSH 终端放在 `~/.cache/cmux/paste/<会话>/`，上传前清掉超过 24 小时的文件，并把总量压在 200 MiB 以内（`RemotePasteFileTransferPolicy.swift`）。

建议的规则：

1. 交给 agent 的附件（终端里粘贴和拖入的图片，以及撰写框里“作为附件插入”的文件）默认落在工作区之外的 agent 数据目录，按会话分目录，目录 0700、文件 0600；文件名加随机前缀，只保留 `[A-Za-z0-9._-]`。
2. 会话结束时删除它的目录；另设 24 小时和总量上限作保底；agent 启动时清扫无主的目录。
3. 提交之后回执丢失时不自动重试，也不删除可能已经送达的文件。
4. 撰写框现有的“上传到工作区”保留为显式选项，用户确实要把文件放进仓库时才用。

super.engineering 有一条 `se secret request`，让用户把凭据填进一个私有文件，只把路径交给 agent，文件 24 小时后删除，凭据不进入模型的上下文。有了上面的落点，这只是同一个落点加一个“作为私密文件插入文本”的入口，不必另立机制。

收益：截图不再落进 Git 工作树，手机上把一张图交给 agent 少几步。长期代价：一个新的落点和它的清理器，`docs/guide/reference.md` 的文件位置表多一行；Windows 上要用 ACL 达到同样的权限。

**Android 系统分享**（独立事项）。在任意 App 里“分享到 Kiteline”，再选择设备、工作区和会话；相册里的截图、浏览器里的链接可以一步交给某个会话，不必先存成文件再上传。HAPI 的实现是在 manifest 声明 `share_target`（`web/vite.config.ts`），Service Worker 拦截这次 POST（`web/src/sw.ts`），把表单写入 IndexedDB 后 303 重定向到应用内页面，数据不经过 server；中转记录 1 小时过期（`web/src/lib/shareTransfer.ts`）。只对已安装的 PWA 有效。在 Kiteline 里它是一条独立的任务流，需要这些新部件：

- manifest 的 `share_target` 声明，接收路径要落在某个 Service Worker 的作用域内。
- 一个不依赖通知设置的 Service Worker 注册路径，以及接收分享 POST 的 `fetch` 处理。Kiteline 唯一的 Service Worker 作用域是 `/notification-worker/`，只在用户开启系统通知后注册（`packages/web/src/terminal/system-notifications.ts`），而系统通知默认关闭；它目前也没有 `fetch` 处理。没有 Service Worker 接住时，server 对 `/api/` 和代理路径之外的 POST 返回 405。
- 中转存储和过期清理。网页目前不使用 IndexedDB。
- 应用内的分享入口页面，要能经过未登录时先登录的流程。
- 设备、工作区和会话的选择界面，之后接到现有的上传链路。

长期代价是这里面最高的一类：多一个常驻的 Service Worker 作用域、一份浏览器本地的存储格式，以及对各浏览器 `share_target` 行为的依赖。

**多端提示。**

- 尺寸。会话的尺寸由最近输入或调整窗口的客户端决定：手机打开会话后终端变成手机尺寸，回到桌面在终端里输入、粘贴或点击（程序开了鼠标模式时）会先把尺寸拿回来（`packages/web/src/terminal/display.ts`）。没有覆盖的是只看不输入的情况，桌面会一直停在手机尺寸。此时可以提示“尺寸由另一客户端决定”，给一个“按此窗口调整”按钮。Orca 在手机接管终端后，桌面上会显示“仍是手机尺寸”的提示和恢复按钮（`src/renderer/src/components/terminal-pane/mobile-driver/MobileDriverOverlay.tsx`）。“输入先拿回尺寸”这一行为目前没有回归测试，值得补一条。
- 在场。显示还有哪些客户端附着。Tern（stencil.so）有按会话的在场显示，官网演示里客户端旁还带“正在输入”的标记。server 已经知道每个网页显示和远程 `terminal attach`；在设备上直接附着私有 tmux 的客户端不经过 server，不在其中。

这两项能解释“为什么画面重排了”和“为什么混进了别的字符”。长期代价：尺寸提示只是网页里的一个状态判断；在场显示要 server 把附着列表推给页面，多一个事件字段。

### 4.8 终端里的路径链接

**现状。** 链接识别在网页里完成（`packages/web/src/terminal/file-links.ts`）。相对路径固定以工作区根目录为基准，不跟随 `cd`；桌面只识别完整、无空格的 ASCII 路径；不校验路径是否存在。被 TUI 用真正的换行切开的路径和 URL 不能整体打开：桌面只合并软换行的行，点击得到的是不完整的片段；手机选区一旦跨过真换行，菜单里就不出现“打开链接”和“打开文件”。程序用 OSC 8 超链接输出的 URL 不受影响。

**做法**（Orca，`src/shared/terminal/links/` 与 `src/renderer/src/components/terminal-pane/links/`）：

- **当前目录。** recorder 解析 OSC 7 报告的当前目录，作为相对路径的基准；不在工作区内就退回根目录。recorder 目前只注册了 OSC 9、777、7501、133。因为识别在网页里，还需要在附着数据与会话元数据中增加当前目录，并随变化推送；`SerializeAddon` 不保存 OSC 7，由网页单独解析的话重新附着后会丢失。很多 shell 默认不发 OSC 7，文档要说明。Orca 在没有 OSC 7 时退回 pane 的启动目录。tmux 的 `#{pane_current_path}` 可以作为另一个后备，但它是前台进程的当前目录，不是 shell 的（见 4.6 的实验），含义与 OSC 7 不同。
- **存在性校验。** 悬停时把同一次的多个候选路径一次批量发给设备确认，存在才显示为链接；无法核实的路径算“不可核实”，不算不存在（`src/renderer/src/components/terminal-pane/links/files/terminal-path-existence-batch.ts`）。需要新增一个批量的存在性查询。
- **硬换行拼接。** Orca 用字符集 `[A-Za-z0-9._~@%+=:,/\\-]` 判断相邻行的首尾能否拼成一条路径（`hard-wrapped-terminal-path-fragments.ts`）。CloudCLI 对 URL 有同样的算法（`server/modules/websocket/services/shell-websocket.service.ts`）：起始行含 `https?://` 时，后续各行只要完全由 URL 合法字符组成就追加，可以用在登录链接上。
- **含空格的路径。** 以 `/`、`~/`、`./`、`../` 或盘符开头的路径最多向后尝试 10 个词，每多一个词生成一个候选，交给存在性校验。其他相对路径只延伸到第一个文件名，因为 `src/a.ts src/b.ts` 这类列表很常见。遇到引号、括号、`://` 或下一个带根前缀的路径就停止（`terminal-spaced-path-candidates.ts`）。

拼接和空格候选都只在存在性校验通过时生效，用来控制误报。

**收益与代价。** 收益是 agent 输出里的路径更多地能直接点开，尤其是 `cd` 进子目录之后的相对路径和被换行切开的长路径。长期代价分两类：存在性校验是一个新的批量查询，当前目录要进入会话元数据并随变化推送，这两样是协议面；拼接和空格候选是启发式规则，靠存在性校验压住误报，规则本身要有用例表长期维护。四项可以分开做，先做存在性校验，其余三项都以它为前提。

### 4.9 从终端打开工作台视图

**现状。** `kiteline-agent` 没有把文件或页面推到工作台的命令，agent 写完报告，只能让用户自己去文件树里找。

Tern（stencil.so）的 `tern open PATH [--wait]` 让终端里的程序把文件推到正在看的窗口；加 `--wait` 时命令阻塞到文件关闭，于是 `EDITOR='tern open --wait'` 就能用它编辑提交消息。请求优先投递给正在显示该会话且有焦点的窗口，否则给最近连上的窗口。

对应到 Kiteline 是 `kiteline-agent open PATH[:行[:列]] [--preview] [--wait]`，用 `KITELINE_WORKSPACE_ID` 和 `KITELINE_SESSION_ID` 定位来源。用途：agent 写完报告后直接让它出现在用户的手机上；在浏览器编辑器里写提交消息。需要新增一条从设备经 server 到页面的请求，并定义几件事：

- 投递给哪个页面：正在显示该工作区且最近活跃的那个。没有页面时返回明确的错误。
- `--wait` 期间页面断线时的结果，可以沿用退出码 3。
- 目标是 `http://127.0.0.1:<端口>/…` 这样的设备本机地址时，转换成对应的代理地址再打开；网页里已经有这个转换（`packages/web/src/lib/device-service.ts`）。agent 起了开发服务或截了图，可以直接把它送到用户面前。
- 由程序发起的打开不抢走用户正在看的视图：页面上只出现一条可以点开的提示。cmux 的设计记录里把“agent 发起的打开不夺取焦点”定为规则。

这条“设备到页面”的通道还能承载另一种用法：agent 给另一个会话留一份待审的草稿，由人看过再发。MonoCode 的 `sessions.draft` 是这样的命令，它拒绝目标是调用方自己。Kiteline 的撰写草稿只存在页面里，设备一侧写不进去，所以它要等这条通道有了才能做，届时的增量很小。

收益：agent 的产出不用人去文件树里找。长期代价：一种新的请求方向（设备主动要求页面做事）和它的投递规则，这是一份要长期保持的契约；`--wait` 让一条命令的生命周期依赖页面，是其中最需要想清楚的部分。

### 4.10 端口与预览

**端口候选标出属于哪个会话。** “访问端口”对话框打开时取一次监听端口的快照，界面只显示端口号（`packages/agent/src/http/ports.ts`，`docs/design/http-access.md`）；用户指南写明候选“可能包含非 HTTP 服务”。并行跑几个 agent、各自起了开发服务时，用户分不清 5173 和 5174 各是谁的。cmux、Paradev、Zeron、T3 Code 和 Synara 都把端口归属到终端或工作区。

归属的方法有三种，受控实验（Linux，私有 tmux，pane 里以不同方式启动一个监听进程）比较了它们的盲区：

| 启动方式               | 读进程环境里的会话 ID | 进程的 tty 与 pane 一致 | 祖先链能到 pane 的 shell |
| ---------------------- | --------------------- | ----------------------- | ------------------------ |
| `cmd &`、`nohup cmd &` | 能                    | 能                      | 能                       |
| `setsid cmd &`         | 能                    | 不能                    | 不能                     |
| `env -i cmd &`         | 不能                  | 能                      | 能                       |
| `setsid env -i cmd &`  | 不能                  | 不能                    | 不能                     |

- 读进程环境的覆盖面最大。Kiteline 的会话环境里本来就有 `KITELINE_SESSION_ID`，脱离了终端的进程也带着它；agent 在后台用 `setsid` 起服务正是常见的形态。Paradev 和 Zeron 用这个办法，读不到时沿父进程向上找最近的带标记的祖先。
- cmux 按 tty 归属，它的文档也注明“只要进程没有 setsid”。
- 三种办法都要先把监听 socket 对应到进程，也就是遍历 `/proc/*/fd`。这只能看到同一用户、允许转储的进程；其他用户的服务（例如系统的数据库）读不到，只能列在“其他”里。

建议的窄版：只做 Linux，只在打开对话框时查一次，不缓存；先读环境，读不到沿父进程上溯，最后用祖先链兜底；`ports.list` 的每一项多一个可选的会话字段，当前工作区的会话排在前面，归属不到的照旧列出。遍历要有上限（T3 Code 的 `PROC_FD_WALK_LIMIT` 是 5 万），读环境时只取那一个键，不记录也不外传其他变量。

不做持续扫描和 HTTP 探测。

- 持续扫描。cmux 早期每次扫描都启动 `ps` 和 `lsof`，频繁到安全软件为每次执行记日志，后来改成进程内读取（`Sources/KernelPortProcessTable.swift` 的注释）；它为远程主机做的端口探测循环则整个删掉了（`docs/remote-daemon-spec.md` 的 “Removed Temporary Behavior”）。
- 探测。有的项目向监听端口发请求来取页面标题（Synara 读响应的前 128 KiB）。Zeron 只发一个 `HEAD /`，仍然要维护一份排除规则：有某个参数恰好是 `login`、`auth`、`oauth` 这类词的进程，以及测试运行器的子进程，一律不碰（`crates/preview/src/discovery.rs`）。源码注释的理由是，登录命令开的监听是给浏览器回调用的，有的（例如 Infisical）收到一个不请自来的 HEAD 就会中止登录。T3 Code 对归属到终端的监听一律不探测，注释的理由是 HTTP 字节会打坏二进制协议。

收益：多个开发服务并存时一眼认出自己要的那个。长期代价：一个可选的协议字段和一段只在 Linux 上运行的 `/proc` 遍历，上面的实验表可以直接做成测试矩阵；macOS 和 Windows 不带这个字段。

**让 agent 自己验证前端改动。** cmux 内嵌了一个浏览器，并给 agent 提供一套命令行去驱动它；为此它维护着数千行的规范文档和一百多个差分用例（`docs/browser-repl/`）。Kiteline 是浏览器里的应用，没有内嵌浏览器的位置，也不需要：设备上的 agent 可以自己用无头浏览器访问开发服务。值得做的只是把 Kiteline 特有的几个坑写进 4.2 的指南：

- 无头浏览器直接访问设备的回环地址，不经过 `/proxy/`。代理入口要求登录凭据，设备上的脚本没有。
- 项目按“保留路径”模式配置了 base 时，回环地址也要带 `/absproxy/<设备>/<端口>/` 前缀，因为开发服务只在这个前缀下提供页面。
- 直连时请求的 `Host` 是 `127.0.0.1:<端口>`，经代理时是工作台的域名，按 `Host` 拼地址的应用两种情况下行为不同。
- 截图存到哪里、怎样让用户看到（见 4.9 的 `open`）。

这是纯文档，代价是随代理行为变化而更新。

**同源的风险与独立 origin。** 经 `/proxy/` 打开的页面与工作台同源，具有拥有者的全部能力，所有设备和端口共用一个 origin（`docs/design/http-access.md` 的“安全边界”）；现有的保护只是不让开发服务拿到登录 Cookie，用户指南要求只打开信任的项目。Zeron 给每个预览服务一个独立的子域名，从结构上隔开；Paradev 用子域名加短期票据。这条路要通配的 DNS 记录和证书、一次“只对该子域有效”的认证交换，两种代理模式还要长期并存，首次成本和维护代价都高，但它是唯一能真正去掉这个风险的办法，顺带也免去“保留路径”模式下的 base 配置。建议单独立项评估。

给工作台加更严格的内容安全策略不能代替它：代理页面的响应头来自开发服务，工作台的策略管不到；而且 HTML 预览是一个 `srcdoc` 的 iframe（`packages/web/src/files/draft-view.tsx`），按 HTML 标准它继承父文档的策略，给工作台加上 `script-src 'self'` 会让预览里的内联脚本失效（源码推导，没有在浏览器里实测）。

### 4.11 设备运行健康

这一组都是让设备端长时间无人值守运行时少出事、出了事能查的小项。它们与 agent 是哪一家无关。

**内存不足时保住 agent。** `deploy/systemd/kiteline-agent.service` 设了 `KillMode=control-group`，没有设 `OOMPolicy`。systemd 对服务单元的默认值是 `stop`（systemd.service(5)；Ubuntu 上 systemd 255 的 `system.conf` 也是这个默认值），内核的 cgroup 文档写明任何一次 OOM 击杀都会计入单元的事件。两者合起来的推论是：会话里的一次构建被内核因内存不足杀掉，systemd 会停止整个 agent 单元，全部终端会话随之结束。这是从文档推导的，没有在真实的 systemd 上复现。

两处改动都很小：

- 示例单元加 `OOMPolicy=continue`，并用一行注释说明原因。
- 让内核优先杀工作负载而不是 agent 和 recorder。bb 在 Linux 上把它启动的工作负载进程的 `oom_score_adj` 设为自身的值加 500（`packages/process-utils/src/oom-score.ts`）。在 Kiteline 里合适的位置是 recorder 创建会话之后：取到这个会话的 tmux server 的进程号，把它的 `oom_score_adj` 调高，之后在会话里启动的进程都会继承。受控实验确认普通用户可以调高同一用户下其他进程的这个值。recorder 是所有会话共用的一个进程，内存随历史增长，本身就是内核眼里的高分候选。

动手前要在真实的 systemd 上用一个吃内存的进程验证一次，并查清 systemd-oomd 对这个单元的策略。收益：一次失控的构建不再带走所有会话。长期代价：示例单元多一行，Linux 上多一次写 `/proc`。

**服务单元由命令生成。** 安装器不写服务单元，用户按文档手工复制 `deploy/` 下的示例（`docs/guide/devices.md`）。示例里的 `PATH` 是写死的 `/usr/local/bin:/usr/bin:/bin`，不含用户用 nvm、asdf 或 `~/.local/bin` 装的工具，也不带代理变量；后台运行的 agent 找不到用户在终端里能用的命令，是这类部署的常见问题。Zeron 的 `daemon install` 在安装时捕获当前的 `PATH` 等变量写进单元（`crates/cli/src/daemon.rs` 的 `CAPTURED_ENV`）。

建议加 `kiteline-agent service print`：以 `deploy/` 的模板为准，填入当前用户、家目录、当前的 `PATH`、`LANG` 和已设置的代理变量，只打印，不安装。模板与 `deploy/` 的一致性用测试锁定。`doctor` 现在显示运行中 agent 的 `HOME` 和 `PATH`，可以顺带显示代理变量。同一处文档还缺一段：没有管理员权限时怎样用 systemd 的用户单元在后台运行，以及 linger（让用户服务在用户没有登录时也运行的 systemd 设置）的后果：它对该账户的所有用户服务生效，卸载服务不会关掉它。收益：少一类“终端里能跑、后台不能跑”的排查。长期代价：三种服务管理器各一份模板，要与示例同步。

**事件循环卡顿的自诊断。** 每个设备只有一个 agent 进程和一个 recorder 进程，所有会话共用（`docs/design/architecture.md`）；其中任何一个卡住几秒，所有终端一起停顿，而现在没有任何记录能在事后说明发生过什么。Synara 在进程内监测事件循环延迟，超过阈值写一行日志，并用事件循环利用率区分“进程在忙”和“系统休眠过”（`eventLoopMonitor.ts`，设计见 `docs/event-loop-stalls.md`）；Paradev 的终端守护进程每分钟记一行事件循环延迟的分位数（`vitals.ts`）；Paseo 的守护进程每 30 秒写一行运行时指标，含事件循环延迟、发送积压和 Git 命令队列（`packages/server/src/server/websocket-server.ts`）。

窄版：agent 和 recorder 各放一个 `monitorEventLoopDelay`，卡顿超过 2 秒写一行日志并限制频率；`doctor` 对运行中的 agent 多输出一行最近 30 秒的 p99、最大值和最近一次卡顿的时间。日志格式不作对外承诺。可以配一条防退化的规则：用 lint 禁止在 agent 和 recorder 的热路径上新增同步的文件系统和子进程调用，现有的十来处登记为例外（Synara 和 Paradev 都有这样的“只减不增”检查）。收益：卡顿从“感觉慢”变成有时间戳的事实。长期代价：日志格式不对外承诺，可以随时改；lint 的例外清单要随代码更新，新增同步调用时要有人判断能否豁免。

**文件监听设上限。** Linux 上的变化监听按目录逐个建立 inotify 监听，排除名单是固定的（`node_modules`、`.pnpm`、`.venv`、`dist`、`build`、`target`），没有数量上限；出错时只记录并报告降级，已经建立的监听不关闭（`packages/agent/src/watch-roots.ts`，`docs/design/files.md`）。推论是：一个目录很多、又不在排除名单里的工作区会把系统的 inotify 配额用光，而且只要页面还开着这个工作区，这些监听就一直占着，用户的编辑器等其他程序拿不到监听。Paseo 给监听的目录数设了 5,000 的上限，超出就退回定时刷新（`file-observer/internal/linux.ts`）。

建议照做：每个工作区的监听目录数设上限，超限或系统报告配额用尽时关闭这个工作区的树监听，报告降级，退回页面已有的 15 秒定时刷新。Paseo 还按 Git 的忽略规则排除目录；那要在新目录出现时重新计算，收益在有了上限之后有限，可以不做。收益：不再因为打开一个大工作区而影响设备上的其他程序。长期代价：`docs/guide/reference.md` 的限额表多一项。

**长时间占用请求名额的操作。** 每台设备的所有 RPC 共用 32 个待处理名额，超出返回 `busy`（`packages/server/src/connections.ts`）；server 不给 RPC 设期限，名额一直占到设备回复为止。远程的 `wait` 会长时间占着名额，Git 写操作最长占 10 分钟，在写队列里排队的同样占着，复制、移动和删除文件没有期限。编排者同时等待十几个 worker 时，名额可能被等待占去大半，这时一次 `send` 会被拒绝（源码推导）。Synara 把请求分成三类，各有并发上限：控制类 16、普通 12、昂贵的读取 2（`packages/shared/src/wsRequestClass.ts`、`apps/server/src/wsRequestAdmission.ts`）。窄版是把这几类长占用的请求单独计数，不与短请求争名额。收益主要在编排场景。长期代价：一个限额拆成两个。

**设备防休眠。** 笔记本上的 agent 跑到一半，系统进入休眠。bb 用 `caffeinate -i -w <pid>` 在 macOS 上阻止空闲休眠，Windows 上调用 `SetThreadExecutionState`，Linux 上不做（`plugins/keep-awake/host.ts`）；Synara 用的参数连显示器也保持点亮。Kiteline 可以做得更准：只在存在 working 状态的记录或有定时任务在运行时才持有，默认关闭。Linux 上 `systemd-inhibit` 对服务用户是否可用没有验证，先只写文档。无论哪个平台，文档都要写明合上盖子照常休眠。收益：笔记本上无人值守的 agent 和定时任务不会因为空闲休眠而中途停下。长期代价：三个平台各一种实现，行为随系统版本变化。

**磁盘剩余。** 磁盘写满时，上传、记录和 Git 操作会以各种不相干的错误失败。T3 Code 在剩余空间低于“5 GiB 与总容量的 5%”中较小的一个时给出严重提示（`apps/server/src/resourceTelemetry/HostResources.ts`）。窄版是在 `doctor` 里加一项检查，看数据目录和各工作区所在的卷；需要时再进入设备的在线信息。收益：磁盘写满时一眼看到原因。长期代价：`doctor` 多一项检查和一个阈值。

**结束会话后残留的进程。** 结束会话时，agent 结束这个会话的私有 tmux server，不遍历进程（`packages/agent/src/terminal/sessions.ts`）。受控实验：作业控制下的后台进程和前台进程会被结束；用 `nohup` 启动的、忽略了挂断信号的、用 `setsid` 脱离会话的后代都会留下来。agent 常用 `nohup npm run dev &` 这样的写法起服务，留下的进程占着端口，下一次启动失败。Paradev 在结束终端时回收整个进程树。窄版：

- 结束之前先从 pane 的进程号取后代列表。
- 结束之后对仍然存活的发终止信号，宽限后强制结束，复用定时任务已有的停止语义。
- 用进程的启动时间防止进程号被复用后误杀。
- 已经被 init 收养的进程找不到，文档写明即可。

收益：用 `nohup` 或 `setsid` 起的开发服务不会在会话结束后继续占着端口。长期代价：每个平台一套进程树读取；误杀的后果不可恢复，判定规则要有测试长期守住。建议先在真实的 agent 会话上看残留的规模再决定。

同一份进程树读取还可以支撑一个只读的“这个会话占了多少内存”视图（Paradev、MonoCode 都有）。要注意 `ps` 的 CPU 百分比是进程生命周期内的平均值，不能当作当前占用。

**诊断报告。** Tern（tern.build）的 `doctor --report` 在本机生成一份脱敏的诊断包，用户看过再决定发给谁。Kiteline 的 agent 没有日志文件，日志交给服务管理器，普通用户不一定读得到；所以窄版只包含版本、平台、`doctor` 的全部检查结果和脱敏后的配置。把 `doctor` 的输出做成机器可读的格式（4.2 也需要）之后，这一项几乎是附带的。长期代价在脱敏规则：它要随配置项的增加而更新，漏掉一项就可能把凭据交给别人。

### 4.12 其他事项

各项彼此独立。有的要先写设计，有的要先实测，各条里写明。

- **定时任务的前置检查**（Orca `src/main/automations/`）。任务可以带一条检查命令：退出码 0 才运行；非 0、出错或超时（默认 60 秒）记为“已跳过”并进入运行历史；只有按计划触发的运行做检查，“立即运行”绕过。Kiteline 现在只能写成 `check && run`，检查失败会显示为“失败”。它在 Kiteline 里不只是增加一种跳过原因，下面是源码事实：
  - 现有的三种跳过（错过、重叠、容量）都在接纳时同步决定，位于任务的串行队列里；跳过的运行没有开始时间。检查命令要运行一段时间，要么在串行队列里等待（期间停止、暂停等所有任务操作都被阻塞），要么引入一个新的进行中阶段。
  - 任务目前没有任何时长上限，检查的超时停止是新机制；检查命令的输出存在哪里也要新定。
  - 要重新定义的规则：检查期间是否占用并发名额、是否算重叠；检查耗时与迟到容差的关系；单次计划在检查失败时算已消耗还是错过；agent 重启时处于检查阶段的运行如何恢复；agent 停止时检查进程如何停止。
  - 触及的部分：任务定义的字段与校验（`packages/shared/src/protocol/tasks.ts`、`packages/agent/src/tasks/schedule.ts`）、运行时保存的参数快照、本机 CLI（`packages/agent/src/cli/tasks.ts`）、网页表单与中英文文案、运行状态与原因的类型，以及设计文档和用户指南。
  - 收益：“条件不满足所以没跑”不再显示成失败。长期代价是这一节里最高的：任务定义多一个字段，运行多一个阶段，还牵涉 agent 重启后的恢复。
- **定时任务在终端会话里运行。** Orca 的定时 prompt 在真实终端里交互运行，用户事后可以打开那个终端接着对话；每个任务保留最近 3 个运行终端，用户用过、看过或使用情况不明的不自动关闭。这会打破 Kiteline“任务无 PTY”的设计不变量，还要重新定义“运行结束”，因为 agent 的 TUI 跑完不会自己退出。代价高于收益，不建议现在做。
- **更多预览类型**。Kiteline 目前预览 PNG、JPEG、GIF、WebP。CloudCLI 还支持 PDF、SVG、音视频（`src/modules/code-editor/utils/previewableFile.ts`）；agent 常产出截图、录屏和报告，在手机上直接看有用。安全上要分清各层的作用（`src/modules/code-editor/CodeEditorMediaPreview.tsx`）：
  - PDF 文件头检查：看前 1024 字节里有没有 `%PDF-`。它只是粗筛。把这个函数原样抽出、在内存里执行的结果：含 `%PDF-1.7` 注释的 HTML 能通过，只有 PDF 文件头的普通文本也能通过，不含该标记的 HTML 被拦下。它不能证明内容是有效的 PDF。
  - 固定内容类型：通过检查后，CloudCLI 把预览 Blob 的类型固定为 `application/pdf`，让浏览器交给 PDF 处理器而不是当 HTML 解析。阻止伪装的 HTML 执行主要靠这一层。浏览器在这种情况下的实际行为没有测试。
  - 承载方式：同源、不加 sandbox 的 iframe，因为内置 PDF 查看器在 sandbox 框架里无法加载。它本身不提供隔离。
  - SVG 只走 `<img>`，脚本不会执行，也不提供在新标签页打开。
  - Kiteline 的 server 目前忽略 `Range`，大文件需要支持分段读取。同源显示 PDF 要按 Kiteline 的边界重新评估，用 pdf.js 渲染可以避免让浏览器在工作台的 origin 里解析文件。
  - 长期代价：server 要支持分段读取；采用 pdf.js 的话多一个要跟随升级的依赖；每多一种类型就多一份“浏览器会怎样解析它”的安全判断。
- **只读附着与会话锁定。** `terminal attach --read-only` 不注入输入、不参与尺寸，用于在第二块屏上看着 agent 跑而不误触（herdr 的 `terminal session observe`）；Kiteline 的附着目前都可以输入。Tern（stencil.so）可以锁定会话防止误结束（`session lock`），并且只在会结束正在运行的程序时才确认；后一条的实现路径见 4.6 的前台程序。收益不高，首次成本也低；长期代价是一个 CLI 参数，锁定还要在设备上保存一个会话标志。
- **工作区占了多少磁盘。** 每个任务一个 worktree，各自一份依赖和构建产物，磁盘很快被占满。Emdash 测量每个工作区的占用，并提供“清理可以重新生成的产物”，实现是 `git clean -X` 加上永远保护 `.env` 一类文件的排除规则（`workspace-artifacts.ts`）。Kiteline 可以先只做测量，清理留给终端；它在有了 4.1 的 worktree 创建之后才有意义。长期代价：一个按需的只读查询，大目录上要有时限。
- **在本机编辑器里打开设备上的文件。** bb 为配置了 SSH 的主机生成 VS Code 远程链接，在本机的编辑器里直接打开设备上的文件。Kiteline 可以在浏览器本地保存每台设备的 SSH 目标，生成同样的链接；链接的确切格式没有核实。不涉及协议；长期代价是依赖一个外部编辑器的链接格式。
- **高延迟下的预测回显。** Tern（stencil.so）在往返时延超过 30 毫秒时本地先显示键入的字符，超过 80 毫秒时给猜测加下划线。Zeron 的实现给出了确认与回滚的规则，也给出了适用范围：只在主屏幕、光标可见、视图在底部时预测（`crates/term/src/predict.rs`）。全屏 TUI 多数在备用屏并隐藏光标，所以这项功能基本只对 shell 有用，对 agent 的 TUI 价值可能很低。建议先测量手机网络下的实际往返时延，并确认主要的 TUI 是否满足这个范围。长期代价：一套确认与回滚的逻辑，要在各种输入法上测试，猜错时的画面问题很难排查。
- **Shift+Enter 的编码。** Orca 按程序开启的键盘协议选择编码：kitty 键盘协议下发 `CSI 13;2u`，modifyOtherKeys 下发 `CSI 27;2;13~`，否则退回 `ESC CR`（`src/shared/terminal/protocol/input-modes/terminal-modified-enter-encoding.ts`）。Kiteline 的网页终端对 Shift+Enter 没有专门处理，沿用 xterm.js 的默认编码；tmux 预设没有开启扩展按键（tmux 3.4 默认关闭）。网页输入经 `paste-buffer -r` 以原始字节注入，不受 tmux 按键编码影响；但程序查询键盘协议时由 tmux 作答，远程 `terminal attach` 的按键也经过 tmux 编码。所以要分别评估两件事：网页按程序模式选择编码，以及是否在预设中开启 `extended-keys`。长期代价：编码规则要跟着各键盘协议和各程序的支持情况走。
- **终端颜色查询的应答。** 一些 TUI 启动时查询终端的前景色和背景色来选择配色。受控实验（系统 tmux 3.4）：没有任何客户端时 tmux 不应答；只有控制模式客户端时（Kiteline 的常态），前景色和背景色都答成黑色；给窗口设了 `window-style` 之后按设置的颜色应答。背景答成黑色碰巧与网页的深色背景相符，前景也是黑色则会误导用前景和背景混色的程序。把预设里的 `window-style` 设成与网页一致的两个颜色可以修正，代价是预设和样式表两处颜色要保持同步，并且按推断，远程附着的默认背景也会跟着变。Paseo 为这类查询写了应答（OSC 10、11、12）。动手前先在 Kiteline 发布包自带的 tmux 上复测，并比较实际程序的配色有没有差别。
- **emoji 的宽度。** 受控实验：带变体选择符、肤色修饰、零宽连接符和键帽的 emoji，网页和 recorder 用的 Unicode 11 宽度表按码点逐个计宽，系统 tmux 3.4 一律算作 2 列；中日韩文字、普通 emoji、国旗和组合符号两边一致。TUI 按自己的宽度定位重绘时，含这类 emoji 的行在网页里可能错位。Kiteline 发布包里的 tmux 是另一个构建，要先在它上面复测；确认之后可以评估 xterm.js 的字素宽度插件（Paseo 采用了它，并记录了它在 Node 的池化缓冲区上的一个缺陷）。长期代价：网页和 recorder 要用同一套宽度规则，多一个要一起升级的插件。
- **密码输入的提示。** cmux 检测到 pane 处于“规范模式且关闭回显”时显示钥匙标记。受控实验确认这个判据在 Linux 上可以从 pane 的 tty 读到。对 Kiteline 的用途主要在手机上：此时可以关掉输入法的联想。输入法是否会学习这些字符没有核实，要先在 Android Chrome 上实测。长期代价：会话多一个随终端状态变化的可选字段；Linux 上已经确认能取到，macOS 上 cmux 有同类实现，Windows 上取不到。
- **在 Docker Sandboxes 中运行 agent。** Docker Sandboxes（命令行名 `sbx`）用 microVM 隔离，默认限制出站网络（CloudCLI `docker/README.md`）。Kiteline 的 agent 只做出站连接，与这个网络模型契合，只需放行 server 主机。可以在“在容器中运行”里补一节，前提是先实测 sbx 能否持久化 agent 数据目录、能否长驻 `kiteline-agent run`。只是文档，代价是跟随 sbx 的变化更新。

## 5. 值得参考的工程做法

- **版本完全一致，并把理由写下来。** Kiteline 要求 server、设备端 agent、工作台和远程 CLI 版本完全相同（`docs/design/protocol.md` 的“版本匹配”，`packages/server/src/http.ts` 里是一次字符串全等比较）。几个允许新旧版本共存的项目展示了另一条路的长期代价：
  - Paseo 的规则是协议只增不删，每个兼容分支用 `COMPAT(名称)` 标记并写上删除日期（`docs/protocol-compatibility.md`）。它的 `packages` 下现在有 802 处这样的标记，分布在 252 个文件里；带删除日期的 576 处里有 12 处已经过期没有删，另有两百多处没写日期。
  - Traycer 同时维护三套版本号（包版本、每个方法的主次版本、持久化记录的版本），它的协议文档记着踩过的坑：旧的一端会剥掉不认识的字段，然后照常执行剩下的部分，所以一个带语义的新参数必须先确认对端支持再发送（`protocol/README.md`，`clients/traycer-cli/src/commands/agent-send.ts` 的注释）。
  - Paradev 有一次改了客户端的传输方式而没有抬高最低主机版本，已发布的桌面版得到 405（`packages/host-service/AGENTS.md`）。

  这些是保持现状的理由，值得在 `docs/design/protocol.md` 的“版本匹配”旁写上一句。确实需要容忍设备端 agent 版本滞后时，只放宽 agent 到 server 这一条边，并同时采用三条纪律：带语义的新字段先确认对端支持再发送；兼容代码带名称和删除日期，发布前清点一次；最低版本常量旁写明每次抬高的原因。Kiteline 现有的少数兼容点（`packages/server/src/store.ts` 里的一次表迁移、浏览器本地偏好的读取、Service Worker 与页面之间容忍相差一个版本）也可以打上这样的标记。

- **CLI 表面基线与文档锚点测试。** 4.2 已述：把命令、选项和默认值提交成基线，改动必须显式更新。同一类的还有文档锚点。网页有三处链接到用户指南的标题（`packages/web/src/auth.tsx`、`packages/web/src/cli/commands.ts`、`packages/web/src/devices/uninstall-instructions.tsx`），`AGENTS.md` 要求改标题时同步这些链接，现在只靠人记；一个几十行的测试就能检查这些锚点对应的标题存在，并比较中英文两份指南的标题数。
- **把考虑过又没有采用的方案写在取舍旁边。** `docs/design/` 里没有记录被否决方案的地方。Emdash 和 Synara 用 ADR，其中不少带着“已被取代”的标注（Emdash 的 8 份里有 3 份）；Kiteline 的文档规则是每个事实只写一次，更合适的做法是在设计文档相应的取舍旁各加一句“考虑过 X，因为 Y 没有采用”。值得先写的是各项目反复付出代价的三处：跨版本兼容（本节第一条）、靠改写各家 agent 的 hook 配置取得状态（4.4 的状态上报、4.6 的打断之后）、写操作的离线队列。最后一项的证据来自 Emdash：它建了一整套持久的操作队列，后来在 ADR 0006 里整体拆除，换成“失败就报错的普通调用，加上只给删除用的墓碑”，这与 Kiteline 的“结果未确认”语义是同一个方向。
- **超时必须由执行端确认取消**（Ovis，提交 `0321c9e`）。只有执行端回复已取消，才能报“未发送”，否则只能报“结果未确认”。可以据此审计 Kiteline 的 send 路径在超时后是否可能延迟生效。Traycer 和 cmux 采用同样的区分：cmux 把“过载，没有执行，可以重试”和“超时，可能已经开始”作为两种不同的错误返回。
- **用差分测试验证恢复。** 4.3 的实验说明，恢复类逻辑要以“恢复后与连续处理等价”为标准，枚举切分位置比较最终状态，不能只检查中间产物。这个办法也适用于现有的检查点与尾段。Zeron 对解析器做逐切分点的测试；cmux 为它的浏览器命令维护 160 个差分用例。
- **先证明新测试在修复之前会失败。** Zeron、T3 Code、Synara 和 Traycer 各自独立形成了这条要求：回归测试要先在旧代码上跑出失败，再在修复后通过，记录写进 PR。零成本，可以写进 PR 说明的要求。同一类的还有“测量报告写清范围”：Zeron 和 MonoCode 的性能文档都明确写出一组数字不能说明什么。
- **用浏览器测试覆盖手机布局和连接状态**（HAPI `web/e2e-fixtures/`、`e2e/`；Paseo `packages/app/e2e/browser/`）。Kiteline 没有 Playwright，界面靠人工检查。HAPI 把单个组件挂在独立页面上，在手机视口（412×915）下做几何断言：`scrollWidth === clientWidth`、元素右边缘不超出视口。Paseo 的写法补上了连接和焦点：每个测试起一个隔离的守护进程；覆写 `document.visibilityState` 和 `hasFocus` 并派发事件来模拟后台与失焦，因为无头浏览器不会真的失焦；从程序一侧断言，例如在终端里读 `stty size`。同一套夹具可以承担 bb 的“渲染不变量”测试（`docs/render-invariants.md`：空闲 10 秒不渲染、打字时撰写框以外不渲染，断言的是不变量而不是次数和耗时）。夹具的维护是主要代价，首版限定两三个用例：手机宽度无横向滚动、回到前台后的连接探测（4.7）、输入先拿回尺寸（4.7）。Chromium 97 难以在 Playwright 里固定版本，那部分仍需人工。
- **可构造状态的测试与截图。** Tern（stencil.so）的测试工具能直接构造“重连中”“高延迟”“远端输出暂停”等状态再截图对比；Ovis 的在线演示是同一份客户端构建加一个替换 `fetch` 和 `WebSocket` 的假传输层（`site/demo/transport.ts`），同时用于回归测试；Orca 把 113 个请求时序场景（迟到结果、卸载后重挂等）录成黄金文件，每次从当前代码重新生成并比对（`mobile/rpc-foundation/pilot-scenarios.json`）。Kiteline 的断线、记录不可用、历史缺口、迟到结果归原目标等状态很多，值得有类似手段。
- **启动包的体积预算。** bb 只统计入口文件和它静态导入的闭包，预算写在一个 JSON 里，每次放宽都按日期记下原因（`apps/app/bundle-budget.json`）。Kiteline 的 CI 已经构建网页，加一个脚本和一个 JSON 即可，守的是手机上第一次打开的速度。
- **测试里不用进程号判断进程是否存活。** bb 用一个脚本在 CI 里禁止测试中的 `kill(pid, 0)`、读 `/proc/<pid>` 和向记住的进程号发信号（`scripts/check-test-process-identity.mjs`）。Kiteline 的测试里有大约 7 处用 `kill(pid, 0)` 断言进程已经退出（`packages/agent/test/` 下的 `pty-bridge.test.ts`、`remote-tty.test.ts`、`terminal.test.ts`、`tasks.test.ts`）。主要的风险不在进程号被复用，而在进程已经退出、父进程还没有回收的那一小段时间里，`kill(pid, 0)` 仍然成功（源码推导，没有运行测试验证）。`terminal.test.ts` 里已有一处比较进程启动时间的写法，可以作为改写的样板。
- **输入协议语料**（herdr `tests/fixtures/keyboard_protocol_corpus.tsv`）。用表格列出各种键盘协议下字节与按键语义的对照，表格驱动测试。可用于手机快捷键栏和 Android 输入的回归。
- **补丁与依赖的台账**（herdr `vendor/*.patches.md`）。每个 vendored 补丁写明原因、上游讨论、基线 commit、涉及文件、验证命令和移除条件；CI 检查补丁已登记，并能在 vendored 树上反向应用。cmux 的 fork 台账还记录产物的校验和与合并时要注意的冲突（`docs/ghostty-fork.md`）；bb 有一张“为什么固定在这个版本”的依赖表。可用于 `native/tmux/series` 和 `release/inputs.json`。
- **把“server 能看到什么”写清楚**（Ovis `docs/relay.md` 的 Trust model）。Kiteline 的 server 不保存终端和文件内容，但转发时能看到它们。设计文档里目前没有讲信任模型的章节，可以按“能看到什么、不能做什么、谁是信任根”补一节。Synara 的写法值得借鉴：分开列出“保证什么”和“不保证什么”（`docs/adr/0011`）。同样的写法适用于 `KITELINE_SESSION_ID`、`--if-input` 这类防误操作的机制：文档要写明它不是什么。
- **读配置文件前先检查**（CloudCLI `server/modules/websocket/services/shell-websocket.service.ts` 的 `readRegularConfigFile`）。读之前确认是普通文件且大小在上限内，防止仓库里的符号链接指向 FIFO 或 `/dev/zero`；写配置用临时文件加改名。Paseo 多防了一层：用非阻塞方式打开，文件系统操作限制并发并设期限，防止一个挂起的挂载点占满线程池（`paseo-config-file.ts`）。agent 读工作区内任何配置时都适用。
- **限额文档写清到达上限后的行为**（Tern（stencil.so））。每个上限列出数值和触发后发生什么。可以对照检查 `docs/guide/reference.md` 的“限额”是否每项都写了。Zeron 的事故记录补了两点：界面上“连接中断”的阈值要从传输层的预算推出来（它出过界面 4 秒报中断、传输层却允许 35 秒的不一致）；“对方离线”和“我这边断了”要用不同的文案。
- **两处值得先审计的地方。** Paradev 的终端守护进程出过一个“活着但不读”的订阅者让所有终端停住的问题，之后给背压的暂停设了 30 秒上限；它的隧道客户端出过重连循环里一个异步步骤永远挂起、重连就此停止的问题，之后给每个步骤加了超时和看门狗。Kiteline 对应的两处是：recorder 活着但卡住时，tmux 读 PTY 的暂停有没有时间上限；agent 控制连接的重连路径上，每个等待有没有期限。这两处都没有核实。

## 6. 建议的分批

收益、首次成本和长期维护代价都是按各节列出的范围做的工程判断，分高、中高、中、低到中、低几档，写成两档之间的表示取决于做到哪一步；它们不是实测的工期。分组按“动手之前还缺什么”划分；组内大致按收益与长期代价之比排列，相关的事项放在一起。

**代价很低，可以直接做的。** 改动限于文档、网页或单个模块，不新增协议面，或只新增一个只读的输出。

| 序  | 建议                                                                                                 | 章节      | 收益   | 首次成本 | 长期维护代价                             |
| --- | ---------------------------------------------------------------------------------------------------- | --------- | ------ | -------- | ---------------------------------------- |
| 1   | agent 指南与 skill 桩，只打印、不做安装器；指南包含验证前端改动的注意事项                            | 4.2、4.10 | 高     | 低       | 低；命令名和主题名成为长期接口           |
| 2   | CLI 表面基线测试、文档锚点测试                                                                       | 4.2、5    | 中高   | 低到中   | 低；改 CLI 时多一步更新基线              |
| 3   | 本机 `terminal new`、`terminal list` 补 `--json`，两套 CLI 能列出快捷方式；`doctor` 有机器可读的输出 | 4.2       | 中高   | 低       | 低；复用远程 CLI 已有的输出结构          |
| 4   | 系统通知改按焦点判断；按类别开关；“下一个需要处理的终端”；按工作区定时静音                           | 4.6       | 中高   | 低       | 低；只有浏览器本地的偏好                 |
| 5   | 登记已有的 worktree：分支行“添加为工作区”和 `workspace add`                                          | 4.1       | 中高   | 低       | 低；一个本机命令                         |
| 6   | 有会话在工作时，切分支等操作先提醒                                                                   | 4.5       | 中高   | 低       | 低；不改协议                             |
| 7   | “加入撰写框”：diff 行意见、引用到撰写、插入路径共用一个入口                                          | 4.5、4.7  | 中高   | 低       | 低；一个格式模块                         |
| 8   | 定时任务不继承终端身份                                                                               | 4.4       | 中     | 低       | 低                                       |
| 9   | `wait` 遇到会话已结束：改正文档和帮助文本里的处理建议                                                | 4.4       | 中     | 低       | 无                                       |
| 10  | 事件循环卡顿日志、`doctor` 多一行；禁止热路径新增同步调用的 lint                                     | 4.11      | 中高   | 低       | 低；日志格式不作承诺                     |
| 11  | 文件监听的目录数设上限，超限退回定时刷新                                                             | 4.11      | 中     | 低       | 低；多一项限额                           |
| 12  | 清洗报告文本里的方向控制字符，给 OSC 9 和 777 的文本设长度上限                                       | 4.6       | 低到中 | 低       | 低                                       |
| 13  | 慢显示超限后自动以当前屏幕重连一次                                                                   | 4.7       | 中     | 低       | 低                                       |
| 14  | 手机上少量固定按键、长按备选、粘贴回退                                                               | 4.7       | 中     | 低       | 低                                       |
| 15  | `kiteline-agent service print`；用户级服务的文档                                                     | 4.11      | 中     | 低       | 低到中；三种服务管理器的模板要与示例同步 |
| 16  | diff 忽略空白的开关；`doctor` 检查磁盘剩余                                                           | 4.5、4.11 | 低到中 | 低       | 低                                       |
| 17  | 测试不用进程号判断存活；启动包体积预算；PR 说明的两条要求；取舍旁写明没有采用的方案                  | 5         | 低到中 | 低       | 低                                       |

**改动不大，但要先实测或验证的。**

| 序  | 建议                                                            | 章节 | 收益   | 首次成本 | 长期维护代价               | 先确认什么                                                          |
| --- | --------------------------------------------------------------- | ---- | ------ | -------- | -------------------------- | ------------------------------------------------------------------- |
| 18  | 示例单元加 `OOMPolicy=continue`，调高会话进程的 `oom_score_adj` | 4.11 | 中高   | 低       | 低                         | 在真实的 systemd 上复现 OOM 后的行为                                |
| 19  | 事件连接：回到前台探测、建立超时、退避                          | 4.7  | 中高   | 低到中   | 低；不改协议               | 探测期限在手机上的合适取值                                          |
| 20  | 心跳和截止时间改用单调时钟，加休眠恢复检测                      | 4.7  | 低到中 | 低       | 低                         | 判定“刚从休眠恢复”的阈值                                            |
| 21  | 会话列表显示前台程序；只在前台有程序时确认结束                  | 4.6  | 中     | 低       | 低；一个尽力而为的可选字段 | 主要 agent 程序实际显示成什么。它是第 44 项和终端模式自动重置的前提 |
| 22  | “重置终端模式”菜单项                                            | 4.6  | 中     | 低       | 低；一个新的 RPC           | macOS 和 Windows 上能否写 pane 的 tty                               |
| 23  | 粘贴与回车之间是否要等                                          | 4.4  | 中     | 低       | 低到中                     | 真实 TUI 在工作中收到“粘贴加回车”的行为                             |
| 24  | 让 hook 的失败看得见                                            | 4.5  | 中     | 低到中   | 低到中                     | Git 2.23 和当前版本上的事件内容                                     |
| 25  | 终端颜色查询的应答；emoji 宽度                                  | 4.12 | 低到中 | 低       | 低                         | 发布包自带的 tmux 上的表现                                          |

**要先定契约或先做原型的。**

| 序  | 建议                                                                                                   | 章节 | 收益           | 首次成本   | 长期维护代价                                                 |
| --- | ------------------------------------------------------------------------------------------------------ | ---- | -------------- | ---------- | ------------------------------------------------------------ |
| 26  | 会话创建与结束的契约：`--command`、调用方指定 `--id`、等待返回“已结束”，三项共用一张“最近结束的会话”表 | 4.4  | 中高           | 中         | 低到中；等待的结果多一个取值                                 |
| 27  | 通知命令 `kiteline-agent notify`，以及 hook 里直接写 OSC 7501 的指南配方                               | 4.4  | 中             | 低         | 低                                                           |
| 28  | 发送守卫与“发送后等待状态”；`terminal new` 等待就绪                                                    | 4.4  | 中高           | 中         | 中；守卫的检查范围和拒绝原因是公共契约                       |
| 29  | 附件的落点与清理；终端接收粘贴和拖入的图片                                                             | 4.7  | 中高           | 中         | 低到中；一个新的落点和清理器                                 |
| 30  | 看过的完成和出错不再计入提醒数；有焦点的页面正在显示该终端时才不弹通知                                 | 4.6  | 中             | 低到中     | 低；状态摘要多一个字段，页面与 Service Worker 之间多一种消息 |
| 31  | 通用的工作区状态条目                                                                                   | 4.5  | 中             | 中         | 低；不随外部服务变化                                         |
| 32  | 解析器不空闲时的画面恢复，先用差分测试验证关键反例                                                     | 4.3  | 中高，频率未知 | 待原型确认 | 中到高；依赖解析器内部状态                                   |

**各自成型、分别评估的中等功能。**

| 序  | 建议                                                                 | 章节      | 收益 | 首次成本         | 长期维护代价                                       |
| --- | -------------------------------------------------------------------- | --------- | ---- | ---------------- | -------------------------------------------------- |
| 33  | worktree 创建并登记，创建后可选用快捷方式开会话                      | 4.1       | 高   | 中               | 低到中；一个可配置的根目录和归属记录               |
| 34  | 分支对比与默认基准                                                   | 4.5       | 高   | 中               | 低到中；几个新的只读方法，基准的顺序写进设计文档   |
| 35  | 发布分支                                                             | 4.5       | 中高 | 低               | 低；要先修改 Git 设计文档里关于推送目标的约定      |
| 36  | 从 PR 编号创建 worktree                                              | 4.1       | 中   | 低，依赖第 33 项 | 低；fetch 多一种 refspec 形状，只依赖两种 ref 命名 |
| 37  | 端口候选标出所属会话，只做 Linux                                     | 4.10      | 中   | 低到中           | 低                                                 |
| 38  | 每会话的调用 token；拒绝发给自己、“由某会话创建”、“人优先”的输入计数 | 4.4       | 中   | 低到中           | 低到中；一个永久的环境变量名                       |
| 39  | 跨会话等待；长占用请求单独计名额                                     | 4.4、4.11 | 中   | 中               | 中                                                 |
| 40  | 收件箱（合并的列表）                                                 | 4.6       | 中   | 中               | 低                                                 |
| 41  | 浏览器测试夹具，首版两三个用例                                       | 5         | 中高 | 中               | 中；夹具要随界面更新                               |
| 42  | 终端路径链接改进，先做存在性校验                                     | 4.8       | 中   | 中               | 中；启发式规则要有用例表                           |
| 43  | OSC 133 命令计时，只做计时并显示结果                                 | 4.6       | 中   | 中               | 低到中；取决于写成通知还是状态记录                 |
| 44  | 程序异常退出后的状态清理，依赖第 21 项，只做 Linux                   | 4.6       | 中   | 中               | 中；误判会清掉仍在工作的程序的状态                 |
| 45  | 结束会话时回收残留进程；会话内存占用视图                             | 4.11      | 中   | 中               | 中；误杀是主要风险                                 |

**需要单独立项评估的。**

| 序  | 建议                                                                                                       | 章节                 | 为什么单独立项                                                   |
| --- | ---------------------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------- |
| 46  | worktree 删除                                                                                              | 4.1                  | 不可恢复；八条必备规则各对应一类数据丢失，其他项目在这里事故最多 |
| 47  | worktree 合并回主干；`.worktreeinclude`；仓库内的 setup 脚本                                               | 4.1                  | 涉及两个工作区的状态，或运行他人提交的命令                       |
| 48  | 经 IPC 的状态上报；后台的长任务包装                                                                        | 4.4                  | child 记录的等待、提醒和清除语义，以及带外报告的定序要先设计     |
| 49  | 限速、深度、审计；只读的 CLI 凭据                                                                          | 4.4                  | 依赖第 38 项；只读凭据要给每个方法登记访问类别                   |
| 50  | 断线后按位置续传输出                                                                                       | 4.7                  | 要另设缓冲和位置记账，首次成本和维护代价都高                     |
| 51  | 每个预览服务一个独立 origin                                                                                | 4.10                 | 要通配域名、证书和新的认证交换；是去掉同源风险的唯一办法         |
| 52  | `kiteline-agent open`，以及给另一个会话留草稿                                                              | 4.9                  | 新的请求方向，`--wait` 的生命周期要定义                          |
| 53  | 可见期间的周期心跳；跨设备的通知去重；完成通知稍等再发                                                     | 4.7、4.6             | 前者是协议改动，后两者要先在真机和真实程序上实测                 |
| 54  | 定时任务前置检查；Android 系统分享；可编辑按键栏与按键宏、断线草稿；OSC 9;4 后备与命令文本识别；设备防休眠 | 4.12、4.7、4.6、4.11 | 各自带来新的数据模型、常驻组件或平台差异                         |
| 55  | 4.12 的其余事项                                                                                            | 4.12                 | 各自按该节的说明评估                                             |

没有列入的小项彼此独立，各自按所在小节的说明评估：只从按键栏唤起键盘、应用图标计数、多端提示、BEL、“推迟这一条”、打断之后显示状态的年龄和手动清除、撤销最近一次提交、提交消息生成、工作区旁显示分支、退出码 3 的诊断里给出核查命令、诊断报告。第 5 节的其余做法（兼容标记、超时由执行端确认取消、用差分测试验证恢复、可构造状态的测试、输入协议语料、补丁台账、信任模型一节、读配置文件前先检查、限额文档、两处审计）都是文档或测试纪律，随相关改动顺带做。

## 7. 未验证的事项

这些靠读源码和隔离环境里的实验确认不了，动手前值得先实测。

**真实的 agent 程序。**

- **OSC 7501 支持矩阵**来自 Orca 的测试，Kiteline 没有复核。第 3 节关于 OpenCode 2.2.6 发送 OSC 7501、以 idle 结束回合的说法未经证实。各程序当前版本的上报内容，以及它们用什么状态结束回合，需要在 Kiteline 会话里逐个实测。
- **打断与连续回合。** Claude Code、Codex 被 Esc 打断之后是否改报 idle；一个回合结束后紧接着开始下一个回合时，是否会先报 done 再马上转 working（决定 4.6 的“完成通知稍等再发”有没有必要）；子代理的审批以根记录还是 child 记录上报（决定 4.4 发送守卫的检查范围）。
- **粘贴与回车。** 这些程序在工作中、于同一次读取里收到“粘贴结束标记加回车”时，是提交、并入草稿还是丢弃。4.4 的实验只确定了字节到达的形态。Windows 上经 ConPTY 的时序也没有覆盖。
- **hook 能否写控制终端。** 依据是 Synara 的 hook 脚本这样写了；在 Kiteline 会话里、在 Claude Code 和 Codex 之外的程序上是否成功，没有实测。
- **OSC 9;4。** 各程序在 Kiteline 会话里是否发送；Claude Code 在上报 OSC 7501 之后是否还发；ConEmu 和 iTerm2 之外的终端对状态 2 和 4 的解释是否不同。
- **前台程序名。** Claude Code、Codex 在 `#{pane_current_command}` 里实际显示成什么。
- **屏幕与光标。** 它们运行时是否在主屏且光标可见，决定 4.12 的预测回显对它们有没有用。
- **配色。** tmux 把前景色答成黑色，对这些程序的配色有没有可见的影响。
- **Claude Code、Codex 是否把粘贴的图片路径识别为附件。** 依据只有 Orca 的源码注释。
- **Claude Code 和 Codex 的登录链接是否用 OSC 8 输出。** 是的话在 Kiteline 里现在就能打开，4.8 的 URL 拼接对它们的必要性下降。
- **会话结束后实际残留多少进程**，要在带 MCP server 和后台开发服务的真实会话上看。

**Kiteline 自己的构建与全链路。**

- **4.3 在真实环境里的表现。** 实验只覆盖 recorder 的 `Model`。浏览器里的 xterm.js、真实 tmux 和各平台上的恢复行为没有验证；DCS、APC 等其他字符串序列和超限前缀也没有覆盖。
- **发布包自带的 tmux。** 泄漏的终端模式、颜色查询的应答、emoji 宽度、粘贴与回车的时序，都是在没有打 Kiteline 补丁的系统 tmux 3.4 上做的；发布包里的 tmux 是另一个构建，要复测。
- **有远程 TTY 客户端附着时**，tmux 按哪个客户端的颜色应答颜色查询；`window-style` 对远程附着外观的实际影响。
- **会话结束的瞬间，调用方经 IPC 端到端拿到的是 `recording_unavailable` 还是 `not_found`。** 实验只到 `Model` 一层。
- **新增的固定按键经现有按键通道编码后的实际字节**，只读了代码。
- **定时任务环境的 `PATH` 里有没有 `kiteline-agent`**，关系到“任务到期后自己暂停”的配方。
- **recorder 活着但卡住时，tmux 读 PTY 的暂停有没有时间上限**；agent 控制连接的重连路径上每个等待有没有期限。
- **测试里用进程号断言已退出的那几处会不会偶发失败**，只是源码推导，没有运行。

**Git。**

- **Git 2.23 上的实际行为。** 4.1 和 4.5 关于各选项在 2.23 上可用与否的结论来自 v2.23.0 的文档、源码和发布说明，没有在 2.23 的可执行文件上运行。包括 `rev-parse --end-of-options` 的失败方式、`merge-base --`、`diff --name-status -M -z`、`ls-files --others --exclude-standard -z`、`worktree add --no-track`、`update-ref -d` 带旧值、trace2 事件里的 hook 字段。
- **`git patch-id --stable` 在不同版本之间对同一份 diff 的结果是否一致。**
- **Bitbucket 等其他 forge 上 PR 的只读 ref。**

**操作系统与平台。**

- **真实 systemd 上的 OOM 行为。** 4.11 的结论是从 systemd 和内核文档推导的；systemd-oomd 对这个单元的策略也没有查。
- **Windows。** pane 经 ConPTY 桥运行原生进程，`#{pane_current_command}` 从源码推导是桥进程本身，前台程序、状态清理和端口归属都受影响；写 pane 的 tty 能否到达、终端模式会不会泄漏；worktree 的路径长度、保留名、只读目录和 junction；PowerShell 在会话里收到 Ctrl+V 时粘贴的是哪里的剪贴板。
- **macOS。** 写 pane 的 tty、端口归属的可行办法。
- **Linux 上服务用户能否用 `systemd-inhibit` 阻止休眠**；用户级服务下的运行目录和 linger 的实际表现；普通用户能否读到系统单元的日志。
- **sbx** 能否持久化 agent 数据目录、能否长驻 agent 进程。

**手机与浏览器。**

- **连接与通知。** 4.7 关于隐藏页面的结论是源码推导。隐藏页面的定时器节流、页面冻结的时机、Android Chrome 对后台 WebSocket 的处理、失效连接要多久才被发现、探测期限的合适取值，都要在真机上看。
- **`WindowClient.focused` 在 Android Chrome 和已安装的 PWA 里的取值**；Service Worker 里的延迟会不会被冻结。
- **iOS 上拼音输入的迟到字符。** bb 修过一个 xterm.js 丢弃这类输入的问题；Kiteline 用的版本更新，上游是否已经修复没有核实。
- **关闭回显时手机输入法是否仍然学习输入的字符。**
- **PDF 预览。** 浏览器对固定为 `application/pdf` 的 Blob 是否还会嗅探内容；PDF 查看器不可用（设为下载、手机上的 iframe）时的行为。
- **给工作台加内容安全策略对 HTML 预览的影响**，是按 HTML 标准推导的。
- **Android 系统分享。** Chromium 97 和 Android Chrome 对 `share_target` 的支持情况；分享的请求由 Service Worker 接住之前，登录状态如何处理。
- **能否从终端模型里可靠截取 OSC 133 的 B 与 C 之间的命令文本。**

**其他项目。**

- **闭源的三个产品**（两个 Tern 和 super.engineering）的机制描述无法对照实现。
- **Paseo 删除 `chat` 和 `loop` 的原因**，CHANGELOG 只记了删除。
- **第三方 skill 安装工具对仓库目录的约定**；VS Code 远程链接的确切格式；Emdash 关于“粘贴结束标记后同一次写入里还有字节时，Claude Code 会丢弃粘贴内容”的观察。
