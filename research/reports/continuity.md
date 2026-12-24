# continuity：会话的命有多长，终端有多原生

> 长期子 agent `continuity` 的工作文档。端口 8110–8119。临时物：`/tmp/claude-0/s/719184418406/scratchpad/continuity/`，原型：`research/prototypes/continuity/`。
> 标注：【实测】【源码】【他人说法】【推断】。基线 `4c7361a`。

## 0. 接续提示（压缩后先读这里）

- 当前阶段：第 1 轮进行中。
- 实验台：`node research/lab/lab.mjs up --name continuity --port 8110 --devices 2 --repo <临时仓库>`

## 1. 开工前自己的判断（等待被推翻）

1. 会话寿命绑在 agent 进程上，这是选择而不是必然：tmux server 本来就是守护进程，`sessions.recover` 已经能对“只剩 socket”的 pane 重建记录。缺的只是“启动时认领”。预计原型很小。
2. 升级 = 清场，而且是“先全部失联、再逐台清场”：server 先升级，所有设备立刻 426 离线，逐台 SSH 上去升级，每台停 agent 时杀掉全部会话。
3. 真正丢失的不是对话（Claude Code/codex 有 resume），而是正在跑的回合、开发服务器、滚屏、布局与“我在哪”的位置感。
4. 四层结构里 recorder 是最重的自研；但它也是手机恢复画面、快照、wait 的基础。要不要砍，取决于 tmux 自己的 capture 能不能替代。

## 2. 证据日志（按发现顺序，结论见后文）

### 2.1 环境事实更正【实测】
- `CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1`（本容器自带）是 `programStatus=null` 的唯一原因；清掉后 Claude Code 2.1.357 原生上报 OSC 7501（trust/permission/dialog=blocked，working+摘要，done，idle）。脚本 `continuity/bin/ab.sh`、`clean-env.sh`。已通知主 agent。
- codex 0.180.0（假端点）在普通 pty 里同样上报 7501 idle/working/done。

### 2.2 Program Resume Protocol（OSC 7577）有真实采用者，而且是一个月内的事【源码】【他人说法】
- 规范 rev 0.1（2026-11-18）→ 0.6（2026-12-01），superlogical.com/rex/docs/build/program-resume.md。终端给每个 pty 的首进程放 `OSC7577_TOKEN`，程序上报 `argv/cwd/pid/time/mac=sha256(body:token)`；程序自己退出时 `clear`，SIGHUP/SIGTERM 时不 clear。
- 上报方：**codex 原生**（`codex-rs/tui/src/app/terminal_resume.rs`，main；0.180.0 二进制含 `OSC7577_TOKEN`，0.172.0 没有）；**pi 1.7.0 原生**（2026-11-27）；OmO 原生（ovis 源码注释）；Claude Code 二进制 2.1.357 没有，但 Rex 的 hook 和 ovis 替它上报。
- 终端方：Rex、herdr-core(hc) ≥0.1.23（ovis 源码注释 `apps/host/agents/resume-report.ts`）。
- codex 的上报条件：`can_report_program_resume()` = stdin/stdout 是 tty、不是 SSH、**不在 multiplexer 里（TMUX/TMUX_PANE/ZELLIJ 任一存在即否）、TERM 不以 tmux/screen 开头**；且 codex 自身安装目录不在可写沙箱内。→ Kiteline 现在的 pane 环境会让 codex 不上报。

### 2.3 TMUX 环境变量泄漏：真实缺陷【实测】
Kiteline 的 pane 里 `TMUX=<私有 socket>`、`TERM=tmux-256color`、`TERM_PROGRAM=tmux`。后果：
- `tmux attach`（用户自己的 tmux）被拒绝：nested。`tmux ls` 看到的是 Kiteline 私有 server，不是用户的。
- agent 常做的 `tmux new-session -d -s dev …` 会建在 Kiteline 私有 server 里，终端一结束就被一起杀掉。
- `tmux split-window` → 会话立刻 `unavailable`，原因 `Managed terminal layout changed`，`historyGap=true`。

### 2.4 升级与停止的真实代价（基线 0.5.0）【实测】【源码】
- 发布节奏：0.2.5（10-06）→0.5.0（11-16），41 天 12 个版本，平均 3.4 天一个；之后 38 天没有发布，main 已积 100+ 提交。【源码：git log】
- server 先升级后，所有设备立即 426“版本不匹配”，网页/手机/远程 CLI 全部不可用，直到有人在每台设备上用**另外的**终端停 agent→sudo upgrade→yes→启动。停 agent 时（实测 1.78 s）正在跑的 Claude 回合、`http.server` 全部被杀，新 agent 会话表为空。
- 不看 tmux 仍保留的历史：`恢复终端` 后滚屏 3100 行→0 行，`historyGap` 永久为真；tmux 自己还存着全部历史，只是 `capture-pane` 没取 `-S -`。
- recorder 被杀：该设备全部会话都变成“终端记录器不可用”，要逐个点“恢复终端”。

### 2.5 原型 A：会话认领（adoption）【实测】
代码：`/var/tmp/kl-cont/proto`（补丁副本见 `research/prototypes/continuity/adopt.patch`）。agent 约 +100 行，recorder 约 +110 行，未改 server、web、协议。
做法：会话目录多一个 `session.json`（id/工作区/名字/创建时间/历史行数）；正常停止只断开 recorder，不杀 tmux；启动时扫描运行目录、向 tmux 查证存活、用扩展后的 capture（历史 -J、备用屏背后的普通屏、鼠标/键盘/滚动区模式、标题）重建模型；OSC 7501 记录存成 pane 选项 `@kiteline-program-status`，随 pane 活着。等记录就绪再连 server，网页自动重连即可用。
结果（4 个会话：真实 Claude Code 回合进行中、http.server、每 0.1 s 计数、3100 行彩色中文滚屏）：

| 场景 | 停止 | 启动→全部可用 | 网页离线→恢复 | 丢失 |
| --- | --- | --- | --- | --- |
| SIGTERM 重启 agent | 44–52 ms | 820–925 ms | 约 1.3 s，无需点击 | 无：Claude 回合照常跑完并写出文件；计数无断档；滚屏哈希一致；working/done 状态保留 |
| SIGKILL agent | — | 约 1 s（但 proper-lockfile 要等 10 s 过期，立即重启会 `ELOCKED`） | — | 无 |
| server+agent 0.5.0→0.5.1（换目录） | — | 899 ms | — | 无 |
| 基线 SIGTERM | 1.78 s | 会话表为空 | — | 全部 |


### 2.6 codex 的恢复上报会被 Kiteline 的 tmux 身份挡掉【实测，真实 codex 0.180.0 + 假模型端点】
同一二进制、同一目录、都有 `OSC7577_TOKEN`：
- `TERM=xterm-256color`、无 `TMUX` → 上报 `argv=<codex 绝对路径> resume <uuid>`，`cwd=…`，mac 正确。
- `TERM=tmux-256color` → 不上报；`TMUX` 存在 → 不上报。
- 另需：`CODEX_HOME` 是默认的 `~/.codex`；codex 可执行文件不在沙箱可写范围（装在 /tmp 下不会上报）。
- Claude Code 在 Kiteline 里还会显示“tmux focus-events off · add 'set -g focus-events on' to ~/.tmux.conf”，而 Kiteline 根本不读这个文件。

### 2.7 原型 A 的漏洞与修补：强制杀死时的高速输出【实测】
前面几轮只测了低速输出，漏掉了上一轮 P8 记录过的孤儿控制客户端（main 至今未处理）。补测：4 个会话（两个刷屏、一个每秒一行、一个空闲），`kill -9` agent 和 recorder。
- 只杀 agent：recorder 随之正常退出，无孤儿，全部恢复。
- 同时杀 agent 和 recorder：两个刷屏会话立即冻结，重启后认领失败，报 “Actual terminal dimensions were not received”。**第一版原型在这里是坏的。**
- 修补（agent 约 25 行）：每次恢复前用 `list-clients` 找出控制客户端并 SIGTERM。之后 3/3 全部恢复（3.3–4.2 s，含刷屏会话），程序继续运行。
- 注：上一轮 P8 的“清掉孤儿”因此成为认领的前置条件，也是它的第一个独立收益。

### 2.8 规模【实测】
30 个会话各 5000 行彩色中文滚屏：启动→全部可用 6.7 s，recorder RSS 485 MB。单个 49k 行会话 + 4 个：3.8 s，历史完整、无缺口。瓶颈是逐会话重放历史；可先恢复当前屏、后台补历史。

### 2.9 tmux 随包版本变化（回答上一轮第 7 项的风险）【实测】
更正：上游最新发行是 3.8a；3.9 只存在于未发布的 CHANGES 中（我之前写成已发布，错误）。
| 旧 server ← 新 client | 查询/抓屏/输入 | 控制模式（recorder） | 普通附着 |
| --- | --- | --- | --- |
| 3.4 ← 3.5a | 正常 | 正常，flow-control 生效 | 正常 |
| 3.4 ← 3.8 | 正常 | **失败，EOF 时挂起** | **失败**“not a terminal” |
| 3.5a ← 3.4 | 正常 | 正常 | 正常 |
| 3.8 ← 3.4 | 失败（server 不受影响） | 失败 | 失败 |
`PROTOCOL_VERSION` 在 3.4–3.8 都是 8，所以**不能**靠协议版本号判断兼容。风险属实，但解法不是“版本变了就清场”，而是让每个会话一直用创建它的那个 tmux（见 2.10）。
- 顺带发现：上游 3.4 有一个缺陷，控制客户端在握手期间被 SIGKILL 会让 **server 段错误**（`control_discard` 空指针），会话随之丢失。现版本 2/1500（SIGKILL），原版 3.4 为 14/4000，3.8 为 0/4000，SIGTERM 为 0/1500。窗口只有几毫秒，但是升级 tmux 的又一个理由。

### 2.10 网页自动重连的缺口（现有产品缺陷，与认领无关）【实测】
每个终端只有一次自动重连资格，要在就绪后又收到 `pong`（15 s 一次）才恢复。
| 场景 | 现状：需要手动点“重新连接” | 改后 |
| --- | --- | --- |
| 设备网络断 3–40 s 一次 | 0/9 | — |
| 手机侧断 8–60 s 一次 | 0/5 | — |
| 1 s 断网、恢复后数秒内再断：手机侧 | 4/6 | 0/6 |
| 同上：设备侧 | 3/6 | 0/6 |
| agent 被强杀后回来（需认领原型） | 4/5 | 0/5 |
| agent 连续两次重启（同上） | 7/8 | 0/5 |
原因：连接断开早于 server 判定设备离线，唯一一次机会当场用掉；第二次断线没有机会。
改法：`packages/web/src/terminal/reconnection.ts` 加约 16 行——设备或页面从“不可达”变为“可达”时发一次新机会；次数由重连退避天然限制。原有 15 个单元测试全部通过。未在真实手机上验证。

### 2.11 每个会话保留创建它的 tmux【实测】
agent 启动时把随包 tmux 复制到数据目录 `tmux/<sha256>`（1–2 MB，每个版本一份），会话目录里放一个指向它的链接；四处 spawn 改为按 socket 选二进制。约 30 行。
测试：0.5.0（tmux 3.4）→ 0.5.1（随包换成不兼容的 3.8），server 与 agent 都换，Claude 正在执行 `sleep 25 && 写文件`：
- 换 agent 到全部可用 855 ms；写文件完成；滚屏 3100/3100；计数无断档；4 个旧会话仍由 3.4 服务。
- 新会话：换成原版 3.8 时**创建失败**，因为原版缺 Kiteline 补丁的 `program-status` 选项，main 已把 `%config-error` 当作致命错误（这是测试用二进制的限制，也说明上一轮担心的“补丁漏打没有任何报错”已有一半解决）。换成打好全部补丁的 3.5a 后，新会话由 3.5a 服务、旧会话仍由 3.4 服务，再重启一次两者都恢复。3.8 上带全部补丁的新会话未验证（`flow-control.patch` 有 13 处套不上）。
- 刷新后网页版本正常（我早先看到的“刷新后仍是 Web 0.5.0”是测试副本没改全版本号造成的假象，撤回）。
- 升级中仅剩的不可用时段：server 已新、agent 仍旧的这一段，设备整体 426。
结论：上一轮列的“先只支持 tmux 版本不变的升级，版本变了就告知会话将结束”**没有必要**。旧 tmux 随会话自然退场。
代价：安全修复不会作用于仍活着的旧会话，界面应能看出并允许逐个重开。

### 2.12 试验隔离核查（2026-12-24）【实测】
收到“Claude 会话会互相发消息”的提醒后，核对了我全部 20 份试验会话的记录：没有使用 SendMessage/ListAgents，也没有不是我自己输入的用户消息，因此存活类数据不受影响。此后的试验会话都带 `--disallowedTools SendMessage,ListAgents`，恢复命令和临时仓库的设置里也各加了一份。
由此发现一个设计要点：`claude --resume <id>` 不保留启动参数。恢复命令如果由钩子拼写，原来的限制（禁用工具、权限模式）会在重启后悄悄丢失。协议把 argv 交给程序自己报告，正是为了避免这一点；Kiteline 不应自己拼写恢复命令。

### 2.13 “tmux 身份”让程序少了什么；怎样不丢【实测，真实 Claude Code 2.1.357 与 codex 0.180.0】
程序在 Kiteline 里看到的是 `TERM=tmux-256color`、`TMUX=…`、没有 `COLORTERM`，且没有任何键盘协议应答。逐项对照：
| | 现状 | 仅隐藏 TMUX | 隐藏 + 应答 `CSI ?u` + COLORTERM | Ghostty 身份 |
| --- | --- | --- | --- | --- |
| Claude 真彩色 | 无，256 色 | 无 | 有 | 有 |
| Claude 扩展键盘 | 会开启，但 tmux 不理会 | **不开启（比现状差）** | 开启 | 开启 |
| codex 恢复上报（OSC 7577） | 无 | 有 | 有 | 有 |
| Claude 同步输出 | 无 | 无 | 无（按名字白名单） | 有 |
- `TMUX` 存在时，即使设了 `COLORTERM=truecolor`，Claude 仍强制 256 色。
- 自我否定：第一版原型只隐藏身份，是退步。必须同时应答能力查询。
- **Shift+Enter**：现状在网页终端里按 Shift+Enter，Claude 会直接提交半句话。原型（tmux 补丁 +8 行，xterm 打开 `kittyKeyboard`，快照带上键盘模式）变成换行，刷新页面后仍有效。codex 在两边都能换行。
- 回归检查：Claude 与 codex 的退格、方向键、中文、Ctrl+C 均正常。
- 代价：开了该模式的程序被 SIGKILL 后，外层 shell 收到的 Ctrl+C 变成 `^[[99;5u`（基线没有这个问题）。鼠标和备用屏模式今天就有同类泄漏。需要一个“回到 shell 时复位”的办法，未做。
- OSC 10/11 现在都答纯黑（前景也是黑），codex 因此把输入框画得比背景更暗。未修。
- 未在真实手机、Safari、Windows 上验证。
