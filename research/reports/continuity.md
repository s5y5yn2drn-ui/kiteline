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
