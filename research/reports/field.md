# field：外面的世界真正发生了什么

（子 agent `field` 长期维护；端口 8160–8179；临时物在 `/tmp/claude-0/s/719184418406/scratchpad/field/`）

## 开工前自己的判断（2026-12-24，读源码之前写下，等待被推翻）

1. 这类工具的护城河不是“能在手机上看终端”——厂商自带方案会拿走单 agent、单机的场景；剩下的是多 agent、多机、自托管、原生终端四者的交集。
2. 大多数对手会从终端漂向“聊天化渲染”，并为适配每个 agent 的私有格式付出最大的维护代价。
3. 编排（agent 指挥 agent）、看板、worktree 自动化是最响亮的卖点，但真实日活功能更可能是“谁在等我”和“从手机上回一句”。

## 工作日志

### 实验环境约束（主 agent 更正，2026-12-24）

- 任何含 `claude` 的实验，启动前先 `unset CLAUDE_CODE_DISABLE_TERMINAL_TITLE`。本容器设了它，会让 Claude Code 不上报 OSC 7501（主 agent 单变量对照证实），也可能抑制标题等信号（未验证）。Kiteline 与对标产品的对照一律用同样的干净环境。
- 我更正前的两次探针（`field/probe/probe.py`，第一次停在信任提示、第二次 clean=0 组）带着这个变量，作废，不作任何结论的依据。

### Claude Code 2.1.357 的终端信号【实测】（相关方：attention、collab）

探针：`scratchpad/field/probe/probe.py`，裸 pty，`--model haiku`，临时小仓库。

| 环境 | 查询 `7501;?` | 标题 OSC 0 | 状态 OSC 7501 |
| --- | --- | --- | --- |
| 完整容器环境，保留 `CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1`，终端应答 | 不发 | 无 | 无 |
| 只去掉这一个变量，终端应答 | 发 | 有 | `working` → `blocked:kind=permission:msg=“approve Bash: …”` |
| 只去掉这一个变量，终端不应答 | 发 | 有 | 无 |
| 精简环境，终端应答 | 发 | 有 | `working`（带 msg）→ `done` |

- 该变量同时抑制标题和状态，补上了主 agent 标为“未验证”的那一半。
- 终端必须应答查询，Claude Code 才上报；只会被动解析、不应答的工具什么都收不到。Kiteline 的 tmux 会应答（docs/design/terminal.md:238）。
- 每格只跑了一次。blocked 的 msg 带有待批准命令的原文，长度上限未测。
- 推论：herdr-core 0.1.23 专门修了“core 从 Claude Code 会话里启动，把 `CLAUDE_CODE_*` 传给每个终端”（CHANGELOG，#86）。Kiteline 新会话继承 agent 环境（usage.md“新会话在工作区目录启动，继承 agent 的环境变量”），若 agent 是从某个 coding CLI 里启动的，会踩同一个坑。未在 Kiteline 上复现。

### 已读外部材料的要点（待整理成洞察）

- **herdr 推倒重来**：v1（2026-03 起）靠屏幕特征识别每个 agent；2026-10-23 新开 herdr-core，AGENTS.md 明写“Status comes only from OSC 7501. No screen detection, no agent registry, no vendor-specific logic. This is the one most likely to be helpfully added; don't.”【源码】
- herdr 0.9.0 起客户端与 server 解除版本锁（endpoint generation 1）；herdr-core 的 `hc update` 不中断运行中的终端（holder 进程持有 PTY）。对照 Kiteline 的“版本必须一致、升级结束会话”。相关方：continuity。【源码/changelog，未实测】
- herdr-core 0.1.20 “draft wait”：agent 发来的消息等人把没写完的草稿发出或清掉，最多 60 秒。相关方：collab。【changelog，未实测】
- **Rex**（superlogical，2026-12-03 全面开放）：原生终端 + 持久 server + iOS，零模型、不锁 agent、免费闭源；没有浏览器端、Android、Linux 桌面端。它是与 Kiteline 定位最近的对手。【他人说法：官方文档、flaviocopes.com】

## 用户原话库（HN，括号内为评论 ID；链接 `https://news.ycombinator.com/item?id=<ID>`）【他人说法】

原始全文：`scratchpad/field/hn/*.txt`。HN 样本偏向愿意折腾终端的英语用户，不能当比例用。

**为什么换过来（几乎都是“谁在等我”+“哪台机器都能接上”）**
- 48825383：同时跑 10 个以上 agent，tmux 下会“偶尔弄丢一个 agent……几天后才发现它一直闲着等我批准”。换 herdr 只为可见性。
- 50302116（screen/tmux 三十年）：换的三条理由——哪个在干活哪个在等输入一眼可见；远程机器在同一个视图；在手机 Termius 的小屏上自适应、能全靠点。
- 48823727：“如果不同时用多个 agent，我不确定你会选 Herdr。”
- 50307115、50305618：能跨厂商互发消息，“这些公司大概永远不会做”。
- 50303108：一个 agent 看着另一个 agent，盯它有没有跑偏。
- 50382637（Rex 用户）：固定留一个会话，让它去看其他会话，“把所有需要我决定的事做成一个网页，我能把选择和评论导出成 JSON 再发回去”。→ collab / attention

**为什么离开或不买账**
- 50303907：herdr 用了一周就走，“ghostty + 通知 + harness 扩展已经够了”。
- 50303232：Orca“太重，最后太慢”。50313454：Orca 凡事先要定义 project/worktree，连小改动也从 worktree 开始。
- 50311039、50301816、50310392、50442745、50306722：herdr 新应用另起一套 server，看不到已有会话，手机也看不到 TUI 里的 agent。这是原生应用帖里最集中的抱怨。
- 50310368：“我喜欢现在的模型：在 ghostty、wezterm、iterm 或 ssh 里用 TUI，合适时用 GUI……随时随地。强迫用 GUI 像是在宣示所有权。”
- 50314167（ovis 用户）：“每次更新都像俄罗斯轮盘，而且天天有更新。”
- 50299611、50299076：拿了 VC 的钱就不敢投入。
- 49867905 之外，46994274 等：没有端到端加密直接劝退（Omnara）。
- 46992372、46992503：每月 20 美元不如自己搭 Tailscale + tmux。

**手机上真正做什么**
- 47150474：“离开之后它卡在问一个简单许可，会损失很多时间。”
- 47154657（最强反方）：“如果 agent 的问题简单到能在手机上回，它多半根本不该问；如果做完了，反正要等我回到电脑前。”
- 47154832：散步时口述一个念头，15 分钟后再看；经常只是补一句“继续”。
- 47150681：手机上做头脑风暴、规划、agent 自己能验证的任务。
- 47645915：“让它做 UI，我看不到长什么样……在批准一个从没见过的按钮。”→ review
- 47155672→47155669：交接要靠人记得按，“常常等着等着就走开了”。→ continuity
- 48833031：记不住哪个 tmux 标签对应哪个 Remote Control 会话。
- Omnara 创始人 46991591：手机适合短交互，不适合长时间来回；语音意外地有用。

## 最贵的错误与转折（一手来源）

- **Omnara**：① 2025-08 解析 Claude Code 终端输出推到手机，“脆弱、难维护”（46991591、46996840）；② 2026-02-12 改用 Agent SDK 自绘界面，老用户 46997128：“我怀念以前……我只在乎在手机上看到和笔记本上一模一样的东西”；③ 2026-02-25 Anthropic 发布 Remote Control，相隔 13 天；④ 2026-10 转做云端托管 agent，“我们不认为远程控制本地 agent 是终局”（50183892）。
- **Vibe Kanban**：2026-04-10 关停。原因按创始人原文是绝大多数为免费用户、找不到愿意投入的商业模式，不是没人用（“每天有数千工程师使用”）。看板、issue、协作等云端部分被砍，本地 workspace 留下。https://vibekanban.com/blog/shutdown

## 厂商自带方案吃掉了什么，没吃掉什么（相关方：attention、continuity、collab）

来源：code.claude.com/docs/en/agent-view、/remote-control；developers.openai.com/codex/remote-connections；cursor.com/docs/cloud-agent/mobile（2026-12-24 抓取）【他人说法：厂商文档】

| | Claude Code agent view / Remote Control | Codex 远程 | Cursor（该文档页现以 Grok Build 之名发布移动端） |
| --- | --- | --- | --- |
| “谁在等我” | 有：Needs input / Working / Completed，行内显示等待时长，可 peek 后直接回复 | 手机上有完成与需要处理的通知 | 每轮结束推送；iPhone 实时活动最多同时跟 8 个 |
| 手机上批准权限 | Remote Control 可以；agent view 的 peek 不行，得 attach | 可以 | 云端 agent 为主 |
| 前提 | claude.ai 订阅，不支持 API key、Bedrock、网关等 | **必须装桌面 app 才能配对，CLI 不行**；主机只写 macOS/Windows | 付费计划；手机端明确没有编辑器、终端、文件浏览器 |
| 机器关机或睡眠 | 后台会话停；远端机器文档自己建议 tmux/screen | 睡眠、断网、关 app 即断 | 云端不受影响 |
| 只看得到 | 自己后台化的 Claude 会话，**单机** | 自家会话 | 自家 agent |

【推断】厂商吃掉的是“一家的 agent、聊天形态、出门看一眼并回一句”。对只用一家的人，第三方“手机遥控”已经没有意义（Omnara 就死在这里）。没被吃掉、而且短期看不到厂商有动机去做的是：跨厂商、跨多台机器的同一张桌子；没有客户端也能用的任意浏览器；真实终端而非聊天转述；自己的数据不经过厂商中继。这四条正好是 Kiteline 现在的位置。
反例要留意：如果用户实际 90% 的会话都是 Claude Code，agent view 加 Remote Control 就已经覆盖大半，Kiteline 的“谁在等我”必须比它更省事，而不只是“也有”。

值得直接学的两个小设计【他人说法】：
- agent view 的行里写明**在等什么**（`approve message from …`、`waiting 3m`），而不只是一个圆点。
- 人正在本机终端打字时不推手机；还有 `CLAUDE_CLIENT_PRESENCE_FILE`，用锁屏状态判断人在不在。

## 适配 agent 的代价，用提交历史量出来【实测：git log 标题正则，脚本见 scratchpad/field/agentcost.py】（相关方：subtract）

标题里点名某个 agent 或模型的提交占比（只看标题，是下限；正则会有少量误报）：

| 项目 | 提交数 | 点名 agent | 修复类中点名 agent |
| --- | --- | --- | --- |
| happy | 6165 | 29% | 13% |
| hapi | 2178 | 28%（最近三个月 32–35%） | 33% |
| ovis | 5375 | 17% | 25% |
| claudecodeui | 832 | 16% | 23% |
| herdr v1（读屏识别） | 1884 | 11% | 17% |
| orca | 36963 | 10% | 13% |
| superset / emdash | 6837 / 9451 | 5% / 4% | 4% / 5% |
| **herdr-core（只认 OSC 7501）** | 301 | **1%** | 1% |
| **kiteline** | 512 | **1%** | 2% |

读法：凡是把对话“重新画一遍”的产品（hapi、happy、ovis 的 Chat），每三四个修复就有一个在追某家 CLI 的变化，而且不会随成熟下降（hapi 5 月 29%，12 月 35%）。herdr 自己从 11% 走到 1% 靠的是整个重写、只认协议。这是“不适配特定 agent”最硬的一条旁证。

## Ovis：三周内建了又删的四样东西【源码：提交说明原文】

Ovis 是这份名单里最接近“手机上接着干”的产品，四个月 5469 个提交，敢删，所以它的删除清单比功能清单有用。

| 做了什么 | 建 → 删 | 删掉的行数 | 维护者自己给的理由 |
| --- | --- | --- | --- |
| Agent inbox 模式（手机首屏、桌面独立模式、导航栏） | 11-12 `95d3cc805` → 12-04 `f470079d1` | 10,553 | 提交里没写理由；changelog 只说“用侧栏的 Agents 列表代替” |
| 内置浏览器，含手机可看、agent 可驱动 | 11-21 `d6a1e2cdf` → 12-09 `4b8212f4c` | 16,934 | “browsing stays with each agent's own tools and Ovis stays a bridge” |
| 自有 agent 协作协议 FAP/ACP（后台 worker、借用 worker、台账） | 11-30 `15ad5001c` → 12-09 `34220e9e3`，再清一次 12-21 `d0c2848c7` | 22,859 + 21,803 | “delegates through the same visible terminals that people use … keeps its native permissions and recovery behavior” |
| 右侧停靠文件面板 | → 12-22 `0a44e8c9f` | 2,404 | 文件改成终端旁边的一个 tab，“the terminal stays in view”；三个图标合成一个 Files 按钮 |

另外 12-22 `62bf264e9` 删掉 Letta、Prime 的 Chat：“hardly anyone uses them, and their Chat costs upkeep”；12-08 `c0df041be` 则是反向教训：刚删的 `ovis tui` 四天后原样加回来（45,753 行）。
0.5.18 发布说明又出现“在窗格旁打开网页和 agent 驱动的浏览器面板，可立即接管”，说明内置浏览器的需求没有消失，消失的是自己维护浏览器这一做法。（待核实新实现）

## 同一任务实跑对照【实测，2026-12-24】

任务：小仓库 duration-kit，两个 `claude --model haiku` 并行。A 修 `parseDuration` 的累加错误（默认模式），B 让 `formatDuration` 省略零（`--permission-mode default`，强制走权限弹窗）。人在桌面（1440×900）派活，在 Pixel 7 模拟页面（Playwright，**不是真机**，没有真实软键盘）上接着处理并验收。
统一环境：`scratchpad/field/run/clean.py` 只保留 PATH/HOME/代理/鉴权变量，去掉 `CLAUDE_CODE_DISABLE_TERMINAL_TITLE`；每个产品一份独立 HOME 和独立仓库；用 Claude 的 PermissionRequest/Notification/Stop hook 记时间戳作共同的真值。每格一次。

### Kiteline 0.5.0（端口 8160，两台“设备”）
- 桌面：New terminal → Shell → 敲命令，两次点击就开始。信任目录提示立即点亮橙色 `1`，工作区行显示 waiting。
- 权限请求 hook 03:45:34.116 → 手机首页铃铛 03:45:34.21，**约 0.1 秒**（轮询粒度 0.2 秒内）。
- 手机：点铃铛 1 次就落在提问的终端里，原生 TUI 在 49 列下完整可读，命令、diff、选项都看得见。这是全过程最惊喜的一步。
- 断点 1：手机首页只有铃铛和数字，不说是谁、在问什么、等了多久。
- 断点 2：快捷键栏有方向键、TAB、ESC，**没有 Enter**，回答菜单必须点开软键盘，而软键盘会盖住半屏提问。（真机上的遮挡程度未验证）
- 断点 3：验收要 5 次点击才看到第一个 diff（工作页图标 → 空白页“Open a file or diff from the sidebar” → 侧栏 → Git → 文件），一屏一个文件，没有“下一个文件”。
- 断点 4：两个 agent 的改动混在同一个工作树里，Git 页列出 3 个文件，看不出谁改的。B 自己在回复里说“我没动 parse.js 里别人的改动”，这句话只存在于终端里。（相关方：review）
- 手机接手后终端缩到 49 列，桌面右侧空出一大片，直到桌面重新输入。

### 顺带发现：权限审批正在退出舞台（相关方：attention）
A 在默认模式下全程**没有一次**权限弹窗，底栏显示 `auto mode on`。文档确认：Claude Code **v2.1.283（2026-09-25 发布）起，所有套餐、所有提供方的终端会话默认以 auto mode 启动**，由分类模型代替人审批，并“nudges Claude to keep working without stopping for clarifying questions”（code.claude.com/docs/en/permission-modes，日期取自 npm 发布时间）。Codex 默认是工作区可写沙箱加按需审批，并有 Auto-review 代审（learn.chatgpt.com/docs/agent-approvals-security）。
【推断】整个“手机遥控”品类的招牌功能是“在手机上点批准”，而厂商正在把这件事从人手里拿走。留给人的等待会越来越集中在两种：**它做完了，轮到你判断**；**它遇到一个真正的取舍**。Kiteline 若在注意力上投入，应当为“做完了，等验收”设计，而不是为“等批准”设计。
会推翻它的证据：用户实际会话里仍以 blocked 为主（可以用 Kiteline 自己记录的 programStatus 统计 blocked 与 done 的比例）。

### Ovis 0.5.19（herdr-core 0.1.23，端口 8164，独立 HOME，遥测关闭）
- 安装：官方脚本 31 秒。首次失败是我的实验目录太长（unix socket 路径 120 字节，上限 107），换短的 XDG_RUNTIME_DIR 后正常，不算产品问题。它不需要 systemd 也能跑。
- 外形与 Kiteline 惊人地相似：左侧工作区、顶部终端标签、右侧文件。差别在三处：
  1. **侧栏底部常驻 Agents 列表**，跨工作区，每行是“agent 自己的标题 + 已在此状态多久 + 状态记号”，状态栏写“1 waiting for you”。
  2. **手机上回车键是黑色常驻主键**，方向键盘中央也有回车。Kiteline 没有回车键。
  3. 手机默认可切到 Chat，桌面仍保持全宽终端，**两端不争抢终端尺寸**。
- 权限 hook 03:49:40.57 → 手机 03:49:40.62 出现等待标记，与 Kiteline 同一量级（都来自 OSC 7501）。
- **重画的批准卡片会误导人**。同一次任务里出现三个错误：
  1. 问“Do you want to overwrite **format.test.js**?”时，卡片可见区域显示的是**上一个文件 format.js 的 diff**；真正的内容要在 120px 高的小框里往下滚（全文 664px）。第一张卡片可见区里是 Claude 的欢迎横幅和“Dream even bigger with Opus 5.6…”。原因是把屏幕文字从头截取。
  2. 完成卡片写“2 files changed，A format.js +11，A format.test.js +10”；`git diff --numstat` 是修改（M）`6 2` 和 `5 0`。因为 Claude 用了 Write 工具，就被当成新增。点进去是整份文件，不是 diff。
  3. 选项列表多出“4 Enter”“5 Esc”两项，原生界面没有。
- 值得学的：最终回复按 Markdown 排版，文中文件名可点，手机上读结论比终端舒服得多；“这一轮改了 2 个文件”直接挂在这一轮下面，验收入口就在结论旁边。

【推断，相关方：review、attention】Ovis 证明了两件事：人确实想要“这一轮改了什么”挂在“轮到你了”旁边；而从对话记录里推断这件事会给出错误事实。**Kiteline 可以用文件系统和 git 算出同一张卡片，不认识任何 agent，而且比适配了 21 种 agent 的 Ovis 更准。**

### HAPI 0.37.3（端口 8165，`--no-relay`，独立 HOME；桌面端 `hapi claude` 跑在真实 PTY 里）
- 安装 4 秒，单个二进制，体验干净。手机读结论的排版是三者里最好的。
- **信任目录提示在手机上完全看不见**：终端里停在“Trust this folder?”，手机只显示一个在线的空会话。凡是适配层没建模的原生对话框，手机都看不到。
- **手机一说话，桌面终端里的 Claude 就被杀掉**：原生 TUI 进程（pid 22417）消失，换成新的 `claude --output-format stream-json` 子进程（pid 27002）；桌面只剩一个空框“📱 Press space to switch to local mode”，切回来还要再确认一次。所谓“接着干”其实是重启进程再恢复对话。
- **静默改变了安全含义**：我明确传了 `--permission-mode default`，实际启动的 claude 命令行里没有这个参数，会话以 auto mode 运行。原因在 `cli/src/claude/claudeLocal.ts:98-101`：把 `default` 当成“等于没设”而省略（提交 9a963028，2026-10-26）。Claude 在 2.1.283 把内置默认从 Manual 换成 auto 之后，这个假设变成了错的。
- **替用户改了 agent**：追加系统提示、注入 MCP 服务、`DISABLE_AUTOUPDATER=1`，并要求提交信息写上 `via HAPI` 和 `Co-Authored-By: HAPI`。

【推断，相关方：collab、subtract】“适配 agent”最贵的地方不是工作量，而是**会悄悄说错或做错**：卡片显示别的文件的 diff、修改标成新增、手动模式变成自动模式，三件都发生在我随手跑的同一个小任务里。Kiteline 的原生终端在同一任务里没有出现这类失真（样本只有这一次任务）。这是可以写在首页上的差异，不是洁癖。

### 升级时会话活不活（相关方：continuity）【实测，除注明外】

同一做法：一个每秒打印计数的 bash 循环，升级或重启服务，看进程号和计数是否连续。

| 产品 | 动作 | 耗时 | 程序 | 机制 |
| --- | --- | --- | --- | --- |
| herdr-core 0.1.22 → 0.1.23 | `hc update` | 0.76 s（含下载） | **活着**，pid 不变，计数 17 → 18 连续 | 独立 holder 进程持有 PTY（3 MB 常驻），旧 holder 留在旧版本，新 core 接管 |
| Tern 1.0.2 → 1.0.3 | 装新包后 `tern restart` | 0.18 s | **活着**，pid 27446 不变 | 守护进程原地 exec 新二进制，pid 27326 也不变 |
| Rex 1.0.1 | `rex server stop` 再 `start` | 约 1 s | **死了**，回到同目录的 shell，会话、标签和标题还在 | 服务端持有 PTY；靠 OSC 7577 按信任规则重启程序；以 root 运行时恢复被关闭，所以 Claude 恢复没能实测 |
| Orca headless 1.4.321 | 停掉 `orca-ide serve` 再启动 | 约 10 s 恢复 | **活着**，计数连续（4 → 停 → 19） | 独立的 Rust `orca-terminal-host` 持有 PTY；启动日志写明 “terminals survive an orcad restart: yes” |
| Claude Code 后台会话 | 自动更新 | – | supervisor 换新版本，闲着的会话在后台迁移 | 【他人说法：官方文档】 |
| HAPI | `hapi runner stop` | – | 帮助文本写明 “sessions stay alive” | 【源码】 |

【推断】2026 年下半年，“升级不打断正在跑的程序”已经从惊喜变成同类的默认水位。Kiteline 用 tmux 持有 PTY，天然具备和 hc 一样的结构条件，只差“agent 停止时不杀 tmux，新版本能认旧会话”。具体改法归 continuity。
给 continuity 的提醒：hc 为此付出的代价是持久的兼容义务。十月到十二月有约 20 个提交在修 holder 与 core 的重连、卡死、冻结和尺寸问题（例：a5ed044 “a core that stops reading no longer freezes every terminal in the holder”，cfbb01d、7487a93、3407043），另有 `scripts/upgrade-test.sh` 用上一个正式版跑升级测试。

### Tern 1.0.3（端口 8166）
- 128 MB 安装包，8.5 秒装完。`tern web serve` 需要 WebGPU，普通无头 Chromium 报 “no GPU adapter”；换软件适配器后页面的无障碍文本能看到终端内容，但画布截不到图，所以手机流程**没有完成对照**。
- 侧面印证：全 GPU 自绘的路线在“随便一台机器的浏览器”上最脆弱，而这正是 Kiteline 的强项（Chromium 111 即可）。
- 它的 CLI 已有 `tern agents wait --until idle,waiting_input`，状态同样来自 OSC 7501。

## 用户原话库（续）【他人说法，HN 评论 ID】

- swe-mux 作者（49867905，2026-09-27），处境几乎和 Kiteline 的使用者一样：“I tried Orca and herdr … neither had a phone interface I could actually work in.” “A separate supervisor process owns the terminals, so the daemon can restart and the app can update without killing anything. **I update it several times a day, so this wasn't optional.**” “Being able to play-test and check a frontend there is what **finally closed the development loop on the phone**.” 每天用的两件事：中途想到的话排队到这一轮结束再发；会话之间互相问。
- 49203351：“the thing that was most attractive was the seeming orthogonality of the tool … ‘**no integration just show me the terminal output of my program**’ is an option, and a useful one!”
- 49203979：试过 Emdash 和 Superset，只有 herdr “did a decent job rendering Claude code UI and didn't randomly crash and could run on a remote server”。
- 49205397：“I find **myself to be a huge bottleneck**, having to do technical design and design reviews.” 48718093：“I easily manage 4 sessions in parallel … while 2 was max in the past. **The bottleneck now is only in review and decision making.**”
- 49204050（反方）：“I suspect the entire category will be folded into Claude Code and Codex … that will do 80% of the job at 0% of the cost.” 只剩“tiny minority who wants different harnesses”。
- 49207016（反方）：“There is no business model here.” 49205222：“They will all fail unless they're acquired.” 对自托管、无融资的 Kiteline，这反而是优势。
- 49209571（Moshi）：推送要把对话内容发到对方服务器，“unsuitable for me at my job … It would be sufficient to just get a ‘Agent needs your attention’ push.”
- 49203412：换回 tmux，因为 herdr 里 MCP 登录状态和普通终端不一致。又一例“环境不像我自己的终端”。
- 47091352（cmux）：自动把最近通知的标签排到最前，“makes the keyboard shortcut for a given conversation change all the time, which is a **cognitive burden**”。提醒列表不应改动人已经记住的位置。
- 49206126：“the most important thing a tool can do, other than its job, is provide a **static experience until the user opts to change it**.”
- 47082048（cmux 作者）：“it's like we're moving towards an IDE but starting from the opposite direction.” 用户回答：“My two cents - don't do it.”
- 给 review 的外部事实【源码】：cmux 已有 `cmux diff --last-turn`（macOS，本机），基准由各家 agent 的 hook 在提交提示词时写入 `agent-turn-diff-baselines.json`，不走程序中立的信号；e704a776a（2026-09-27）修过一次卡死：未跟踪目录很大时每次记录几十万条路径，现在每条记录上限 512 项，超出就不再报告新增文件。

### claudecodeui / CloudCLI 1.37.14（端口 8168，独立 HOME；桌面端是普通 tmux 里的 `claude --permission-mode default`）【实测，2026-12-24，手机为 Chromium 模拟】（相关方：continuity、review、collab）

- 安装 81 s、`node_modules` 1.5 GB。首次使用必须填 git 姓名和邮箱，并写进**全局** `git config`（与“尊重本机习惯”相反）。引导页说 “Claude CLI is not authenticated”，而同一环境里 `claude` 能正常工作（我的环境不是普通登录方式，可能是特例）。
- 优点要承认：外部终端里启动的会话会自动出现在列表里（靠监听转写文件）；最后总结的 Markdown 排版更舒服，但并排看（`shots/read-cmp.png`）同类答案在 Kiteline 49 列的原生 TUI 里也完整可读，而且一屏装得更多，差距比我预想的小；从对话到第一个 diff 只要 2 次点按，几个文件上下堆叠，不需要“下一个文件”。Kiteline 同一任务要 5 次。
- **断点一：看不到在等人。** 终端里 Claude 停在权限确认（hook 时间 1798085666.87），手机上列表是绿点，会话页看起来空闲、可以直接发消息，没有任何“正在等你”的标记。
- **断点二，最严重：从手机发话会把一个会话悄悄劈成两个。** 终端仍停在权限确认时，我从手机发了一句。CloudCLI 另起一个进程恢复同一会话并回答了；终端里的 Claude 毫不知情，仍在等待。随后在终端批准，转写文件里同一个父节点 `556d0f39` 出现两个子节点：`04:15:24 entrypoint=claudecodeui` 和 `04:15:50 entrypoint=cli`。手机页面把两条分支按时间拼成一段连续对话，**显示了一段任何一个 agent 都没有经历过的历史**。
  - 再验一次：对该会话 `claude -p --resume … --fork-session`，问“我是否让你回答过 pong”，答 **No**；问“你是否报告过 git stash 与 npm test 的结果”，答 **Yes**。也就是说手机上那段对话仍显示在页面里，但 agent 已经不记得。若我在手机上做的是一个真实决定，它就这样丢了【实测，一次】。
  - 上游知道这个问题：d1b09330（2026-09-28，修 #1148）写明 “the app renders a conversation the model was never sent”，并照着 CLI 的恢复规则重写了 141 行分支选择。我用的 1.37.14 已包含这个修复，重新载入页面后两条分支仍然混在一起【实测】。修复只处理同一父节点下两个**用户提示**的分叉；这里是“用户提示”对“工具结果”，没有覆盖【推断，依据提交说明】。这正是“读转写文件来重建对话”的长期代价：每个 CLI 的内部恢复规则都要跟着抄一遍。
- HAPI 的做法（杀掉 TUI、换成 stream-json）与 CloudCLI 的做法（并行恢复同一会话）是同一个问题的两种代价：只要手机端不是同一个终端，就必须在“夺走”和“分叉”之间选。Kiteline 的手机端就是那个终端，不存在这个选择。
- 顺带一例：Haiku 为确认失败是否早已存在，自己跑了 `git stash -q && npm test; git stash pop`。两个 agent 共用一个工作树时，这几秒里另一个 agent 的改动会从磁盘上消失。任何“这一轮改了什么”的快照都不能在这种窗口里拍。（review、collab）

## 与上一轮成果的关系（2026-12-24 读完 prior/ 之后）

prior/ 两份报告以读源码为主，写于 11-10 与 12-06；下面只写它们没有、或被新证据改变的部分。

| 旧结论 | 现在的证据 | 处理 |
| --- | --- | --- |
| “收到通知后两秒内批准是用户最在意的体验”（survey 第 3 项） | Claude 交互会话自 2.1.283 默认 auto；App Store 358 条较长五星评价里提到通知的只有 14 条；有人写的是反面：“C'est usant de devoir allow chaque commande… rester derrière le téléphone pendant 3h à appuyer sur Allow”（Orca 3★ fr 2026-11-13） | **推翻**：不应以审批为中心设计手机端 |
| C1（ping/pong 判活）做完后“解锁后几秒内显示断开或已经重连” | 已进 main；实测旧路径变黑洞时 **11.6–12.0 s** 才恢复，短时间内第二次断线则不再自动恢复（见下一节） | 目标没有达到，且有一个新缺口 |
| “尺寸由另一客户端决定时的提示：有人反映桌面变窄再考虑” | 我自己的实跑遇到；Moshi 用户同样抱怨 “when exiting the phone, layout on Mac or iPad does not reset”（3★ de 2026-09-02） | 触发条件已满足 |
| Tern“闭源、闭测” | 已在 github.com/stencil-hq/tern 开源，1.0 于 12 月发布，可以装、可以读 | 旧描述过时 |
| hapi/CloudCLI “一键审批”等能力的代价只算了代码量 | 实跑发现两者在手机上发话时，一个杀掉原终端，一个把会话劈成两支 | 见 HAPI、CloudCLI 两节 |

## 手机用户最常抱怨什么：App Store 评价【他人说法，公开 RSS，2026-12-24 抓取】（相关方：continuity、attention、review）

范围：10 个手机客户端（Moshi、Happy、Herdr、Orca、T3 Code、Rex、Paseo、Happier、Heeler、Vicoa），14 个地区，共 726 条。批评性评价取 4 星及以下且正文超过 50 字符的 128 条，按多语言关键词粗分类，一条可属多类，**没有逐条人工复核**。脚本 `scratchpad/field/rev.py`、`cls.py`。

| 类别 | 条数 / 128 |
| --- | --- |
| 连接、断线、恢复、配对 | 27 |
| 适配 agent 出错（Codex 不显示、权限点不动、命令崩溃等） | 27 |
| 价格 | 23（21 条来自 Moshi） |
| 输入（键盘、粘贴、按键栏、听写） | 22 |
| 看不清或布局错 | 21 |
| 隐私 | 6 |

五星且较长的 358 条里：提到终端/ssh/tmux 77，多家 agent 50，不在电脑前 50，多台机器 26，聊天 20，通知 14，**diff 或代码审阅 7**。

原话（评价标题或日期可在商店检索）：
- 断线：Moshi 1★ us 2026-09-07 “Why use mosh when it disconnects more often than ssh???… Just minimizing and reopening the terminal is enough”。Moshi 1★ kr 2026-09-28 “업데이트 될수록 불필요한 기능(좌측 에이전트 화면은 도대체 왜 있는건가요?…) 추가되고 기본적인 connection 이나 io 입력이 멈추는”，即“不断加没用的功能（左边那个 agent 列表到底有什么用），基本的连接和输入却常停住”。Orca 1★ de 2026-10-11 “it just disconnects so often mid session… unusable like this”。
- 自绘界面替换终端：Orca 2★ jp 2026-07-25 “突然独自のUIに差し替えられた…ステータスラインやエージェントの状態などが不透明になり突然使い物にならなくなった”，即“突然换成自绘界面，自己定制的状态栏看不到了，一下子没法用”。
- 反例，喜欢聊天界面：Moshi 4★ jp 2026-08-08 “チャットモードから離れたくない”（不想离开聊天模式）。
- 接管冲突：Moshi 4★ us 2026-04-30 “it does take over your approval prompt… you can't approve locally until it times out from your device”。
- 不经同意装 hook：Moshi 1★ us 2026-12-02、2026-10-24（后者指 hook 把提示词片段传到开发者服务器）。Happy 1★ us 2026-04-16 与 T3 1★ us 2026-11-24 都因遥测离开。

读法：**手机端的胜负在“回来时是不是马上能用”和“能不能顺手打字”，不在通知和审批，也没有人因为能在手机上看 diff 而给五星。** 偏差：App Store 只有 iOS，愿意写评价的人不代表重度用户，Kiteline 也没有原生应用。

## 新的外部事实与历史（补齐第一轮遗漏）

### Orca：三个月里从“终端优先”变成“聊天优先”，再变成“bot 优先”【源码：git log，`GIT_NO_LAZY_FETCH=1`】

| 月份（2026） | 提交 | 标题含 chat | 其中 fix/perf/revert | 含 bot | 含 terminal/pty |
| --- | --- | --- | --- | --- | --- |
| 08 | 2055 | 71 | 56 | 1 | 327 |
| 09 | 2477 | 263 | 177 | 1 | 297 |
| 10 | 6148 | 711 | 338 | 0 | 706 |
| 11 | 8439 | 1118 | 646 | 544 | 605 |
| 12（至 24 日） | 10120 | 1321 | 1017 | 890 | 744 |

- 10-30 Chat UI 离开实验（76cf164cf96），11-18 新用户默认 Chat（65363a00d15）。README 首句现在是 “Bots inside your agent IDE.”
- **这是反对 Kiteline“终端为核心”的最强外部证据**：样本里最大的一家用默认值投了票。反面证据：它为此 12 月的 chat 提交里 77% 是修补；用户最高票的 30 条需求里，最多的一类是 IDE 能力（内嵌 VS Code +75、LSP +62/+48/+47、编辑器键位 +38、跳转定义 +37、blame +37），其次是多账号（+66/+47/+42/+36）和多仓库（+124/+47/+46），最高单条是多窗口 +153；“Chat-based UI” 只有 +31。顺着票走会走向 IDE。
- 多仓库 diff 是 Orca 用户第二想要的东西，Kiteline 按仓库发现的 Git 面板已经在这个位置上（相关方：review）。

**测试的一次大清理和反弹**（相关方：subtract）。2cffdeda72c（2026-11-21）一次删掉 6,023 个测试文件里约 93%，并在 AGENTS.md 写下 “**Tests are the exception.** Prove a change by running it… not by committing a test”。我按文件树逐日数（文件名含 .test./.spec./.e2e.）：

| 时点 | 测试文件 | 代码文件 |
| --- | --- | --- |
| 11-01 | 16,218 | 39,853 |
| 清理提交之前 / 之后（11-22 UTC） | 6,047 / **423** | — |
| 11-24 | 945 | — |
| 11-27 | 1,633 | — |
| 12-01 | 2,537 | 36,103 |
| 12-12 | 6,106 | 43,151 |
| 12-24 | **8,680** | 49,108 |

规则一直还在（AGENTS.md:16），测试 32 天里仍涨到清理后的 20 倍，超过清理之前。由 agent 写的代码库里，“少写测试”只写成规矩拦不住。Kiteline 现在测试约 7.8 万行，与 `packages/*/src` 约 7.7 万行相当，且 AGENTS.md 要求 “Add focused behavior tests for changed contracts”。【推断】独自维护要控制的是增量的机制（谁有权加、何时过期），不是一次大扫除。

### 其他
- **Orca 无头服务器可以跑**：`orca-server-linux-x64.tar.gz` 60 MB，解开 185 MB，`orca-ide serve --port 8167 --bind 127.0.0.1` 十几秒就绪，空闲约 520 MB 内存。Linux 上没有浏览器客户端时只能由桌面版或手机配对使用，本机没有图形桌面，**没有跑同一任务**。
- Orca 的人类决定点：`orchestration gate-create --question … --options`、`ask` 默认立即返回 `pending: true`。d9348ff5290（11-27）修的是“两个答案互相覆盖”，现在第一个答案有效，后来的不同答案报 `answer_conflict`。（collab）
- 名单外出现的“回来时帮我接上”动向，都在最近两周：Ovis a0a3b804f（12-20）把各家 agent 自己的 recap 摆到消息框上方；Orca 2622d555979（12-23）把离开期间的更新折成一行一条；Ovis 08cdc15a8（12-23）给二十来个“没人数过的功能”补计数，因为 “Which features to keep should follow from what people do with them”。
- 更正：Codex 手机控制支持 iOS **和 Android**，主机须是装了桌面版的 Mac 或 Windows，不能从 CLI 设置；Cursor 的手机文档现名 “Grok Build”，明确没有编辑器、终端和文件浏览。
- HN 44878650（Omnara 发布帖）stavros 44881578：“My problem isn't running the agents, I have an SSH terminal that supports tabs on my phone. **My problem is QAing and reviewing the code all these agents write, and none of these tools solves that.**”（review）与上面“五星评价几乎不提 diff”合起来读：需求被说出来了，但还没有人做到让人因此留下。

## 别的行业怎样监督许多并行的过程（相关方：attention、review）

只留下能改变设计判断的，且注明证据强度。

1. **一人多无人机：瓶颈是重新建立状况，不是批准。** Cummings 与 Mitchell（IEEE TSMC-A 38(2), 2008，摘要，**未读到全文**）：把等待时间算进模型后，一人能管的数量最多下降 67%，主因是失去状况认知；换成“只在例外时介入”的高度自动化后，这一项仍让容量下降 36%。对应到现在：auto mode 就是“例外管理”，它减少了批准，但“回来之后弄清楚发生了什么”的成本还在。来源：dspace.mit.edu/handle/1721.1/90280（检索摘要）。
2. **空管的纸质进程单：飞机的状态归雷达，“我还欠它什么”归纸条。** 管制员用错开摆放的方式标出要处理的，用递交纸条转移责任。Mackay（TOCHI 2000）四个月田野研究的结论是好几次自动化尝试因此失败。Kiteline 的 OSC 7501 是雷达，没有任何东西代表纸条：程序报 done 之后，“我看过了”“我还没决定”“这个留到晚上”都无处可放。
3. **ICU 报警**：儿科病房视频研究里可行动的报警不到 1%，之前无效报警越多，响应越慢（Bonafide 等，JAMA Pediatr 2017；PSNet 摘要），也有研究没有重复出短期效应。说明状态不能多报，不说明该用什么形式。
4. **通知分批**：Fitz 等 2019（237 人，约两周，自报）一天三批最好，每小时一批几乎无益，**全部关掉反而更焦虑**。支持“回来时一次看完”，不支持“完全不提醒”。

来源链接：[MIT DSpace](https://dspace.mit.edu/handle/1721.1/90280)、[Mackay PDF](https://www.lri.fr/~mackay/pdffiles/TOCHI2000.SaferPaper.pdf)、[PSNet](https://psnet.ahrq.gov/issue/video-analysis-factors-associated-response-time-physiologic-monitor-alarms-childrens-hospital)、[Fitz 2019](https://scholars.duke.edu/publication/1402953)。

## 恢复延迟：手机醒来后多久能看到活的终端【实测】

起因：10 个手机客户端的 128 条差评里，连接与恢复并列第一（27 条）。上一轮的 C1 已让事件连接能判死，但没有人量过“用户从口袋里拿出手机到看见新输出”要多久。

做法：Chromium 经过一个 TCP 代理连到产品；终端每 0.2 秒打印一次时间戳；页面隐藏 15 秒，期间把旧连接弄坏，再切回前台，量到第一条新时间戳出现为止。脚本在 `research/prototypes/field/recover.mjs`、`twice.mjs`。

- **黑洞**：旧连接既不断开也不通。模拟换 Wi-Fi、NAT 过期、系统挂起后的半开连接。
- **重置**：旧连接直接收到断开。

| 情形 | Kiteline 0.5.0 | Kiteline + 原型 | Ovis 0.5.19 |
| --- | --- | --- | --- |
| 黑洞，醒来到新输出 | 11.6、11.7、11.7、11.9、12.0 秒 | **1.95、1.88、1.80 秒** | 6.3、12.4 秒 |
| 隐藏期间被重置 | 0.14–0.16 秒 | 0.17–0.21 秒 | 0.24、0.42 秒 |
| 可见时连断两次，间隔 3 秒 | 第一次 1.7 秒；**第二次 40 秒内没有恢复**，停在“Connection closed / Reconnect”，要手动点 | 1.67、1.73 秒 | 0.42、0.45 秒 |
| 间隔 9 秒、25 秒 | 1.7–2.0 秒 | 1.6–1.8 秒 | 0.28–0.54 秒 |

**原因【源码】**
- 11.7 秒 = 探测无应答等 10 秒（`browser-connection.ts` 的 `unansweredProbeTimeoutMs`）+ 固定重连延迟 1.5 秒 + 重建。页面刚从长时间隐藏回来，与一直可见时用的是同一个 10 秒。
- 第二次不恢复：终端的自动重连资格用掉一次后，要等“终端就绪后又收到 `pong`”才恢复（`docs/design/protocol.md` “WebSocket 连接”一节，有意为之）。`pong` 只来自 15 秒一次的周期 ping 或切换可见性，所以恢复后的头十几秒里再断一次，就停在手动按钮。电梯、地铁、Wi-Fi 切蜂窝正是连续断两次的场景【推断】。

**原型**（`research/prototypes/field/wake-recovery.patch`，三个文件约 54 行新增，基于 4c7361a，对当前主检出 `git apply --check` 通过）
1. 隐藏超过 5 秒再回来，这一次探测只等 4 个实测往返时间，下限 1 秒、上限 3 秒；判死后立即重连。
2. 终端恢复就绪后马上发一次 ping，让资格由真实的 `pong` 重新取得。规则本身没有改，只是不再等下一个周期。
3. 防循环：60 秒内第三次自动恢复起，推迟发这个 ping（2 秒起翻倍）。人为让终端每次就绪 1.5 秒后就断，60 秒内：现版本 1 次后停下，原型 3 次后停下，都落在手动按钮，没有形成循环【实测】。
- 上表的原型数据来自固定 1.5 秒的第一版；第二版的慢链路数据见下。相关的 4 个既有测试文件 76 项通过；没有写新测试，没有跑整套。

**五个对手独立踩过同一个坑【源码、提交说明】**
| 项目 | 日期 | 说法 |
| --- | --- | --- |
| HAPI a794be08 | 08-15 | “A suspended mobile tab can lose its SSE connection without the browser ever noticing” |
| Ovis c02384335、77097df3a | 12-05、12-06 | Wi-Fi 切 5G、NAT 过期、短暂后台都会让连接“仍显示 OPEN”；按往返时间定探测期限，4 个往返、1 到 3 秒 |
| Ovis 421231367 | 12-22 | “A phone that was locked often comes back with a socket that reads open but is dead”；6.1 秒降到 2.1 秒 |
| cmux 20e91253f | 12-12 | iOS 长时间后台后重拨半开会话 |
| Tern `client.rs:1250` | – | 醒来后只容忍 1500 毫秒 |

Ovis 在 **Android 16 模拟器**上的测量（77097df3a 提交说明）回答了我最担心的问题：普通切后台约 5 秒后系统会直接断开应用的网络，连接是“重置”，回来 0.1–0.4 秒就好；半开连接是“the one slow case”。所以 11.7 秒**不是每次都发生**，但锁屏、换网时会发生。我用的 Ovis 0.5.19 还没有 12-22 的修复。

**最强反对理由**
- 探测期限太短会误杀慢链路上的活连接，代价是一次重连。Ovis 自己列出了这个代价：醒来后首次应答超过 2 秒的活连接会被替换。
- 局限：桌面 Linux 上的无头 Chromium，隐藏页的 JS 仍在运行；真手机会冻结页面、可能直接丢弃整页。样本每格 2 到 5 次，机器同时有别的任务。**我没有在真 iOS 或真 Android 上验证。**

**对 Kiteline 的含义**：这是我目前见到的性价比最高的一处。它不加界面、不加概念，改的是每天发生很多次的那一秒。**什么会让我放弃第一点**：维护者在自己的手机上记录一周，醒来后探测超时的次数接近零。第二点（短时间断两次就停住）与此无关，仍然值得修。相关方：continuity。

## 环境隔离更正（2026-12-24）

主 agent 要求：试验用的 claude 会话要禁掉跨会话工具。更正前我启动的会话（Kiteline、Ovis、HAPI、CloudCLI、agent view 各组）都没有禁。处理：停掉全部未禁的会话，在四个隔离 HOME 的 `settings.json` 里 deny `SendMessage`、`ListAgents`、`RemoteTrigger`。检查了这几组的全部 10 份转写：没有调用过这两个工具，也没有匹配到来自其他会话的消息，所以**已有对照没有发现污染**。局限：入站消息只按几种文字特征匹配，格式不同会漏掉。

## 厂商方案亲手试：Claude Code 自带的 agent view【实测，2.1.357，haiku，Linux】

同样的 duration-kit 任务，在 `claude agents` 里连派两件。

| | 观察 |
| --- | --- |
| 派活 | 在一个输入框里打字、回车、再打下一件。不用选目录、分支、终端。两件从派出到完成 17 秒和 21 秒，各自提交在 `.claude/worktrees/` 下的独立分支，主目录保持干净 |
| 看进度 | 按“等你回答 / 工作中 / 已完成”分组，每行有一句话结果和耗时；空格就地预览并回复 |
| 验收 | **没有任何 diff 或合并入口**，`?` 列出的快捷键里也没有。看完一句话总结，要自己去找分支 |
| 关掉再开 | 杀掉整个 tmux，后台会话照常；在 Kiteline 的终端里重新打开，列表原样回来 |
| 范围 | 只有 Claude，只有这台机器 |

**放进 Kiteline 里用，比单独用好。** 在 Kiteline 终端里运行 `claude agents`：桌面和手机都直接可用，手机上点一行就进入会话，点选项就能回答问题（Chromium 手机模拟，412×839）；右侧 Git 面板的仓库菜单和分支列表自动认出两个 agent 自建的 worktree，验收入口正好补上厂商缺的那一段。没有任何适配代码。

**但 Kiteline 的状态会变瞎。** 只开着列表时，有一个会话在等我回答：
- 标题写着 `1 awaiting input · claude agents`，Kiteline 的标签栏显示了它；
- `terminal list --json` 的 `programStatus` 是 `null`，侧栏没有徽标。点进那个会话后才变成 `blocked`。
- 也就是说，厂商把 N 个会话收进一个终端后，“每个终端一个状态”的模型只看得到当前打开的那一个。没人看着时的情况见下一段。

**没人看着时，默认什么都收不到【实测，抓了原始输出】**

| Claude 设置 | 后台会话开始等人时，agent view 写给终端的东西 | Kiteline |
| --- | --- | --- |
| 默认（`preferredNotifChannel: auto`） | 只有标题变成 `1 awaiting input · claude agents`。没有 OSC 9、777、7501，也没有响铃 | 45 秒后侧栏仍无角标 |
| 改成 `ghostty` | 另发 `OSC 777;notify;Claude Code;license file question needs your input: answer: Should I add a LICENSE file…(Yes… · No…)` | 角标出现，计入“完成或有通知”（绿色），不是“等待” |

- 原因：Claude Code 默认只对认得出的终端（Ghostty、Kitty、iTerm2）发桌面通知，其他终端“什么都不发”（官方 terminal-config 文档）。Kiteline 里 `TERM_PROGRAM=tmux`。
- 普通 `claude` 会话不受影响，走 OSC 7501。受影响的是 agent view，以及任何只靠 OSC 9/777 而不支持 7501 的程序的同类自动判断。
- 最便宜的补法是使用指南里一行设置。Kiteline 的指南现在没有提（搜过 `docs/`）。我不建议冒充别的 `TERM_PROGRAM`。

**对 Kiteline 的含义**：厂商在“派活和看进度”上已经做得比第三方好，不值得追。它明确留空的是：跨厂商、跨机器、手机上同一个画面、看代码改了什么。Kiteline 现在正好都站在这几处。相关方：attention（一个终端里有多个等待者）、review（agent 自建的 worktree 是验收对象，而且用户没有登记过它们）。

## 厂商的跨会话消息：用户反应与含义（主 agent 的线索）

**事实【官方文档】**（https://code.claude.com/docs/en/cross-session-messaging）：2.1.224（2026-08 上旬）起默认开启，同机会话走本机套接字，跨机和云端走 Anthropic 服务器；Claude 可以不经要求主动发；收件方可设 `crossSessionInbound` 为接受、扣留、拒绝；还能订阅“对方空闲时告诉我一次”。发件上限从 10 条、20 条一路放到 100,000 条（changelog）。

**用户反应【他人说法】**（HN 49222824，173 分，71 条评论；GitHub 搜索）
- 最多的一类是“我早就自己做了”：tmux send-keys、共享 markdown、IRC、Telegram、Redis 总线。49237212 总结得很准：“most of the comments are some form of ‘oh I already built this for myself’”。
- 正面里最重的一条：50367876 “I just run one session per repo and they talk to each other directly… **eliminated the need for orchestration tools**.” 50373638（Conductor 停摆讨论）：普通 Claude Code，一个 worktree 一个会话，互相发消息，一个协调者派活，“fills the multi-agent gap pretty well”。
- 未被满足的：49229756 “But what if I use parallel agents from different harnesses? Then I probably need to build my own communication tool”。
- 担忧：49244722 “This totally breaks sandbox / VM isolation if you have Remote Control enabled”；49228661 把它比作远程代码执行。GitHub 上的问题集中在**送达不可靠**（#86012、#86069、#86275：显示已发送，实际落在输入框里没提交，或收件会话卡住 15–20 分钟），不是“被打扰”。
- 我没有找到用户抱怨“收到不请自来的消息”的帖子。没找到不等于没有；本项目自己就误发过一次。

**含义**
1. 同厂商的多 agent 协作已经免费自带。第三方若只提供“让 Claude 们互相说话”，没有存在理由。
2. 剩下的空位是**跨厂商**。411 份配置自述里有 111 份同时提到 Claude 和 Codex，这个空位是真的，但用户普遍用几十行脚本就填上了，价值不高。Kiteline 的 `terminal send` 已经够用，应当做到可靠（collab 发现 Codex、Gemini 上回车没有提交），不必做成消息系统。
3. 厂商自己也栽在“显示已送达、其实没提交”，与 collab 的发现同类。**可靠的送达确认比更多的协作概念值钱。**

## 411 份真实配置自述：重度用户到底在用什么【他人说法，我手工归类】

来源：Ask HN “What's your current AI agentic setup?”（50366117，2026-11-04，573 分，716 条有效评论，其中 411 条直接回答）。上一轮报告没有用过它。样本自选、偏英语和爱折腾的人，提到不等于天天用；下面是对 411 条直接回答的关键词计数，工具名可能有零星误判。

| 提到 | 条数 | 提到 | 条数 |
| --- | --- | --- | --- |
| Codex / Claude Code | 125 / 124 | herdr | 34 |
| Claude 和 Codex 都提到 | 111 | tmux 或 zellij | 20 |
| VS Code、Cursor、Zed 等编辑器 | 84 | Orca | 12 |
| 审阅（review，多数指让另一个模型审） | 68 | cmux / Conductor | 3 / 3 |
| 沙箱、虚拟机、容器 | 47 | 通知 | 7 |
| worktree | 15 | diff | 6 |

**手机**：逐条读过后，约 30 人（7%）明确从手机或平板驱动 coding agent。

| 方式 | 人数 | 例 |
| --- | --- | --- |
| 厂商自带（Claude remote control、Claude/Codex 应用） | 10 | 50374270 “nowadays i just launch claude remote control and just talk to it through my phone” |
| 第三方应用（Orca 3，T3、OpenChamber、Collie 各 1） | 6 | 50379466 “Now I hardly open my laptop” |
| Telegram、Slack 机器人 | 5 | 50378776 |
| 自己写的 | 5–6 | 50377945：tmux 会话跨桌面、笔记本、服务器，手机跟进，“got tired of juggling that, so I built Hangar” |
| 纯 SSH/mosh | 2 | 50374380 |

**最像 Kiteline 目标用户的一句**：50376357 “Tmux for remote access and session durability. I'd prefer to find a setup where I could **access the same session through a web interface and seamlessly switch back to TUI**.” 这正是 Kiteline 的样子，他不知道有这个东西。

**瓶颈自述**：50381009 “The bottleneck is me understanding what code is going in”；50385630 “I don't want my knowledge of the system to degrade rapidly”；50387527 “I don't see how I could add more without being overwhelmed”；50370886 “I used to work with up to 6 Claude CLIs in parallel and couldn't go further”（因为 walls of text，于是自己做了折叠的画布）。

**回到朴素**：50380973 “back to just the default coding apps”；50379808 试过 Paseo、Kepler 后 “just going back… all you need are Git worktrees and a decent OS environment”；50378115 从 cmux 换到 Rex：“I realized I only used two features of cmux: tabs and workspaces… starting to be bloated”。

## 一次天然实验：Conductor 被收购，用户为什么走、去了哪【他人说法】

2026-11-04 Conductor 宣布加入 Meta，关闭新注册，云服务限期停止；几天后公告改成 “Plans have changed! We'll still be developing Conductor”（https://www.conductor.build/announcement）。HN 50369503（222 分，228 条评论）集中说明了人们早先为什么离开：

| 离开的理由 | 原话 |
| --- | --- |
| 要用自己的多台机器 | 50369888 “I only migrated to Orca when I needed better multi-machine control, and remote control”；50371299 “i ultimately wanted to use my own networked devices to do work, so i moved to herdr and then ultimately to t3 code” |
| 要在手机上接着本机会话 | 50372452 “didn't support mobile app working with local instances… I'm extremely productive on mobile”；50376205、50377647 换到 Paseo，理由都是手机加开源 |
| 怕被收购 | 50388360 “at least it might survive the founders getting acquihired since it's open source”；50376199 同意 |
| 其实不需要 | 50371914 “I just use the official cli + desktop apps now. tmux + a bit of custom scripting works wonders”；50374171 “no different from Claude Code Desktop now, aside from multiple harness” |

- 离开后仍不满意的一点又是连接：50372452 “sometimes it **loses connections to workspaces in a way that is hard to recover**”。
- 反例：50371064 “used Orca for a week and then went back to Herdr… a lot of UI bugs”。功能多不等于留得住。
- 注意：这类帖子里有大量创始人自荐，我只取了非利益相关者的自述。

**对 Kiteline 的含义**：离开者的前三条理由正好是 Kiteline 的出身：自己的多台机器、手机上是同一个会话、开源自托管。**它不缺方向，缺的是这三件事做到不出错。** 最强反对理由：同样三条理由也把人送去了 Orca、Paseo、T3 Code，它们已有几万到十几万星；Kiteline 的差别只在“同一个终端，而不是另一套聊天界面”，而多数人并没有把这点说成理由。

## Collie：与 Kiteline 手机端同一需求的另一条路【源码，AltanS/collie 3ba749cd，未实跑】

自托管 PWA，给 herdr、Rex、tmux 等配手机端；单人主写；2026-06-28 起，1.8k 星。它是我找到的、处境与 Kiteline 最像的项目：一个人维护、自己每天在手机上用、不经应用商店。它选了相反的路：**不跑终端模拟器（ADR 0008），把屏幕文字识别成按钮和聊天**。

**代价可以数出来**
- 8,576 个提交，不到六个月，约九成出自维护者一人（含 agent 代写）；10 月 2,693，11 月 3,579。
- CHANGELOG 约 1,889 条，**686 条（36%）点名某个具体 agent**。40 条点名某个 Claude Code 版本，涉及 25 个不同的 2.1.x（278 到 353 之间）。例：2.1.346 去掉提示前的一个星号，手机就发不出消息；2.1.330 改了倒计时用词，点“批准”被拒；2.1.339 换了提问样式，卡片消失。（按正则统计；其中少数是“在某版本上验证过”，不都是故障。）
- 用户侧的说法一致：50378856 “herdr/collie are confused by the current subagents”。
- Kiteline 不解析屏幕，这 36% 一条都没有。这是“不适配特定 agent”最硬的一份外部账单。

**它从真实手机使用里学到、而我们可以直接拿走的四条**（各有决策记录，且多数是推翻自己后的结论）
1. **列表不按紧急程度排序**（ADR 0063、0147）。最初把等待的排在最前并随轮询重排，“while the thumb was already moving: a wrong tap opens another terminal”。现在位置固定，紧急只做标记，另有一行汇总可跳到第一个等待者；手指按着时列表不动，抬起后再等 300 ms。（attention）
2. **“看过”只有一份，存在 server，跨设备共享；只有在本产品里打开才算看过**（ADR 0003）。桌面上焦点扫过不算，因为“误清一次的代价是漏掉一个 agent，误留一次的代价是多点一下”。（attention、review）
3. **不确定时由人决定，不要替人拒绝**（ADR 0142，2026-11-16）。约 30 条记录、几个月时间都在加“发送前后核对屏幕，不确定就拒绝”，最后整体反转：产品只能拒绝自己代劳，不能拒绝看着屏幕的人。唯四的硬限制：不往权限提示里塞消息，不把密钥发进普通输入框，不自动重发，别的 agent 的消息不盖住人的草稿。（collab：做送达确认时，回执要诚实，但不要变成关卡）
4. **两个 agent 会互相道谢到上限**。它在给 agent 的说明里写明“只回答问题，不回执”。（collab）

**它走偏的地方**：手机遥控器长出了 agent 间消息、多机编队、插件系统、数学排版、语音引擎、12 种语言、主题格式；210 份决策记录，66 份已被取代。9 月承诺“什么都不收集”（ADR 0034），11 月改为默认开启的匿名计数（ADR 0129）。**每一步都有理由，合起来就是一个人每月三千次提交。**

**对 Kiteline 的含义**：同一需求下，“终端本身就是手机界面”省掉了三分之一以上的维护，代价是没有大按钮和聊天排版。应当借它的行为规则（1–3），不借它的识别层。**什么会推翻这个判断**：若真机上 49 列的原生 TUI 读起来确实难受到用户不愿用，识别层就有了价值；差评分类里可读性占 21/128，不是零。

## Rex 正式开放的讨论：与 Kiteline 本质相同的产品，人们因为什么上瘾【他人说法】

HN 50749139（2026-12-03，1,122 分，383 条）。Rex 是原生终端加常驻 server 加 iOS，免费、闭源、不锁 agent，核心体验和 Kiteline 一样：**同一批终端，在哪台设备上都是它**。上一轮没有这份材料。

**让人不愿退回去的只有一件事，而且要接上第二台设备才会感到**
- 50754354 “I've been using rex on my macbook for a couple months, and **wondered what's the big deal. This week I connected my desktop and phone… now I see what all the fuss is about**.”
- 50751949 “tmux for **when I forget to launch my session**… even that small bit of friction is gone… I can kick off a command, lock my phone screen, drive to my kid's daycare, and my session is right there waiting for me. It's magic.”
- 50756236、50756342 同一点：“**without having to remember to attach**”。
- 50750554 “It's kind of like Tailscale, there's no going back.”
- 50753051 手机端：“feels more **reliable** than all the others i've tried, which always seems to have a **finicky UI mapping of the terminal experience**”。这是对“手机上就该是同一个终端”最直接的外部支持。50750592 也强调 “directly via the tty”。

**它没有、而 Kiteline 已经有的**
- 浏览器：50751713 因为用 Chromebook，自己重写了一个 server 只为 “a good web experience”；50758038 “I miss having a good remote web interface”。
- Android：至少 4 人追问，官方回答“存在但未开放”。Linux 桌面端未发布；iOS 端要求 iOS 26（50759945）。
- 开源、不依赖风投：50754084、50750370、50752338。
- 即：**Rex 的空位恰好就是“网页”能一次补齐的那几个平台**。

**没被说服的人**
- 50753419、50768357 试过后回到 herdr，“I don't see the appeal”；50751517 “emperor's new clothes vibes”；50753957 “mosh + zellij… killer combo”。
- 50750801 “after using T3 code I'm having a hard time going back to TUIs”（要公式、图表、可交互 HTML）；50750769 同向。50753291 “then the claude mobile app and remote control happened”。
- 50751795 跨大西洋希望有 mosh 式的延迟补偿。

**对 Kiteline 的含义**
1. 上瘾点是“**不用提前准备**”：任何终端天生就在所有设备上，而不是“记得在它里面开”。Kiteline 现在要求终端从 Kiteline 创建。continuity 的接管原型正对着这一点，这批原话支持把它排在前面。
2. 单设备用户感觉不到价值，第二台设备接上才有。首次体验应尽快走到“手机上看到刚才那个终端”，而不是先展示功能。
3. 与 Rex 比原生手感会输，不要比。能赢的是浏览器覆盖、开源自托管，以及 Rex 没有的验收（文件、Git、diff）。
