# subtract：Kiteline 应该变小成什么样

> 子 agent `subtract` 的工作文档，端口 8150–8159，临时目录 `/tmp/claude-0/s/719184418406/scratchpad/subtract/`。
> 标注：【实测】【源码】【他人说法】【推断】。

## 0. 当前判断（随时改写）

（第一轮进行中）最大的自造复杂度不是“像 IDE”，而是**同一件事有太多份副本、每份副本都要证明自己没错**：
12 月的修复工作量里 87% 花在“结果未确认/崩溃窗口”和“网页保留状态的新鲜度”两类上（见 1.2）。

## 1. 历史读数【源码】

脚本：scratchpad `subtract/hist.py`、`labels.txt`（226 个 fix 提交逐条手工归因）。排除纯格式化 `cb61ac0` 和目录搬迁 `7293301`。

### 1.1 按功能区（现存行数 / 历史 churn）

| 区域 | 源码 | 测试 | 触及提交 | 其中 fix+perf |
| --- | --- | --- | --- | --- |
| 终端 | 17018 | 21627 | 159 | 76 |
| 文件 | 16464 | 10896 | 155 | 77 |
| Git | 12506 | 11606 | 90 | 31 |
| 网页外壳/设备/i18n | 10300 | 8246 | 160 | 60 |
| 安装/构建/发布 | 8741 | 1854 | 88 | 24 |
| CLI | 4236 | 6302 | 42 | 17 |
| 定时任务 | 4604 | 5133 | 39 | 15 |
| server/认证 | 3988 | 4662 | 65 | 22 |
| 开发服务代理 | 1268 | 1061 | 35 | 8 |
| Windows（可单独识别的） | 1562 | 748 | 23 | 12 |

### 1.2 按缺陷根因（226 个 fix）

| 根因 | 个数 | 源码行 | 测试行 | 12 月（源码+测试） |
| --- | --- | --- | --- | --- |
| 网页保留状态的新鲜度与重连 | 17 | 11181 | 10088 | 18792 |
| 结果未确认 / 崩溃窗口 / 回执证据 | 33 | 6319 | 17075 | 17380 |
| 浏览器内编辑/草稿/冲突/搜索/预览 | 19 | 4023 | 1993 | 71 |
| 终端多层模型同步/背压/尺寸/选区 | 25 | 3648 | 3498 | 995 |
| Windows/平台 | 18 | 3639 | 1884 | 208 |
| 自研布局/焦点/键盘/触控 | 46 | 3039 | 268 | 242 |
| Git 领域 | 11 | 1984 | 1478 | 1478 |
| 文件监听 | 5 | 1949 | 3258 | 2113 |
| server 正确性与安全 | 11 | 1688 | 1118 | 0 |
| 安装/构建/发布 | 13 | 1505 | 776 | 119 |
| 定时任务 | 7 | 1371 | 2043 | 0 |
| 文案/诊断/CLI 参数 | 17 | 1242 | 391 | 0 |
| 通知/程序状态 | 4 | 331 | 241 | 0 |


## 实验环境约束（来自主 agent，2026-12-24）

- 在实验台里运行 `claude` 之前先 `unset CLAUDE_CODE_DISABLE_TERMINAL_TITLE`。本容器设置了它，会让 Claude Code 不上报 OSC 7501 程序状态（主 agent 已用单变量对照证实，我尚未自己复测）。
- 评估“程序状态”是否配得上长期代价时，以去掉该变量后的行为为准：Claude Code 会原生上报。实验台里看不到状态不是把它列为可删的理由。
- 因此“通知/程序状态”（约 2401 行源码、2254 行测试，4 个 fix）暂不进入删除候选。

## 核心假说（待原型验证）

- 最大的减法可能是“一个会话 = 一个进程 = 一份事实”。现在创建由 recorder 的 tmux control 客户端发起，agent 再从旁取证（`sessions.ts` 的 `PaneStartup`、`EndOutcome`、`RemovalEvidence`），“结果未确认”类修复大多来自这里。
- 方案 O：保留现有架构，agent 重启后从运行目录重新接管会话（加法，约百余行）。
- 方案 A：去掉 recorder 的 headless 模型，用 `capture-pane -S` 加 control 输出恢复画面。
- 方案 B：去掉 tmux，每个会话一个持有 PTY 和模型的 host 进程，agent 重启和升级不影响它。代价：host 协议要跨版本稳定，本机 TTY 附着时尺寸不一致的渲染要另想办法，以及每会话内存。

## 对标线索（源码历史）

- herdr：`cc88b3b8`（2026-09-02，#3509）把客户端与 server 的严格同版本改为“稳定 endpoint generation + 能力协商”，让客户端升级不影响正在运行的 agent；diff 为 73 个文件、+3116/−786，之后又陆续加出 surface_reuse/delta/scroll 等能力。既是放宽版本的正例，也是兼容面会增长的反例。
- herdr：PTY live handoff 从 2026-05-25 起一直标为 experimental；0.9.0 前移除单进程 `--no-session` 模式；`b2e6929a` 移除 vt100 后端，默认 ghostty。
- hapi：`6759cf46`（2026-05-20）删除旧协议兼容层，`365728ae` 删除存储兼容迁移。
- claudecodeui：`6761f31a` 删除 computer use，`2149b877` 删除 thinking mode。
- orca：2026 年 10–11 月有大量“remove low-value tests”提交，规模统计中。

### orca 的两条反面证据【源码】

- `src/main/daemon/protocol/daemon-protocol-version.ts`：终端 daemon 跨应用升级存活，协议版本已到 75，仍列着 1–74 的旧版本供接管；`src/main/daemon/` 非测试源码约 7.1 万行，12 月（截至 24 日）仍有 253 个提交触及它。结论：**活过升级的那个进程，必须是你几乎不改的那个进程**。这削弱方案 B（自写 host），支持让 tmux 当唯一事实来源。
- 标题含“删除测试”的提交：10 月 196 个、11 月 1025 个（按标题正则统计，未逐条核对）。其 `AGENTS.md` 写明 “Tests are the exception … Delete low-value tests you touch instead of updating them”。标题里的数量单位不明，不引用总数。
- 注意：`src/stablyai_orca` 是 blob:none 部分克隆，不要对它跑 `--stat`/`--shortstat`/`-p`，会逐个联网拉 blob。

## 2. 原型 A：tmux 本来就是唯一的事实来源（进行中）

### 2.1 前提验证：只问 tmux，能不能重建网页画面？【实测，Linux，随包 tmux 3.4】

`research/prototypes/subtract/fidelity.mjs`：同一个程序，一边是现有 recorder 模型（真值），一边只用 `display-message` + `capture-pane -e [-J -S -]` 重建，逐格比对。

| 场景 | 滚屏+当前屏行数 | 文字差异 | 样式差异 | 重建耗时 | 丢失的模式 |
| --- | --- | --- | --- | --- | --- |
| 256 色/RGB 400 行 | 401 | 0 | 0 | 15 ms | 无 |
| 超长行折行 | 901 | 0 | 0 | 23 ms | 无（可见区 20 处折行标记） |
| 中文+emoji | 401 | 0 | 0 | 18 ms | 无（15 处折行标记） |
| git log --stat | 1627 | 0 | 0 | 21 ms | 无 |
| vim（备用屏、鼠标） | 30 | 7，已见样例均为行尾空格 | 0 | 14 ms | bracketedPaste |
| less | 301 | 0 | 0 | 20 ms | 无 |
| 真实 Claude Code 2.1.357 停在写文件确认 | 30 | 1（行尾空格） | 3 | 14 ms | bracketedPaste、focus 上报 |

- 网页粘贴走 tmux `paste-buffer -p`，按 pane 自己的模式加标记，所以 bracketedPaste 丢失不影响功能【源码】；focus 上报丢失是真损失，需要给 tmux 补一个格式变量。
- tmux 不保存 OSC 7501 程序状态。换成这个方案时要另存（设想：写进 tmux 用户选项），不能丢。
- 我自己的运行方式：清掉外层会话的身份变量和 `CLAUDE_CODE_DISABLE_TERMINAL_TITLE`；用独立 `CLAUDE_CONFIG_DIR`，不改用户的 `~/.claude`。

基线：终端相关 28 个测试文件 417 通过、9 跳过，127.7 秒（`subtract/base-term.log`）。

### 2.2 原型 A1：删掉“创建取证”，让会话活过 agent 重启【实测，Linux】

隔离副本 `scratchpad/subtract/wt-a`（基于 4c7361a）。做法：
- `tmux new-session -d` 由 agent 同步执行，退出码就是结果；recorder 只有一种打开方式：附着已有会话，用 capture 重建画面和滚屏。
- 会话登记（工作区、名称、创建时间、滚屏行数）和 OSC 7501 记录写进该 tmux server 的用户选项 `@kiteline`、`@kiteline-status`，不另设数据库。
- agent 停止只关闭 recorder，不杀会话；启动时扫描运行目录接管。
- 删去：`PaneStartup`/`RemovalEvidence`/`EndOutcome`、`cancelCreate`、配置移交、关停预算、`historyGap`、手动“恢复终端”的必要性。

对照（`research/prototypes/subtract/restart.mjs`，真实 Claude Code haiku，停在写文件的权限确认时正常停止并重启 agent）：

| | main 4c7361a | 原型 A1 |
| --- | --- | --- |
| 会话 | 消失：`not_found: Terminal session does not exist` | 保留 |
| 画面 | — | 24 行中 23 行一致，1 行是闪烁的圆点（动画，推断） |
| 程序状态 | — | 仍为 `blocked/permission`，正文完整 |
| 重启后按 Enter 批准 | — | 任务继续并完成 |
| 停机 / 恢复可读 | 1.4 s / — | 1.3 s / 0.58 s |

独立复测到：去掉 `CLAUDE_CODE_DISABLE_TERMINAL_TITLE` 后 Claude Code 2.1.357 确实上报 `state=blocked, kind=permission`。

附带发现【实测】：Claude Code 在 Kiteline 里提示 “tmux focus-events off · add 'set -g focus-events on' to ~/.tmux.conf”。Kiteline 用私有配置、不读用户的 tmux.conf，用户照做也无效。

尚未处理：Windows（tmux server 在 agent 的 Job 里，agent 退出即被杀，本机无法验证）；systemd 示例单元是 `KillMode=control-group`，会连同 tmux 一起杀掉，需改为 `process`；升级替换程序目录时旧 tmux 仍在运行的情况未测。
