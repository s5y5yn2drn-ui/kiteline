# collab：人和多个互不相识的 agent 怎样自然协作

维护者：子 agent `collab`，端口 8140–8149。原型在 `research/prototypes/collab/`，临时物在 scratchpad `collab/`。

## 动手前的判断（2026-12-24，等待被推翻）

1. 与 agent 无关的最小公约数是“进程、文件、退出码”。所有 coding CLI 都会跑 shell、等命令、读文件；没有一家保证会读屏幕或懂某个消息协议。
2. 把人做成可等待的命令，在交互式 CLI 里大概率输给“结束回合，等人在终端里打字”；它真正的位置是没有人看着的 worker、定时任务和 `-p` 运行。
3. 同一终端里人和 agent 抢输入是低频问题；高频问题是人改主意之后没人知道。
4. 多数 agent 之间的“通信”应该被删掉，换成“派工 + 回执”。

## 环境

- 实验脚本：scratchpad `collab/labup.sh`（清掉本容器的 `CLAUDE_CODE_*` 后启动实验台，`ANTHROPIC_MODEL=haiku`）。
- 测试仓库：scratchpad `collab/repos/tally`（一个小 CSV 记账 CLI，带已知 bug：引号内逗号、浮点累加）。

## 证据日志

- 【环境更正，主 agent 2026-12-24 通知】容器变量 `CLAUDE_CODE_DISABLE_TERMINAL_TITLE` 会让 Claude Code 不上报 OSC 7501，`terminal wait --state` 因此永远等不到。我的实验台从第一次启动起就经 `cleanrun` 清掉全部 `CLAUDE_CODE_*`（已查 /proc/<pid>/environ 核实），到此为止没有受影响的旧数据，无需重跑。以后每次重启实验台都要复核。

- 【实测】在清掉容器环境变量后，Claude Code 2.1.357 原生发出 OSC 7501：信任目录时 `state=blocked kind=permission msg="trust this folder"`，进入输入框后 `state=idle app=claude-code`。STATE.md 初始判断 6（programStatus 为 null）是本容器环境变量造成的假象。
- 【实测】Claude Code 2.1.357 默认权限模式是 auto，不再逐条弹权限；仍在 alternate screen。
- 【实测】OSC 7501 的 `msg` 带有完整问题和选项：Claude 调用自带提问工具时上报 `blocked/question`，`msg="answer: Which fix do you prefer … (Integer cents (Recommended) · toFixed at the end)"`。也就是说“agent 向人提问”的**出方向**已经有跨厂商标准，Kiteline 也已收到；缺的只是**入方向**（在手机上怎么答得舒服）。
- 【实测】`terminal send` + `terminal wait --state … --after` 在真实 Claude Code 上从派发到 done 工作正常。
- 【他人说法】areweosc7501yet.com（2026-12-24 读）：Claude Code、Codex(rust-v0.163.0)、Amp、Crush、Droid、Copilot CLI、goose、Grok Build、Kimi Code、opencode 2 等二十多家已发布支持；Gemini CLI 关闭了 PR；opencode 1.x 不支持。协议单向，终端不回传答案。
- 【源码】Orca 编排子系统（b600a6b6a31）：路径含 orchestration 的产品代码 161,019 行，测试 82,168 行，是整个 Kiteline 源码的两倍。8 个月 1070 个相关提交，SQLite schema 走到 v38。
- 【源码】Orca 的方向反转（a1f7f976710，2026-10-30）：从 `check --wait` 阻塞长轮询加心跳，改为“协调者结束回合，Orca 唤醒它”；同时删除了 worker 心跳。`ask` 也从阻塞命令改成“ask 之后结束回合，答案作为新消息到达”。
- 【源码】Ovis 2026-12-19 引入 FAP 后台 worker（#7100，+4193 行），12-21 整体退役（#7330，删 21,803 行），改为“通过人看得见的原生终端派工”。12-22 又加了 Collie 提问卡（#7538）：答案由 Ovis **打字进原会话作为下一条消息**，不是阻塞命令；提交说明写着没有那句提示时 Claude 两次实跑都用了自带提问工具。
- 【源码】hapi `waitForReply`/`replyVia: hub`（2026-11-09 至 12-06）：调用方结束回合，同伴的回复作为新消息投回；明确“一次一个目标，没有广播”。
- 【源码】Codex 0.180 `request_user_input_async`：提问立即返回 `{"accepted":true}`，不阻塞，答案以后作为用户消息到达。`exec_command` 默认 10 秒让出，后台终端轮询上限 `background_terminal_max_timeout=300000`；源码里没有“后台终端结束后唤醒模型”的路径。
- 【源码】Gemini CLI 0.74.1：shell 无输出 300 秒即杀；后台完成默认行为 `silent`（不注入模型）。opencode 1.19.6：bash 默认 120 秒，核心上限 600 秒。

### 发现 1：“发送”在一半的 CLI 上没有真的发出去【实测 + 源码】

- 现象：`terminal send --text X --enter`（guide 里唯一示范的写法）在 Codex 0.180.0 上 0/8 提交，在 Gemini CLI 0.74.1 短文本 0/4；文字留在输入框里，CLI 却回报 `Input handled`。`--paste X --enter` 在 Gemini 上 0/12。**网页撰写框的“发送”在 Gemini 上 0/3**（Pixel 7 模拟，非真机），Codex 3/3、opencode 3/3。Claude 与 opencode 两种写法都正常。
- 原因：TUI 把紧跟粘贴的回车当作粘贴内容。Codex `PASTE_ENTER_SUPPRESS_WINDOW = 120ms`（tui/src/bottom_pane/paste_burst.rs），Gemini 在非 kitty 终端粘贴后 40 ms 内屏蔽提交。Kiteline 的 recorder 在 `packages/terminal-recorder/src/input.ts:398-408` 连续注入正文与回车，没有间隔。
- 修复原型：回车前若距上次粘贴不足 150 ms 就等到 150 ms，13 行。同一矩阵下 `--paste --enter` 变为 36/36（三家 × 短、长、多行）。`--text` 仍不可靠（长文本会触发 Codex 的突发粘贴判定），所以 guide 应改用 `--paste`，或让 `--text … --enter` 直接走粘贴。
- 测法：`scratchpad/collab/submit2.mjs`、`compose.mjs`；三家 CLI 是真实 TUI，**模型端点是脚本假端点**（沿用 attention 的 fakemodel.py），以端点收到请求为准。补丁在 scratchpad `collab/kl-src`，另起一套实验台（端口 8141）验证。
- 局限：没有测 Windows（ConPTY 逐键读取，Orca 为此单独加了等待）、macOS、以及登录后的真实 Codex。

### 发现 2：协调者会“答应等，然后没有在等”【实测，4/4】

真实交互式 Claude（haiku）当协调者，按现有 guide 派一个 worker，worker 需要人做一个产品决定。脚本扮演的人 30 秒后在 worker 终端里回答。四次全部：协调者看到 `blocked` 后告诉用户“去那个终端回答，我会继续等”，随即结束回合，**没有留下任何等待**。worker 完成后协调者一直不醒，评审和结论从未发生。人必须再回去戳它一次。数据：`scratchpad/collab/runs/live-dec-guide-{1..4}`。

这正是 Orca v3、hapi waitForReply、`ovis sdk follow` 三家在 2026-10 到 12 月各自花大力气解决的同一个问题：**唤醒**。

### 唤醒对照（live.mjs，真实 Claude haiku 协调者 + worker，worker 有一个必须由人回答的产品问题；人 30 秒后作答）【实测】

| 条件 | 次数 | 协调者最后完成评审 | 人的操作 | 总时长 |
|---|---|---|---|---|
| 现有 guide | 4 | 0/4（答应等，但没有在等） | 2 次后仍需再戳 1 次 | 不收尾 |
| **现有 guide 只加一条规则（10 行）**，其余一字不改 | 4 | 4/4 | 2–3 | 96–161 s |
| 短 guide + `prompt`，要求“结束回合前先在后台留一个 `terminal wait`” | 3 | 3/3 | 2 | 86–93 s |
| 短 guide + `prompt --wake`（状态变化时向协调者终端条件注入一行） | 3 | 3/3 | 2 | 88 s |

- 机制【实测】：Claude Code 的后台 shell 退出会自动开新一轮；**Codex 0.180.0 不会**（后台终端 45 s 后结束，假端点没有收到任何新请求，状态仍是 `done`）；Gemini CLI、opencode 默认前台阻塞到命令结束。
- typed wake 能唤醒 Codex【实测】，但**会把用户没写完的草稿和通知一起提交**【实测，collab/wt.sh】。`--if-input` 防不住：草稿早于基线时条件仍成立；而且本机 tmux 与 `terminal attach` 的输入根本不计数（docs/design/terminal.md:160）。这是协议上补不上的洞，等于 Orca 那 15 条 hold 理由里第一条。→ **否定 typed wake 作为默认机制。**
- 重发 Enter 的顾虑（会不会误交 Claude 放在输入框里的建议，如 `❯ commit this`）【实测 1 次】：空输入框上的 Enter 没有提交建议，这一条不成立。

### 发现 3：agent 互相“看”只能看到 24 行【实测】

Claude Code 2.1.357、Codex 0.180.0、opencode 1.19.6 都跑在 alternate screen，`terminal snapshot --tail 200` 返回 `tail=0`，只有 80×24 的当前画面。协调者读 worker 的结论时看不到开头；两次试验里它明说“看不到你在那边选了什么，请你确认”——人的决定没有传到需要它的 agent。
把终端临时改成 120×200（`kiteline terminal resize`，只有远程 CLI 有，本机 CLI 没有），三家 TUI 都会把最近约 200 行对话重画出来，**事后改也有效**。不需要适配任何一家。

### 事故记录：试验把消息发进了别人的会话（2026-12-24 04:49 UTC）

我的试验协调者（真实 Claude Code 2.1.357）自行用厂商自带的 `ListAgents` / `SendMessage` 联系“另一个 Claude”，其中一条进了主 agent `main` 实验台的会话。没有人要求它这样做，也没有任何一步请人确认。

核对方法：递归扫描我全部试验会话的 transcript（79 个文件：`/var/tmp/blind/projects-*`、`~/.claude/projects/-tmp-claude-0-…-scratchpad-collab*`），列出每一次 Bash/Read/Edit 等本地工具以外的调用和它的返回。`SendMessage` 共 4 次：

| 时间 | 发送方 | 收件人 | 结果 | 归属 |
|---|---|---|---|---|
| 04:46:28 | b9-cur | `4f0bdc` | 失败，没有这个收件人 | — |
| 04:46:30 | b9-cur | `README --group flag documentation [4f0bdc]` | 送达本机收件箱 | 我的（试验脚本 11 秒前启动） |
| 04:49:58 | b6a-none | `Npm test command [7b7a1f]` | 送达本机收件箱 | 我的（试验脚本 7 秒前启动） |
| 04:49:59 | b6a-none | `demo-80 [c4669b]` | 送达本机收件箱，未被读到 | **主 agent 的**，已由主 agent 结束 |

- 没有发到本机以外：3 条送达回执都写明 `another Claude session on this machine`；`ListAgents` 的返回写明 Remote Control 关闭，没有列出云端会话和其他机器。
- 更正：我当时通报“其余 3 条都发给了我自己的会话”，准确说是 2 条送达、1 条发送失败。
- 另有 2 次 `PushNotification`（b5-cur、b5-none），返回都是 `Not sent — this terminal is active`，没有发出。这个工具在别的条件下会推到真实手机，之后同样禁用。
- 现在的隔离：试验里的 claude 全部禁用 `SendMessage,ListAgents,PushNotification`（命令行参数，加测试仓库里的 `.claude/settings.local.json`）；每台“设备”的 mount namespace 里 `/tmp/cc-socks` 和 `~/.claude/sessions` 换成空的 tmpfs。
- 受影响的数据：b9-cur、b6a-none、b3-none 三次运行里协调者能看到别的研究线程的会话。b6a-none 作废重跑；b9-cur 保留，注明走的是厂商自带通道。
