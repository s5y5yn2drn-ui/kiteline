# 研究状态（主 agent 维护；上下文压缩后先重读本文件）

## 原始要求（用户原文，2026-12-24）

请对 Kiteline 做一次真正深入的研究：https://github.com/Azure99/kiteline

Kiteline 是以原生终端为核心的自托管个人 AI 开发工作台。我经常在多台机器上并行使用不同的 coding CLI，在电脑、手机和本机终端之间接续工作，主要负责设计、决策、审阅和验收，希望人和多个 agent 都能自然协作。产品保持零模型依赖，不适配特定 agent，尊重本机习惯，不向传统 IDE 演化。

请从最新 main 出发，先形成自己的判断。假如你每天重度使用它，未来几年还要独自维护，你会怎样让它变得真正出色？我不预设任何方向，欢迎大胆创新、彻底做减法，也欢迎挑战我的判断。我最期待连我自己都没想到、体验过就不愿退回去的发现。

请深入研究以下项目，也请主动走出这份名单，寻找其他值得借鉴的产品、技术和工作方式：stablyai/orca、herdrdev/herdr、ovis-sh/ovis、tiann/hapi、siteboon/claudecodeui（均在 github.com）、https://stencil.so/tern

### 组织
- 主 agent 负责协调、追问和交叉核实，亲自复核重要结论，并维护 `research/STATE.md`：我的原始要求、开放问题、各子 agent 的进展、结论与证据、已否定的想法及理由、下一步。上下文压缩后先重读它，再继续。
- 子 agent 并行工作，少而深。每个长期负责一个足够大的问题，把发现、证据和疑问持续写进 `research/reports/` 下自己的文档，压缩后靠它接续。交付一版报告不是结束：主 agent 读完继续追问，让同一个子 agent 带着已有积累往下挖，挖透为止。

### 深度
上一轮研究太浅：14 个子 agent 平均各用约 34 万 token，大多交一份报告就结束。这次总投入至少是上一轮的五倍，即 2400 万 token 以上，不能靠更多的子 agent，要把预算花在深度上。

深入源码、历史取舍和真实用户反馈，联网搜索，把东西真正跑起来，用真实任务体验和对照，大胆做隔离原型和实验。让新问题从发现中长出来，主动寻找能推翻自己结论的证据，不要过早收敛。区分实测、源码、他人说法和推断；没有在真实设备或平台上验证的结论要注明。

不设时间限制，不必中途等我确认，自主推进到继续投入也难有更有价值的发现为止。本轮只做研究与验证，不实施正式改动，其余一切由你决定。

### 交付
完整成果写入 `research/REPORT.md`，篇幅不限。最后用中文凝练地告诉我：你真正认为值得做什么，为什么，用起来会怎样，证据和最强的反对理由，长期代价，以及仍不确定的地方。按价值排序，明确最推荐的方向。宁可只留下一个足够出色的发现，也不要凑一份功能清单。

## 当前状态：已暂停（2026-12-24，用户要求，等用户通知再继续）

- 六个子 agent 都已用 TaskStop 停下，各自做到一半。恢复：对各自的 ID 用 SendMessage，会带着原有上下文继续。
- 停下时的位置：continuity 在对比新的本机附着方式与现有 attach；attention 要在原型上跑现有测试，再复查 Codex；review 第 2 轮的评审对照流水线已跑通，正要跑重复实验和“2500 行旧改动”条件；collab 在写场景驱动脚本；subtract 要构建网页，再测杀记录器和重启 agent 时用户看到什么；field 要核对自己的会话是否收发过跨会话消息。
- 这些进度没有经过主 agent 复核，报告文件是中途状态，不能当结论引用。
- 试验里的 claude 会话已全部按 pid 停掉（守护进程一并停）。实验台的 server、agent、tmux 和接假模型的 codex 等仍在，不消耗额度；容器被回收就会消失，恢复时先检查，再用 lab.mjs 重建。
- 待回应：collab 核对 4 条误发消息的收件人是否都在本机。

## 环境事实

- 基线：origin/main `4c7361a`（2026-12-20，v0.5.0 之后），512 个提交，2026-09-19 起。工作分支 `claude/laughing-thompson-s3w6ay`，只提交 `research/`。不开 PR。
- 已构建：`packages/*/dist`、`dist/native`（tmux 等）。实验台：`research/lab/lab.mjs`、`research/lab/browser.mjs`。
- 对标源码：`/tmp/claude-0/s/719184418406/scratchpad/src/`（均有完整历史）。
- `claude`（2.1.357）能真实运行；codex、gemini、opencode 装在 scratchpad 的 `clis/`，没有登录，只能接本地假模型端点。
- github.com 的 issue 页面 curl 返回 403，reddit 也是 403；HN Algolia、raw.githubusercontent、npm、PyPI 可达。

## token 台账（按完成通知里的用量累计；目标 ≥ 2400 万）

| 子 agent | 负责的大问题 | SendMessage 的 to | 轮次 | 累计 token |
| --- | --- | --- | --- | --- |
| continuity | 会话的命与原生终端 | ac36ee643969203fa | 1 进行中 | 0 |
| attention | 注意力与决策 | a09cd3c4d41946a77 | 1 进行中 | 0 |
| review | 审阅与验收 | a5c092e128577aa9f | 2 进行中 | 152,705（第 1 轮） |
| collab | 人与多 agent 协作 | a17e1c79c7862df50 | 1 进行中 | 0 |
| subtract | 减法与长期维护 | abd3e734d6c6622a4 | 1 进行中 | 0 |
| field | 对标实跑与用户声音 | ae106f2edd0f84df9 | 1 进行中 | 0 |

共同约定见 `research/lab/BRIEF.md`。每轮：读报告，挑最重要也最可疑的结论亲自复核，再用 SendMessage 追问同一个子 agent。

口径：完成通知里的 `subagent_tokens`。第 1 轮 review 只有 15 万，照这个口径离目标很远，之后每轮要布置更大、更长的任务。

## 前人成果（用户仓库的旧分支，2026-11 至 12，已导出到 scratchpad 的 `prior/`）

- `improvement-report-next`（12-06，基线 6016587）、`serene-mendel-t0ox1z`（comparable-projects v1–v3，末次提交为“apply maintainer decisions”）、`serene-dirac-seaqjj`（同类调查）。**第 4 节“暂不做”列了几十项及理由，不要不带新证据就重提。**
- 核对 main：已进入的有 P1 等待返回 ended、P2 附件、C1 事件连接 ping、D1 oom、tmux 补丁 fuzz=0、X2 Chromium 111、X5 删会话查找、X8 精简命令、W1 登记 worktree、R1 意见到撰写、R3 分支对比、A1/A2。没有进入的有 X3 去 Mermaid、X4 收缩名称查阅、X6 单次计划、X7 候选端口、A3 发送条件、R5 发布入口、R8 文件树 Git 状态。
- 推断：维护者会很快采纳“修现存问题”和“评审回路”，对删掉用户可见功能明显更犹豫。减法建议必须说清换来什么。
- 前人没有提过的：以“自我上次看过”为基准。前人提过但没做的：Web Push、agent 升级时保留会话（评价是“价值很高，成本也最高”）。

## 主 agent 的初始判断（派工前写下，等待被推翻）

1. 代码约 7.7 万行源码、8 万行测试，三个月 512 个提交。Web 的 files+git 约 1.9 万行，agent 端约 0.8 万行，是最像 IDE 的部分，也是最大的维护面。
2. 用户的瓶颈是判断力和注意力，不是打字。Kiteline 还没有“交接”这个概念：谁在等我、从我上次看过之后变了什么、需要我决定什么。
3. 假说 A：Kiteline 同时握有输入时刻、输出流和文件系统，不适配任何 agent 也能算出“我说完这句话之后它改了什么”。
4. 假说 B：把人做成一个可以被等待的命令（agent 调 CLI，人在手机上回，stdout 返回答案）是与 agent 无关的协作原语。
5. 假说 C：agent 正常停止会结束全部会话，而版本必须一致，所以升级等于清场。这对重度用户可能是最痛的一处。
6. ~~首次亲测：真实 Claude Code 卡在权限确认上，`programStatus` 为 null，侧栏没有提示。~~ **已推翻（2026-12-24）**：这是本容器 `CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1` 造成的假象。continuity 发现，主 agent 用单变量对照复现：保留该变量时记录为空，去掉后在信任目录提示处上报 `blocked/permission`（app=claude-code，msg=trust this folder）。working、done、idle 及权限弹窗的上报目前只有 continuity 的实测。主界面运行在 alternate screen、终端侧没有滚屏历史，这一点仍成立。

## 开放问题

- Claude Code 之外的主流 CLI 默认会不会上报 OSC 7501？（attention）
- Claude Code 原生上报已经可靠时，“靠启发式判断它在等我”还有多大价值？（attention）

- 用户现在还读 diff 吗？没有直接证据。旁证：512 个提交全部线性、没有合并提交；12-12、12-13 刚加了分支对比、worktree 登记、diff 行意见，说明他仍在为逐行审阅投入。（review）
- “没看过的”基准怎样做到绝不静默漏看？（review，第 2 轮）

- Claude Code 自带跨会话发现与消息（collab 报告自 2.1.224 起），厂商自带的协作通道与 Kiteline 的 terminal send/wait 是什么关系？只限同一厂商，这恰好是 Kiteline 的空间，还是会让它失去意义？（collab、field）

## 事故记录

- 2026-12-24 04:49：collab 试验里的 Claude 用自带的 SendMessage 误发一条消息到主 agent 实验台的会话 a62e2ae0。该会话没有读到就已由主 agent 结束，demo 仓库无改动。隔离要求已写入 BRIEF。

## 各线结论

### review 第 1 轮（2026-12-24）
- 主张：在现有“对比”里加基准“自我上次看过”。原型接在真实 Kiteline 上。
- **主 agent 已复核**：重跑 `seen-attack.mjs`，漏洞 1 复现——没读过的分支经 PR 压缩合并，本机再 pull，“没看过的”变成空；漏洞 2（>2 MiB 未跟踪文件不提示）复现。读过 `seen.ts`：漏洞根源是“替用户吸收上游变化”，靠 reflog 猜哪些提交是自己的。
- 未复核：202 个公开会话的统计（33% 编辑轮在 HEAD 视图里看不到；脚本假定每次提交都带走全部改动，可能偏高）、Gerrit 数据、130 条人工分类。

## 已否定的想法

- “Kiteline 看不见 Claude Code 在等人”：环境变量造成的假象，见初始判断第 6 条。教训：凡是在本容器里得到的 CLI 行为，先做单变量对照再下结论。
- 以“我上次说话”为默认基准（主 agent 的假说 A）：编辑轮之后 57% 的下一句话不引起修改，基准会被一个提问冲掉。可作参照点，不宜作默认。（review，未复核）
- 机械判断意见是否已处理、意见状态与线程；用 Git 暂存区当“看过”标记；把测试结果绑定到代码版本。（review）
