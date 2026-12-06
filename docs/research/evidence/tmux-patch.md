# 打了补丁的 tmux：补丁、构建与升级的代价

这份记录是报告 3.5 里“打了补丁的 tmux”一项的量测依据，基线 `6016587`（0.5.0）。每条数据标了来源：实测（运行了命令，或从文件里数出来）、源码（直接读代码或文档）、推断（从代码推出，没有运行）、未核实（外部事实，没有独立确认）。

## 量法

```sh
wc -l native/tmux/* native/msys/* scripts/build-*-native.sh scripts/build-*-components.mjs \
  scripts/build-windows-msys.sh scripts/build-dev-native.mjs scripts/release-inputs.mjs .github/workflows/*.yml
grep -c '^@@' native/tmux/*.patch             # 每个补丁的改动处数
# 上游的发行包（公开下载）
for v in 3.4 3.5a 3.6b 3.7c 3.8; do
  curl -sSfL -o tmux-$v.tar.gz https://github.com/tmux/tmux/releases/download/$v/tmux-$v.tar.gz
done
sha256sum tmux-3.4.tar.gz                      # 与 release/inputs.json 里的 tmux.sha256 相同
# 每个补丁单独试套到每个发行版上
sh scripts/audit/patch-dry-run.sh <解开的 tmux 源码目录> "$KITELINE_REPO/native/tmux"
# 打补丁的和不打补丁的 3.4 各编一份（动态链接的开发式构建，4 核，make -j2）
./configure --quiet --disable-sixel && make -s -j2
# 用 Kiteline 的参数对照两者的控制模式客户端；conf 里是一行 set -g program-status on
tmux -S sock -f conf -u -C new-session -f flow-control -s k -x 80 -y 24
```

## 补丁清单（实测）

| 文件                                     | 行数 | 改动处 | 增 / 删  | 动到的 tmux 3.4 源文件和函数                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 平台                                                                   |
| ---------------------------------------- | ---: | -----: | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `native/tmux/series`                     |    3 |     无 | 无       | 顺序：`paste.patch`、`flow-control.patch`、`program-status-query.patch`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 全部                                                                   |
| `native/tmux/flow-control.patch`         |  232 |     19 | +66 / −6 | `control.c`：`control_add_pane`、新增的 `control_window_blocked`、`control_check_age`；`server-client.c`：`server_client_set_session`、`server_client_loop`（两处）、`server_client_check_pane_buffer`（三处）、`server_client_control_flags`、`server_client_get_flags`；`window.c`：`window_pane_destroy_ready`、`window_pane_error_callback`、`window_pane_set_event`（加了 `bufferevent_set_max_single_read(…,16384)`，依赖 libevent 的这个接口）；`spawn.c`：`spawn_pane`；`resize.c`：`resize_window`；`tmux.h`：`PANE_FLOWCONTROL 0x4000`、`PANE_READEOF 0x8000`、`CLIENT_CONTROL_FLOW 0x2000000000ULL` 和一个函数原型 | 全部                                                                   |
| `native/tmux/paste.patch`                |   20 |      2 | +2 / −2  | `cmd-paste-buffer.c` 的 `cmd_paste_buffer_exec`：是否加括号粘贴标记改看 `wp->base.mode`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 全部                                                                   |
| `native/tmux/program-status-query.patch` |   35 |      2 | +14 / −0 | `input.c` 的 `input_exit_osc`（应答 OSC 7501 的 `?`）；`options-table.c`：新增窗口和 pane 选项 `program-status`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 全部                                                                   |
| `native/tmux/cygwin-outfd.patch`         |   10 |      1 | +1 / −0  | `server-client.c` 的 `server_client_dispatch_identify`（`__CYGWIN__` 下 `c->out_fd = dup(c->fd)`）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 只有 Windows，在 series 之后应用（`scripts/build-windows-msys.sh:18`） |
| `native/tmux/tmux.terminfo`              |  256 |     无 | 无       | 自定义的 `tmux-256color` terminfo 源文件，用 `tic` 编译，不是补丁                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 全部                                                                   |

四个补丁合计 24 处改动，增加约 83 行、删去 8 行，分布在 tmux 的 9 个源文件里。

与 tmux 在 Windows 上的工作有关的 MSYS2 运行时补丁（不是 tmux 的补丁）：`native/msys/conpty.patch`（124 行，7 处改动）和 `native/msys/ctrl-c.patch`（23 行，2 处改动）。`docs/development/release.md:229` 写明 `ctrl-c.patch` 是为了不让一次控制台附着“在输出背压下阻塞 tmux”，所以它与背压的设计相关。

## 固定版本与校验（源码）

- `release/inputs.json` 固定 `tmux.version = "3.4"`、发行包的下载地址和 sha256（`551ab8de…19aa`）。实测下载到的 3.4 发行包的 sha256 与它相同。
- `scripts/release-inputs.mjs` 提供 `fetchPinned` 和 `tmuxPatchFiles()`（`:39-44`，读 `series`）；下载按 sha256 缓存（`scripts/build-dev-native.mjs:10`）。
- Linux 的组件构建把每个输入文件（含每个补丁和 `series`）的摘要写进 `identity.json`（`scripts/build-linux-components.mjs:19-33,53`）；`scripts/verify-package.mjs:185-194` 核对发布包里的 tmux 版本和输入摘要。

## 历史（实测，完整历史）

- `native/tmux/` 下共 4 个提交：`c30d54a`（2026-10-03）、`a169a25`（2026-10-08）、`8bf7d88`（2026-10-28）、`8f6793d`（2026-11-08）。
- `flow-control.patch` 在 `a169a25`（“backpressure slow displays through the PTY”）里一次加入 232 行，之后没有改过。`8f6793d` 加入 `program-status-query.patch`（35 行）和 108 行测试。
- 历史里查不到 tmux 版本的变动：从项目第一个提交起固定的就是 3.4。所以“升级一次要重做多少”在这个项目里还没有发生过，下面的试套是唯一的估计。

## 构建路径

构建脚本（实测行数；这些脚本同时负责 Node、ripgrep、pty-bridge 等，只有一部分与 tmux 有关）：

| 脚本                                   | 行数 | 与 tmux 有关的部分                                                                                                                                                                   |
| -------------------------------------- | ---: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `scripts/build-dev-native.mjs`         |   66 | 开发和 CI 测试用的构建：动态链接，用系统的 libevent 和 ncurses，应用 series（`:17-26`）                                                                                              |
| `scripts/build-linux-native.sh`        |   70 | 发布用的 Linux 构建，在 Alpine/musl 的 Docker 里：从 Ubuntu 的源码加 Debian 的补丁构建 libevent 和 ncurses，再静态链接 tmux（`:16-55`），并生成 terminfo，含一份旧格式的（`:64-69`） |
| `scripts/build-linux-components.mjs`   |  116 | 准备输入并运行 Docker（`release/Dockerfile.agent-linux`，里面冒烟运行 `tmux -V`）                                                                                                    |
| `scripts/build-macos-native.sh`        |   60 | 静态的 libevent，再构建 tmux，带 `-include compat/queue.h` 的绕开和 `--disable-utf8proc`（`:25-37`）；检查 terminfo 的能力（`:55-60`）                                               |
| `scripts/build-macos-components.mjs`   |  192 | 核对 `tmux -V` 等于固定的版本（`:144-145`）                                                                                                                                          |
| `scripts/build-windows-msys.sh`        |   26 | MSYS2 构建：series 加 `cygwin-outfd.patch`，运行 `tmux.exe -V`                                                                                                                       |
| `scripts/build-windows-components.mjs` |  360 | Windows 的组装（`tmux` 模式在 `:345`）                                                                                                                                               |
| `scripts/release-inputs.mjs`           |  157 | 共用的下载和校验                                                                                                                                                                     |
| `.github/workflows/build.yml`          |  365 | checks 任务（Linux x64，运行 `pnpm native:build` 和 `pnpm test`，限时 10 分钟）、agent 的各目标、Windows 的任务                                                                      |
| `.github/workflows/ci.yml`             |  131 | 编排                                                                                                                                                                                 |

各目标（源码，`.github/workflows/build.yml:59-72,148,181,222`）：

| 目标                     | 运行器                                           | tmux 的构建             | libevent                                                  | ncurses                              | 链接           |
| ------------------------ | ------------------------------------------------ | ----------------------- | --------------------------------------------------------- | ------------------------------------ | -------------- |
| linux-amd64、linux-arm64 | ubuntu-24.04、ubuntu-24.04-arm，Alpine 的 Docker | `build-linux-native.sh` | 2.1.12，从源码加 Ubuntu 的补丁                            | 6.4+20240113，从源码加 Ubuntu 的补丁 | 静态 musl      |
| macos-amd64、macos-arm64 | macos-15-intel、macos-15                         | `build-macos-native.sh` | 2.1.12，从源码（静态）                                    | 系统的                               | 动态链接系统库 |
| windows-amd64            | windows-2022（MSYS2）                            | `build-windows-msys.sh` | MSYS2 的包 2.1.13（`release/agent-windows.json:145-153`） | MSYS2 的 6.6                         | MSYS 的 DLL    |
| 开发和 CI 测试           | ubuntu-24.04                                     | `build-dev-native.mjs`  | 系统的 `libevent-dev`                                     | 系统的                               | 动态           |

同一套补丁要对着 3 种 libevent、3 种 ncurses 来源和 4 套工具链编译。

构建时间（实测）：打了补丁的 tmux 3.4 的开发式构建，configure 约 17 秒，`make -j2` 约 25 秒，合计约 42 秒（4 核）；CI 的 checks 任务每次都经 `pnpm native:build` 做这一步。发布用的静态 Linux、macOS 和 Windows 构建的时间没有量。

## 运行时用哪个 tmux，以及换成没打补丁的会怎样

- 二进制的路径是固定的：`<原生目录>/bin/tmux`，Windows 上是 `msys/usr/bin/tmux.exe`（`packages/shared/src/terminal/node.ts:13-16`，源码）。不查 `PATH`，没有环境变量可以改；子进程的环境里删掉了 `TMUX`（`node.ts:109`）。系统的 tmux 从不使用。
- 版本检查（源码）：`kiteline-agent check` 只运行 `tmux -V`（`packages/agent/src/prerequisites.ts:82`）；安装和升级把 `tmux -V` 与 `identity.tmux` 比较（`packages/agent/src/install/commands.ts:94`）。打了补丁和没打补丁的都输出 `tmux 3.4`，两种检查都分不出来。
- 把没打补丁的 tmux 3.4 用 Kiteline 的参数启动（实测）：
  - `-f flow-control` 被静默忽略。`client_flags` 在没打补丁的上面是 `attached,focused,control-mode,UTF-8`，在打了补丁的上面多一个 `flow-control`。
  - 预设里的 `set -g program-status on`（`node.ts:122`）产生 `%config-error …: invalid option: program-status`，会话照常启动。
- recorder（`packages/terminal-recorder/src/control.ts`）不处理 `%config-error`，只在遇到 `%pause`、`%continue`、`%extended-output`、`%exit` 时抛错（`control.ts:427`）。所以换成没打补丁或构建有误的二进制，终端会在没有无损背压、也不应答 OSC 7501 探测的状态下照常运行，运行时没有任何地方发现（推断）。

## 哪些代码依赖补丁的行为（源码）

| 依赖                                                                                              | 位置                                                                                                    | 补丁                                     |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `new-session -f flow-control`、`attach-session -f flow-control`                                   | `packages/terminal-recorder/src/control.ts:161-164,182`                                                 | flow-control                             |
| recorder 在解析器积压到高水位时暂停读 tmux 的标准输出，靠 tmux 随之停止读 PTY                     | `control.ts` 的 `setPaused`、`packages/terminal-recorder/src/session.ts`；`docs/design/terminal.md:105` | flow-control                             |
| 把 `%pause`、`%continue`、`%extended-output` 当作致命错误，前提是不使用 pause-after、它们不会出现 | `control.ts:427`                                                                                        | flow-control（代替上游的 `pause-after`） |
| 最后一段输出必须先于 pane 退出到达（`PANE_READEOF`，推迟销毁）                                    | recorder 里结束事件的顺序                                                                               | flow-control                             |
| 有受管客户端被阻塞时推迟尺寸调整（`resize.c` 的改动）                                             | recorder 里尺寸与重绘的顺序                                                                             | flow-control                             |
| `set -g program-status on`，OSC 7501 `?` 的应答                                                   | `packages/shared/src/terminal/node.ts:122`；`packages/terminal-recorder/src/model.ts:111`               | program-status-query                     |
| `bind-key -T prefix ] paste-buffer -p`，以及 copy-mode 开着时网页的粘贴                           | `node.ts:129`；`docs/design/terminal.md:159`                                                            | paste                                    |
| Windows 上控制模式的输出                                                                          | `docs/design/platforms.md:63`                                                                           | cygwin-outfd                             |

设备端 agent 的包不直接依赖 flow-control，只用 recorder 和 `tmuxBinary`。

设计文档对“为什么上游不够”的说明（源码）：`docs/design/terminal.md:15` 和 `:105` 写明补丁让带 `flow-control` 标记的受管控制客户端在被阻塞时使 tmux 停止读真实的 PTY，其他客户端绕不过去，也不触发 tmux 对积压 5 分钟的客户端的清退，输出只是等待，不丢也不乱序。上游的 `pause-after`（3.2 起）按客户端暂停 pane，之后要整屏刷新，从那个客户端看是丢了数据；`CONTROL_MAXIMUM_AGE`（300000 毫秒）会断开落后的控制客户端（推断，读上游源码）。

## 测试与 CI 覆盖

所有 recorder 和设备端的终端测试都启动打包的 `tmuxBinary`（`pnpm native:build` 的产物）；12 个测试文件（3,712 行）会启动真实的 tmux（实测）。

| 补丁                 | 换成没打补丁的 tmux 会明确失败的测试                                                                                                                                                                                                                                                                                   | 把握                                                 |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| program-status-query | `packages/agent/test/terminal.test.ts:1643-1725`：断言 `show-options -gwv program-status` 的值，并逐字核对 OSC 7501 的应答                                                                                                                                                                                             | 源码，明确                                           |
| paste                | `packages/agent/test/terminal.test.ts:442`，“pastes while native copy-mode stays active”                                                                                                                                                                                                                               | 推断，多半会失败                                     |
| flow-control         | 没有测试断言客户端的 `flow-control` 标记，也没有测试断言 tmux 停止读 PTY。相关的测试有 `packages/terminal-recorder/test/backpressure.test.ts`（显示的预算、输出先于结束的顺序）、`send-bytes.test.ts:124`（recorder 的暂停和低水位）、`resize.test.ts`，以及 `terminal.test.ts` 约 1421 到 1524 行的最后一段输出的顺序 | 未核实：这些测试在没打补丁的 tmux 上是否失败没有跑过 |
| cygwin-outfd         | 只有 Windows；CI 只在 Linux 上跑 `pnpm test`                                                                                                                                                                                                                                                                           | CI 不覆盖                                            |

CI（源码）：完整的测试只在 Linux x64 的开发构建（动态链接，系统的 libevent）上跑（`build.yml:34-49`）。发布用的构建（静态 musl 的 Linux x64 和 arm64、两种 macOS、Windows 的 MSYS2）只核对 `tmux -V`、输入摘要（`scripts/verify-package.mjs:185-194`）和 `kiteline-agent check`。打了补丁之后的行为没有在实际发布的二进制上跑过。

## 补丁在之后的发行版上的试套（实测）

每个补丁单独试套到每个发行版上（`patch -p1 --dry-run`，默认的模糊度）。表里是失败的改动处数和靠模糊匹配套上的改动处数；“干净”指全部套上、没有模糊匹配（可能有行号偏移）。

| tmux              | `paste.patch` | `flow-control.patch`（共 19 处）                                                              | `program-status-query.patch` | `cygwin-outfd.patch` |
| ----------------- | ------------- | --------------------------------------------------------------------------------------------- | ---------------------------- | -------------------- |
| 3.4（固定的版本） | 干净          | 干净                                                                                          | 干净                         | 干净                 |
| 3.5a              | 干净          | 干净                                                                                          | 干净                         | 干净                 |
| 3.6b              | 干净          | 失败 1（`tmux.h` 里客户端标志那一处），模糊 2                                                 | 干净                         | 干净                 |
| 3.7c              | 模糊 1        | 失败 6（`server-client.c` 8 处里 4 处，`window.c` 3 处里 1 处，`tmux.h` 3 处里 1 处），模糊 3 | 干净                         | 干净                 |
| 3.8               | 模糊 1        | 失败 7（`server-client.c` 8 处里 4 处，`window.c` 3 处里 1 处，`tmux.h` 3 处里 2 处），模糊 5 | 干净                         | 干净                 |

`control.c`、`spawn.c` 和 `resize.c` 里的改动在每个版本上都套得上；3.8 上 `resize.c` 的那一处是靠模糊匹配套上的，3.8 的 5 处模糊匹配分布在 `server-client.c`（3 处）、`window.c`（1 处）和 `resize.c`（1 处）。

两处隐患：

1. **标志位的值从 3.6 起与上游相同（实测）。** 3.6b 和 3.8 的 `tmux.h` 里有 `PANE_UNSEENCHANGES 0x4000` 和 `PANE_REDRAWSCROLLBAR 0x8000`，正是补丁给 `PANE_FLOWCONTROL` 和 `PANE_READEOF` 的值；`CLIENT_ASSUMEPASTING 0x2000000000ULL` 等于补丁的 `CLIENT_CONTROL_FLOW`。在 3.6b 上，`tmux.h` 里加 pane 标志的那一处改动能干净地套上，失败的只有客户端标志那一处：只修失败的那一处就会带着相同的标志位发布，编译器不会警告。
2. **模糊匹配不报错。** 所有构建脚本都用默认模糊度调用 `patch -p1`（`scripts/build-linux-native.sh:50`、`build-macos-native.sh:28`、`build-windows-msys.sh:16`、`build-dev-native.mjs:20`）。失败的改动会让构建失败（`set -e`，patch 以 1 退出），模糊匹配上的不会。在 3.8 上，`server-client.c` 的第 3 处改动（pane 销毁的循环）“succeeded at 2339 with fuzz 2 (offset 194 lines)”，落点靠近 `server_client_check_pane_buffer` 而不是 `server_client_loop`，多半是套错了位置（推断）；`window.c` 的第 1 处改动偏移了 1,223 行之后靠模糊匹配套上。

读上游源码的两点：`server_client_check_pane_buffer` 在 3.4 和 3.8 里逐字相同（86 行，实测），那里的失败来自上下文和顺序，重做是机械的；`control.c` 在 3.4 到 3.8 之间改动很大（差分 885 行，源码）：新的延迟通知队列、`queued_reply_bytes`，订阅挪进了 `monitor_set`。

## 上游的发行与相关变更

- 3.4 之后的发行：3.5、3.5a、3.6、3.6a、3.6b、3.7、3.7a、3.7b、3.7c、3.8。发行页只显示日和月，年份是推的（未核实）：3.5 和 3.5a 在 2024 年，3.6 和 3.6a 在 2025 年，其余在 2026 年；3.4 自己在 2024 年初。近来每年约 4 到 6 个发行。
- CHANGES 里与补丁动到的地方或安全有关的条目：
  - 3.8：修复控制模式客户端在还有 PTY 数据排队时退出会挂住；限制缓冲的命令回复，使停止读取的控制模式客户端不能占用无限的内存；不让卡住的客户端阻止 server 退出；修复输出丢弃标志与括号粘贴标志的冲突。
  - 3.7：收紧 `attach-session`、`detach-client`、`switch-client` 的只读检查；限制 `MSG_COMMAND` 的参数；粘贴缓冲的清洗。
  - 3.6a：修复格式处理里的一处缓冲区越界读和一处死循环。
- 3.8 对回复缓冲的限制与 recorder 的做法直接相关：recorder 有意停止读控制输出，上游现在可能限制或惩罚这种客户端。没有测试过（未核实，推断）。
- 没有找到上游提供无损的控制客户端背压的变更，上游仍然只有 `pause-after` 和 `%pause`。只搜了 CHANGES，没有看提交记录和议题（未核实）。
- 3.4 缺的安全修复对 Kiteline 的实际影响没有评估。每个会话用设备端 agent 目录下的私有 socket，暴露面有所减小（推断）。一起打包的 libevent 2.1.12、ncurses 6.4 和 MSYS2 运行时同理。

## 已有的缓解和缺的（源码）

| 缓解                                         | 有没有         | 说明                                                                                                                                                                          |
| -------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 升级清单                                     | 部分           | `docs/development/release.md:211-215`：确认补丁仍可应用，验证输入、粘贴、恢复和远程 TTY 接续。没有提标志位冲突、模糊匹配、对 `%pause` 的假设和 MSYS 的 `ctrl-c.patch`         |
| 固定上游发行包并校验                         | 有             | `release/inputs.json`；`identity.json` 里的输入摘要；`verify-package.mjs`                                                                                                     |
| 补丁套不上时明确失败                         | 部分           | 失败的改动让构建失败；模糊匹配上的静默通过。四个脚本里给 `patch` 加 `--fuzz=0`（或改用 `git apply`）即可                                                                      |
| 运行时或构建时确认二进制确实打了补丁         | 没有           | 只有 `tmux -V`。在 `check` 或 recorder 启动时核对 `display -p '#{client_flags}'` 里有 `flow-control`，并把 `%config-error` 当作致命错误，两者在没打补丁的 tmux 上都会明确失败 |
| 直接测“被阻塞的控制客户端让 tmux 停止读 PTY” | 没有           | 可以加一条 recorder 测试：暂停 recorder，让程序写出超过 64 KiB，断言程序被阻塞；同时断言 `client_flags`                                                                       |
| 防标志位冲突的静态检查                       | 没有           | 例如构建时检查补丁新增的 `PANE_*`、`CLIENT_*` 的值在 `tmux.h` 里唯一                                                                                                          |
| 在实际发布的二进制上测行为                   | 没有           | 在 `verify-package` 里对每个目标跑一个小的冒烟检查（标志和 program-status 的应答）                                                                                            |
| 补丁保持小、分开                             | 部分           | 已经分成 3 加 1 个补丁。`flow-control.patch` 合着四件事（标志的传递、暂停读取、退出与 EOF 的顺序、推迟尺寸调整），可以拆开，重做时更容易                                      |
| 提交给上游                                   | 仓库里没有迹象 | 上游有没有类似的提议没有查（未核实）。`paste.patch`（2 行）和 `program-status` 的应答很小，像是可以提交的修复；`flow-control` 标记是较大的一项                                |

## 没有核实的

- 现有的背压、尺寸和最后一段输出的测试在没打补丁的 tmux 上是否失败。
- 发布用的静态 Linux、macOS 和 Windows 构建的时间。
- 上游各发行的年份。
- 上游是否讨论过或接受过等价的控制客户端流量控制。
- 3.4 缺的上游修复对 Kiteline 的安全影响。
