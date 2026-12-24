# attention：一个人带许多 agent 时，注意力怎样用

> 长期子 agent `attention` 的工作文档。端口 8120–8129；原型与脚本在 `research/prototypes/attention/`；录制与临时物在 `/tmp/claude-0/s/719184418406/scratchpad/attention/`（下文 `$A`）。
> 证据标记：【实测】【源码】【他人说法】【推断】。手机均为 Playwright 的 Pixel 7 模拟（Chromium），**没有真实 iOS / Android / macOS / Windows 设备**。

## 0. 接续提示（压缩后先读这里）

- 第 1 轮。实验台：`attn-new`（8124，原型，`$A/proto`）与 `attn-old`（8125，主检出）成对跑同一脚本；假模型端点 8121（`$A/fake.sh`）。起任何东西前 `. $A/cleanenv.sh`。
- 仿真 agent：`agent_sim.py`（真实标题、OSC 7501、1004、数字菜单，带时间戳日志）；驱动库 `$A/lab2.py`；焦点聚合测试 `$A/presence.mjs`；recap 对照 `$A/recap2.py`。

## 1. 检测这块不用做

1. **“programStatus 为 null”是容器假象**【实测】。单变量二分（`$A/envbisect.py`）：8 个候选变量里只有 `CLAUDE_CODE_DISABLE_TERMINAL_TITLE` 让 7501 消失。
2. **协议已经成为默认**【实测，除 Claude 外都接脚本假模型端点；TUI 是真实的】：

| CLI（版本） | 默认发 7501 | working / blocked / done / error / idle | blocked 带原因 | 一行说明 msg | 标题 | 缺口 |
| --- | --- | --- | --- | --- | --- | --- |
| Claude Code 2.1.357 | 是，先查询再发（2.1.294 无，2.1.295 起，2026-10-08） | 全 | permission / question / 无（插件弹窗） | 有，含问题与选项 | 任务摘要 | 无明显缺口；中断 0.1 s 回 idle，子 agent 有子记录并清理，后台 shell 仍 working，/compact 正确 |
| Codex 0.180.0 | 是，不查询（0.160 无，0.165 起，10-27） | 全 | permission | 无 | 线程名；等待时 `[ ! ] Action Required` | **非阻塞提问期间仍报 working**，只有标题变（见 §1.4） |
| Copilot CLI 1.0.129 | 是，包在 tmux passthrough 里（xterm 解析器照样认） | 全 | permission | 无 | 任务名 | 信任目录不报；单次 Esc 后不回 idle |
| Qwen Code 0.31.0 | 是 | 全 | permission / question | 有 | 有 | – |
| pi 1.11.0 | 是，先查询 | working / done / idle | – | – | 有 | 400 错误时一直重试、保持 working |
| Kimi Code 2.9.1、2.11.0 | **在 tmux 里不发** | – | – | – | 首条提示词 | 随包的 pi-tui 见到 `TMUX` 就不查询（`main.mjs` `multiplexerWithoutQuery`），`PI_PROGRAM_STATUS=1` 可强制。直接终端里会发（orca 实测 2.6.3） |
| Gemini CLI 0.74.1 | 否 | – | – | – | `◇ Ready / ✦ Working… / ✋ Action Required` | 只有标题 |
| opencode 1.19.6 | 否（2.x 已支持，他人说法） | – | – | – | `OC \| 标题` | 只有标题 |

   orca 自己维护的支持矩阵（`src/main/agent-hooks/README.md`，2026-11-17）还列出 Grok、oh-my-pi、Kiro、Qoder【源码】。复现：`$A/others.py NAME WAIT …`，时间线用 `ptyrec.py FILE.jsonl` 看。
3. **启发式不值得**【实测，17 段录制 1358 s，`heuristics.py`】：

| 判据 | 召回 | 精确 | 误叫 | 漏叫 |
| --- | --- | --- | --- | --- |
| 静默 1 s | 81% | 93% | 17 | 3 |
| 静默 3 s | 66% | 95% | 9 | 17 |
| 静默 10 s | 45% | 99% | 0–1 | 48 |
| CPU < 5% | 77% | 88% | 22 | – |
| 没有新子进程 | 99% | 86% | 17 | – |
| OSC 7501 | 84% | 97.5% | – | 全部来自不发送的 gemini / kimi / opencode |

   已发送 7501 的 CLI 上接近 100%，中位延迟 0。局限：等待段偏短；Claude 的真值就是它自己的 7501。规则类检测的维护量：herdr `src/detect` 8.5 个月 99 次提交、22 份清单、6,633 行；Paneflow 改用 7501 时删掉 12,417 行；orca 标题含 hook 的提交 2,299、notification 627、agent status 455【源码】。
4. **唯一真实的新缺口：非阻塞提问**【实测】。Codex 的 `request_user_input_async` 问完继续干，约 30 秒后按自己的假设走。7501 保持 working，Kiteline 显示“运行中”，问题随回合结束消失。它同时改标题；**若终端失焦还会响 BEL**（§2）。两者都不需要适配 Codex。
5. 残留问题：shell 里的程序被 `kill -9` 后 `working` 会留到下一个提示符（设计文档已写明）。

## 2. 核心发现：Kiteline 只做了一半的“状态协议”

7501 让程序告诉人“我怎样了”。反方向也有一个二十年的标准：终端焦点（DECSET 1004，`CSI I` / `CSI O`），让程序知道“有没有人在看我”。**Kiteline 从不告诉程序**【源码】：`packages/shared/src/terminal/index.ts:154` `forwardUserInput` 只转发 `wasUserInput === true`，xterm.js 的焦点上报被丢弃；`packages/shared/src/terminal/node.ts` 的 tmux preset 也没有 `focus-events`。

实测 8 个 CLI 有 7 个启动时就打开 1004（codex、kimi、copilot、qwen、gemini、pi、claude；opencode 没有）。在 Kiteline 里它们全都一直以为你在看。

### 2.1 说出“你走了”之后，程序自己会做什么【实测】

- **Claude Code：为你写好回来时要看的那一句。** 同一脚本三路对照，离开 330 s（`$A/recap.py`、`$A/recap.out`）：
  - 现状（无焦点上报）：没有 recap。
  - 注入 `CSI O` 或打开 focus-events：屏幕末尾出现 `※ recap: Goal: fix the bug in calc.py, where add() subtracted instead of adding. That is done, and nothing is committed. Next, review the one-line change in calc.py.`
  - 文档条件：离上一回合 ≥3 分钟、终端失焦、至少三轮，不超过 400 字，默认开启，不在非交互模式出现。
- **Codex：失焦时响 BEL**，包括那种 7501 报不出来的非阻塞提问（`$A/focus.py`：同一脚本，聚焦 0 次，失焦 4 次）。
- Copilot、qwen、gemini、pi、kimi：默认配置下两种焦点输出相同。
- 别人踩过同一个坑【源码】：orca `a6c78e3de39`（11-06）“programs that armed focus reporting kept believing they were focused”，在最后一个观看者离开时补发 `ESC [ O`；`6513eeadfc9`（12-15）修重连后的焦点；`2d508a95b78`（12-16）修 recap 触发多余完成通知（那是走 hook 的问题；我的录制里 recap 前后 7501 没有变化）。ovis、herdr 也转发焦点。

（原型与前后对照见 §3，持续更新）
