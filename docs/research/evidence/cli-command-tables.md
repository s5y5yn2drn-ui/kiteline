# 两套命令表的收敛情况

这份记录是报告 3.4 和 X8 的量测依据，基线 `6016587`（0.5.0）。本机 CLI 指 `kiteline-agent`（经本机 IPC 找设备端 agent），远程 CLI 指 `kiteline`（经 server）。每条数据标了来源：实测（运行了命令或从文件里数出来）、源码（读代码或文档）、推断（没有运行）。

## 量法

- 行数用 `wc -l`；命令和选项从源码里列出，再用构建产物的 `--help` 核对：`node packages/cli/dist/main.js <命令> --help` 和 `node packages/agent/dist/main.js <命令> --help`，不启动 server 和设备端 agent，`HOME`、`KITELINE_CLI_HOME`、`KITELINE_AGENT_HOME` 指向临时目录。
- 提交数取自完整历史，窗口是基线提交之前的 30 天（`--since=2026-11-06T03:00:06Z`）。远程一侧的路径是 `packages/cli`；本机一侧是 `packages/agent/src/cli`、`packages/agent/src/main.ts` 和 `packages/agent/test/terminal-cli.test.ts`。
- “出现次数”是在 `docs/guide/cli.en.md` 加 `reference.en.md`（指南）、`docs/design/`（设计文档）、`packages/cli/test`（远程测试）和 `packages/agent/test/terminal-cli.test.ts`（本机测试）里按关键字数的。

## 规模（实测）

- 远程 CLI（`packages/cli/src`）：10 个文件，1,533 行；测试 `packages/cli/test/*.ts` 2,032 行（54 条测试），另有 20 行支持代码。
- 本机 CLI：`packages/agent/src/cli` 703 行（`terminal.ts` 170、`tasks.ts` 403、`bind.ts` 100、`doctor.ts` 30）；分发在 `packages/agent/src/main.ts`（176 行，其中约 105 行是 CLI 的分发和错误映射）；`install/commands.ts` 564 行里约 30 行是参数解析。测试：`packages/agent/test/terminal-cli.test.ts` 570 行（13 条），`main.test.ts` 118 行（5 条），`tasks.test.ts` 里定时任务和 `doctor` 的 CLI 测试约 577 行（按测试声明划的范围，推断）。
- 本机的终端命令导入的是远程 CLI 的编译产物：`packages/agent/src/cli/terminal.ts:11-15` 导入 `../../../cli/dist/options.js` 和 `terminal-observe.js`，`packages/agent/tsconfig.json` 引用 `../cli`，打包时把 `cli/dist` 拷到 agent 旁边（`scripts/package.mjs:395`）。这个构建顺序上的耦合只写在一条代码注释里（`terminal.ts:10`）。

## 命令清单

| 命令                                                                                                                                                              | 本机                                                       | 远程                                                                           | 选项是否相同                                                                 | 输出                                                                                                                         | 实现位置                                                                                                               | 源码行（约） |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------ |
| `--help`、`--version`                                                                                                                                             | 有                                                         | 有                                                                             | 相同                                                                         | 文本                                                                                                                         | 本机 `main.ts:132-143`；远程 `options.ts:341,375`、`main.ts:26-27`                                                     | 无           |
| `workspace list`                                                                                                                                                  | 有                                                         | 没有（远程用 `targets`）                                                       | 无                                                                           | 本机是制表符分隔的文本，不接受 `--json`（实测）                                                                              | `agent/src/cli/terminal.ts:37-47,137-140`                                                                              | 15           |
| `targets`                                                                                                                                                         | 没有                                                       | 有                                                                             | 无                                                                           | 文本或 JSON                                                                                                                  | `cli/src/main.ts:110-133`                                                                                              | 24           |
| `inspect`                                                                                                                                                         | 没有                                                       | 有                                                                             | 无                                                                           | 文本或 JSON                                                                                                                  | `cli/src/main.ts:138-163`                                                                                              | 26           |
| `terminal list`                                                                                                                                                   | 有                                                         | 有                                                                             | 本机的 `--workspace` 可省（列全部工作区）；远程必须给 `--device --workspace` | 本机是制表符分隔的 `id、workspace、state、name`，不接受 `--json`；远程是两个空格分隔的 `id、name、state、webStatus…` 或 JSON | 本机 `terminal.ts:54-63,142-148`；远程 `cli/src/terminal.ts:10-14`、`output.ts:15-25`                                  | 16 / 10      |
| `terminal new`（本机）、`terminal create`（远程）                                                                                                                 | `new`                                                      | `create`                                                                       | 本机只有 `--workspace --shortcut`；远程多 `--device` 和 `--name`             | 本机只输出 ID；远程输出会话行或 JSON                                                                                         | 本机 `terminal.ts:64-81,150-156`；远程 `cli/src/terminal.ts:16-17`、`options.ts:73,419-425`                            | 25 / 10      |
| `terminal end SESSION_ID`                                                                                                                                         | 有                                                         | 没有                                                                           | 位置参数                                                                     | 本机成功时无输出，没有 JSON                                                                                                  | `terminal.ts:83-90,158-159`                                                                                            | 10           |
| `terminal snapshot`                                                                                                                                               | 有                                                         | 有                                                                             | 共用解析器；本机拒绝 `--device`，另从环境变量取默认值                        | 共用                                                                                                                         | 共用 `cli/src/options.ts:75,426-432`、`terminal-observe.ts:80-81`；本机的目标解析在 `agent/src/cli/terminal.ts:92-127` | 共用         |
| `terminal send`                                                                                                                                                   | 有                                                         | 有                                                                             | 共用；本机必须显式给 `--session`                                             | 共用                                                                                                                         | `options.ts:76-79,227-249`；`terminal-observe.ts:82-89`                                                                | 共用         |
| `terminal wait`（quiet、change、state、contains）                                                                                                                 | 有                                                         | 有                                                                             | 共用                                                                         | 共用                                                                                                                         | `options.ts:80-93,251-322`；`terminal-observe.ts:19-111`                                                               | 共用         |
| `terminal resize`                                                                                                                                                 | 没有（不在本机 IPC 的白名单里）                            | 有                                                                             | 无                                                                           | 文本或 JSON                                                                                                                  | `cli/src/terminal.ts:30-35`、`options.ts:324-333`                                                                      | 20           |
| `terminal recover`                                                                                                                                                | 没有                                                       | 有                                                                             | 无                                                                           | 文本或 JSON                                                                                                                  | `cli/src/terminal.ts:36-43`                                                                                            | 8            |
| `terminal attach`                                                                                                                                                 | 没有（有意去掉，见 `agent/test/terminal-cli.test.ts:137`） | 有                                                                             | 无                                                                           | TTY，没有 JSON                                                                                                               | `cli/src/attach.ts`                                                                                                    | 170          |
| `files download`、`files upload`                                                                                                                                  | 没有                                                       | 有                                                                             | 无                                                                           | 文本或 JSON                                                                                                                  | `cli/src/files.ts`                                                                                                     | 128          |
| `web url [--path]`                                                                                                                                                | 没有                                                       | 有                                                                             | 无                                                                           | 文本或 JSON                                                                                                                  | `cli/src/terminal.ts:47-67`                                                                                            | 21           |
| `auth login`、`status`、`logout`                                                                                                                                  | 没有                                                       | 有                                                                             | 无                                                                           | 文本或 JSON                                                                                                                  | `cli/src/main.ts:44-108`、`config.ts`                                                                                  | 65 加 117    |
| `schedule` 的 14 条子命令（`list`、`show`、`create`、`update`、`preview`、`run`、`pause`、`resume`、`acknowledge`、`runs`、`status`、`output`、`stop`、`delete`） | 有                                                         | 没有（指南写明远程 CLI 没有 Git 和定时任务的命令，`docs/guide/cli.en.md:149`） | 无                                                                           | 文本或 JSON（`{outcome,result}`）                                                                                            | `agent/src/cli/tasks.ts`                                                                                               | 403          |
| `bind`、`doctor`、`check`、`run`、`install`、`upgrade`、`uninstall`                                                                                               | 有                                                         | 没有                                                                           | 无                                                                           | 文本                                                                                                                         | `main.ts`、`cli/bind.ts`、`cli/doctor.ts`、`install/commands.ts:460-487`                                               | 130 加解析   |

远程的选项集合（`cli/src/options.ts:28-60`）有 31 个选项。本机的终端命令自己的只有 3 个（`--workspace`、`--shortcut`、位置参数 `SESSION_ID`），其余是共用的 `snapshot`、`send`、`wait` 的那一部分；`schedule` 另有自己的 15 个选项。

## 已经共用的（源码）

从提交 `1889cb4`（2026-11-14，“share local and remote terminal observation commands”）起，`snapshot`、`send`、`wait` 共用：参数解析、校验和每条命令的选项表（`options.ts`）；帮助文本（`options.ts:536-578` 把远程的帮助改写成本机的）；执行（`observeTerminalCommand`，`terminal-observe.ts:69-111`）；文本和 JSON 的输出（`output.ts`）。取值的解析在 `packages/shared/src/protocol`（`parseTerminal*`、`parseProgramStates`），错误的解释在 `shared/protocol/client`（`docs/design/architecture.md:41`）。

## 仍然重复或并行的（源码）

| 方面                   | 本机                                                                                                                                                           | 远程                                                 | 行数       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------- |
| 参数解析               | 6 处各自调用 `parseArgs`（`main.ts`、`bind.ts:30`、`install/commands.ts:465,471,482`、`terminal.ts:55,65,84,46`、`tasks.ts` 自己的包装），另加共用的 `parse()` | 一个表驱动的 `parse()`                               | 无         |
| 目标解析               | `parseLocalCommand` 从环境变量取默认值（`terminal.ts:94-127`）                                                                                                 | `.kiteline.json` 加 `target()`（`config.ts:95-117`） | 34 / 23    |
| 列表和建会话的输出     | 制表符分隔（`terminal.ts:137-156`）                                                                                                                            | `sessionLines`（`output.ts:15-25`）                  | 20 / 11    |
| 顶层的错误和退出码映射 | `main.ts:95-128`（终端）加 `main.ts:167-176`，`tasks.ts` 另有一套                                                                                              | `main.ts:165-186`                                    | 约 55 / 22 |
| 帮助文本               | 本机总览 `options.ts:558-577`（20 行），`tasks.ts:37-104`（68 行），`main.ts:7-15` 的用法                                                                      | `options.ts:477-534,586-624`（约 97 行）             | 无         |

提交（实测，完整历史，近 30 天）：动过远程一侧的 6 个，动过本机一侧的 5 个，合起来 7 个不同的提交，其中 4 个同时动了两边（`1889cb4`、`453301b`、`c2113ac`、`ce92bac`）。重复维护的一个例子：`453301b`（按状态等待）只改了一次共用的解析器，测试却在两边各加了一份（`agent/test/terminal-cli.test.ts` +50，`cli/test/access.test.ts` +35，`terminal-options.test.ts` +40）。

## 两边的不一致

有意的，并且有写下来的安全边界（源码）：

- 本机 IPC 只放行 `doctor`、`workspaces.list`、`sessions.end`、`sessions.list`、`create`、`snapshot`、`send`、`wait` 和定时任务的方法（`packages/agent/src/agent.ts:52-58,176-200`）。`docs/design/protocol.md:285` 写明它只开放本机的诊断、工作区和终端管理、定时任务，不是全部远程 RPC 的镜像；端点是权限 0600 的 socket 或每个用户一个的命名管道（`protocol.md:282`）。
- 本机的 `send` 有意要求显式给 `--session`（pane 环境里的 ID “不是凭据”，`options.ts:549-551`；`docs/guide/reference.en.md:84`）。
- 本机的 `attach` 是有意去掉的（测试 `agent/test/terminal-cli.test.ts:137`）。
- `resize` 和 `recover` 为什么只在远程，`end` 为什么只在本机，都没有写下理由；指南只陈述了“本机没有 `recover` 命令”（`docs/guide/cli.en.md:183`）。

看起来是偶然的，或者至少没有写下理由的（实测与源码）：

1. `new` 和 `create`：同一个 RPC（`sessions.create`），名字不同；本机没有 `--name`，尽管本机 IPC 原样转发 `sessions.create` 的参数。
2. 远程没有 `terminal end`：网页和本机都能结束会话，远程 CLI 不能。
3. `--json` 的覆盖：远程除 `attach` 外每条命令都有；本机只有 `snapshot`、`send`、`wait` 和 `schedule` 有。`terminal list --json` 和 `workspace list --json` 以 `invalid_argument: Unknown option '--json'` 失败（退出码 2）。
4. 列表的格式不同：一边是带工作区一列的制表符分隔，一边是带 webStatus 的两个空格分隔。
5. 重复的选项：远程拒绝 `--workspace a --workspace b`（“may only be specified once”，退出码 2）；本机的 `terminal list` 和 `new` 静默接受，取最后一个；本机的 `snapshot` 用的是共用解析器，会拒绝。
6. 错误的写法：远程是 `failed [code] message`；本机的终端命令是 `code: message (sessionId=…)`；未知的子命令，本机打印用法行，远程打印 `Unknown command: … Use --help.`。
7. 退出码：远程把所有非 API 的错误都记为 2，所以没有凭据时退出 2；本机在设备端 agent 没有运行（`connect ENOENT`）时退出 1，用法错误是 2。文档里退出码 1 的含义两边也不同。没有运行的 agent 时，`schedule list --json` 同时在标准输出打印 JSON 的失败、在标准错误打印一行文本（实测），终端命令只打印其中之一。
8. 帮助：`kiteline-agent workspace --help` 打印的是终端的总览，没有工作区自己的帮助；`kiteline-agent bind --help` 和 `doctor --help` 以退出码 1 结束，输出 “Unknown option” 或用法行（实测），而远程的每条命令以及 `schedule`、`terminal` 都有不联网的 `--help`；本机 `snapshot`、`send`、`wait` 的帮助里仍写着 “`recording_unavailable` requires remote kiteline terminal recover”，指向的是另一套 CLI。
9. agent 的源码跨包导入 `cli/dist`，见上面“规模”一节。

## 命令面里少用的命令和选项

出现次数依次是：指南 / 设计文档 / 远程测试 / 本机测试。

| 命令或选项                                              | 出现次数                                            | 去掉会失去什么                                                                                                                                       |
| ------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inspect`（等于筛选过的 `targets` 加 `terminal list`）  | 3 / 3 / 2 / 0；源码 26 行加帮助                     | 一次调用换成两次；没有别处拿不到的信息                                                                                                               |
| `wait --mode change --after`                            | 指南没有提到 `mode change` / 0 / 5 / 0              | 原始的增量等待。它也是 `--contains` 的基础（`terminal-observe.ts:105`），RPC 的模式要留着，能去的只是 CLI 上的入口                                   |
| `wait --contains`                                       | 5 / 0 / 12 / 3                                      | 客户端的轮询循环（`terminal-observe.ts:19-40`）；指南的例子用它（`cli.en.md:173-177`）                                                               |
| `wait --record-id`                                      | 1 / 0 / 4 / 0                                       | 只等某一条程序状态记录；多一个校验分支（`options.ts:291-303`）                                                                                       |
| `snapshot --if-changed JSON`                            | 2 / 0 / 5 / 1                                       | 有条件的快照（返回 `unchanged`），与 `wait --mode change` 重叠                                                                                       |
| `--attrs`                                               | 4 / 2 / 17 / 1                                      | 输出里的样式区间；测试面大（远程测试 17 处），另有元数据的渲染（`output.ts:66-71`）                                                                  |
| `send --paste` 与 `--text`                              | 1 / 0 / 1 / 0                                       | 括号粘贴的输入方式；代码很少                                                                                                                         |
| `send --if-input`                                       | 2 / 0 / 3 / 3                                       | 有条件的发送，属于安全模型（`docs/design/terminal.md`）                                                                                              |
| `wait` 的四种模式乘 `--tail`、`--attrs`、`--timeout-ms` | 帮助里 4 行用法（`options.ts:503-506`）加 26 行说明 | 四种模式让 `parseWait` 的校验分支成倍增加（`options.ts:264-322`，59 行）；`--state` 和 `--contains` 是 `terminal-observe.ts` 里的客户端循环（40 行） |
| `terminal resize`（远程）                               | 1 / 0 / 6 / 0                                       | 显式地调整共享的尺寸；网页和 `attach` 已经会调整                                                                                                     |
| `web url --path`                                        | 3 / 0 / 3 / 0                                       | 不检查文件是否存在的文件链接；10 行                                                                                                                  |

两张表里都没有历史遗留的名字或别名，只有本机一侧的 `-h` 是顶层帮助的别名（`main.ts:139`）。

网页不调用任何一套 CLI，只显示 `schedule`、`doctor`、`run` 的说明文字（`packages/web/src/i18n/en.ts:49,57,400-477`）；server 生成 `check` 和 `bind --if-unbound`（`packages/server/src/agent-installation.ts:43`）。终端命令的使用者因此只有照着指南做的人和 agent 程序（推断）。

## 合成一张表能删多少（推断）

现在分开的部分：本机的 `list`、`new`、`end`、`workspace` 的解析和输出（`agent/src/cli/terminal.ts`，170 行）；本机的帮助分支（`options.ts:536-578`，43 行）；两套顶层的错误和退出码映射；`schedule` 的表（`tasks.ts`，403 行，只在本机）；只在本机的 `bind`、`doctor`、安装。

按代码结构估计，一张带“本机、远程或两者”一栏、目标解析可以替换的表：

| 项                                                                                                               |    删 |                            加 | 净变化 |
| ---------------------------------------------------------------------------------------------------------------- | ----: | ----------------------------: | -----: |
| `parseLocalCommand` 里 `list`、`new`、`end`、`workspace` 的分支（`terminal.ts:36-91`）和本机的分发（`:131-160`） | 约 85 | 约 25（表项和环境变量的解析） |    −60 |
| 本机专有的帮助字符串（`options.ts:537-577`）改为由表生成                                                         | 约 40 |                         约 15 |    −25 |
| 两套终端命令的错误与退出码映射（`agent/main.ts:95-128`、`cli/main.ts:165-186`）合成一套                          | 约 35 |                          约 5 |    −30 |
| 列表和建会话的输出统一（`terminal.ts:137-156` 对 `output.ts:15-25`）                                             | 约 15 |                             0 |    −15 |

- 源码合计约少 100 到 150 行，是两套 CLI 约 2,400 行的 4% 到 6%。
- 测试：本机 `terminal-cli.test.ts` 里重复测共用解析的用例（`:36-136`、`:400-440`，约 140 行）可以改成每种传输各跑一遍的表驱动用例，约少 100 到 200 行。
- 帮助文本约少 40 行。
- 不受影响的：`schedule`（403 行源码加约 577 行测试，只在本机），`bind`、安装、`doctor`，以及只在远程的 `auth`、`files`、`attach`、`web url`。它们约占 CLI 代码的七成，在另一边没有对应物。
- 代价：表要多一个传输的维度和每种传输各自的目标语义；消掉上面那些不一致是用户看得见的行为变化；断言现有本机输出的测试和文档（`reference.en.md:84-93`，`cli.md` 和 `cli.en.md`）要跟着改；共用的表应当从 `packages/cli/src` 挪到 `packages/shared` 或一个内部模块，去掉 agent 对 `cli/dist` 的相对导入，多一道模块边界。

## 局限

- `tasks.test.ts` 里 CLI 测试的行范围是按测试声明估的。
- 出现次数是关键字计数，没有逐处核对语境。
- 行数的增删估计来自阅读代码，没有实际改过。
