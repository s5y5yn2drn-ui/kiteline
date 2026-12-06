# Kiteline 改进报告

基线：`main` 的 `6016587`（2026-12-06，`refactor(web): centralize terminal input availability`）。写报告前重新 fetch 过，远端 `main` 没有更新的提交。

取舍标准有三条，每一项都按它们过了一遍：

1. 它修的是不是可靠性问题（丢输入、丢数据、卡住、恢复失败）。
2. 它让代码和界面变少还是变多，变少的优先。
3. 它会不会引入新的协议面、新组件，或对上游内部实现的依赖，会的默认不做。

结论一览：

| 部分 | 内容 | 数量 |
| --- | --- | --- |
| 一、建议做 | 可靠性修复 5 项，减少界面和代码 13 项，文案改写 1 项（分 7 个区域），调查 1 项 | 20 |
| 二、建议砍或简化 | 简化 5 项，留 4 项，待评估 6 项 | 15 |
| 三、暂时不做 | 每项一两句理由 | 34 |

全部结论来自读 `6016587` 的源码、测试、文档和提交历史，加上此前在浏览器和真实 tmux 里的实测记录。这次没有重新运行程序，也没有跑测试，范围见第四部分。第五部分是需要你决定的 8 件事。

---

## 一、建议做

按优先级排。每项的“约 +a/−b 行”是源码行数的估计，不含测试和文档。

### 高

**1. 用鼠标选会话、新建终端或恢复之后，焦点不在终端，紧接着打的字丢失**

- 位置：`packages/web/src/terminal/terminal-area.tsx:315-320,374-381,414-443`，`session-controls.tsx:61-65`，`group-tabs.tsx:139`，`terminal-view.tsx:206-228,254-256`。
- 现象：用鼠标从会话选择器或标签栏选一个会话，或点“新建终端”，直接打字，字没有进终端。点“恢复终端”或“重新连接”后提示条消失，焦点落到页面，恢复成功后打的字同样丢失。
- 依据：`terminal-area.tsx:377-381` 只在 `keyboard && !mobile` 时把焦点交给终端，`keyboard` 来自 `event.detail === 0`，也就是只有键盘激活才交接。新建成功后不交接。恢复按钮在恢复中被禁用，就绪后整条提示返回 `null`，焦点无处可落。结论来自读代码。
- 建议：桌面上不再区分键盘和鼠标：选择、新建成功后都把焦点交给该终端；用户点了恢复或重连的，就绪后若焦点还在页面或本终端区域内，交给终端。删掉 `session-controls.tsx` 的 `focusOnKeyboard` 和 `keyboard` 参数。手机上保持现状不交焦点，避免只想看输出时弹出软键盘。约 +10/−12 行。`docs/design/interaction.md:113` 末句改成一句话写明这条规则，去掉指向 `terminal.md` 的链接（那里没有焦点内容）。
- 验证：自动测试不覆盖。在当前 Chrome 和 Chromium 97 的桌面布局里，用鼠标选会话、点标签、点新建、点恢复后直接打字，字进终端；等待期间点别处，焦点不被抢回。

**2. 错误提示只显示一句本地化说明，原始诊断收进“详情”**

- 位置：`packages/web/src/components/error-notice.tsx:4-17`，`packages/web/src/lib/api.ts:26-45`，`docs/design/interaction.md:71`。
- 现象：约 60 处错误提示把“本地化一句 + `[code]` 英文原始消息”拼成一行，例如「操作未能完成。 [io_error] Failed to fetch」。中文界面里每个错误都带一段英文（图 1）。
- 依据：`ErrorNotice` 直接渲染 `errorMessage()` 的全文。“详情”折叠区已经存在，但只在错误带 `details` 或 `result` 时出现（`error-notice.tsx:16-17`），所以只改默认展开状态不够。
- 建议：给 `errorMessage` 加一个默认为 `true` 的参数控制是否拼接诊断，`ErrorNotice` 对 `ApiError` 传 `false`；“详情”的出现条件放宽为“是 `ApiError`”，里面的 JSON 已含 `code` 和 `message`。约 +3/−3 行，不加新函数。`interaction.md:71` 同步改。
- 验证：`pnpm test packages/web/test/i18n.test.ts packages/web/test/auth.test.ts`，在 `i18n.test.ts` 加一条不拼接的期望。断网后打开文件列表，看到一句中文和可展开的“详情”。

![图 1：连接中断时，同一句带英文诊断的错误出现在三处](img/connection-lost.webp)

*图 1：停掉 server 后，顶部两条提示和文件面板显示同一句「操作未能完成。 [io_error] Failed to fetch」。*

**3. 批量文件操作的同一条错误只显示一次**

- 位置：`packages/web/src/files/actions.ts:68-76`，`operation-dialog.tsx:304-306,340-344`，`packages/web/test/file-actions.test.ts:352-381`。
- 现象：删除 3 项、整批结果未确认时，同一句话在一屏出现 7 次：三行各有一个“结果未确认”标签和一遍全文，底部再一遍（图 2，实测截图）。
- 依据：回复不带逐项结果时，`actions.ts:74` 把整批错误复制进每一行；对话框每行有 `error` 就渲染，底部再渲染整批错误。
- 建议：删掉 `actions.ts:74` 这一行，行内只留结果标签；底部只在错误不带逐项结果时显示。约 −1 行，改 `file-actions.test.ts:378-380` 的期望。
- 验证：`pnpm test packages/web/test/file-actions.test.ts`。删除 3 项时断开设备，长句只出现一次；制造一项同名失败，失败行显示自己的错误，底部不重复。

![图 2：删除 3 项结果未确认时，同一句出现 7 次](img/delete-unconfirmed.webp)

*图 2：删除 3 项时设备断开。顶部是 57 字的删除说明；“结果未确认”一句每行出现两次，底部再一次。*

**4. 缩短通用的“结果未确认”说明**

- 位置：`packages/web/src/i18n/zh-CN.ts:302`，`en.ts:308-309`，`packages/web/test/i18n.test.ts:12-15`。
- 现象：写请求没收到回复时，几十处都显示「结果未确认，操作可能已生效。请先检查当前状态，再决定是否重试。」后半句是通用告诫，所在位置的按钮已经表达了下一步。
- 依据：读了 `errors.unknown` 两份译文和 `lib/api.ts:40-42` 的拼接方式；图 2。
- 建议：改为「结果未确认，可能已生效。」/ “Result unconfirmed; it may have taken effect.”，同步改 `i18n.test.ts` 顶部的常量。
- 验证：`pnpm test packages/web/test/i18n.test.ts`。

**5. 删掉手机上提交框下常驻的原因行**

- 位置：`packages/web/src/git/commit-box.tsx:90-94,103`。
- 现象：手机上打开 Git，提交框下常驻一行「没有已暂存的变化。」；桌面不显示。两端打开提交对话框都能在输入框下看到同一个原因（`commit-box.tsx:122-126`）。
- 依据：读了 `commit-box.tsx` 全文，原因行只在 `mobile` 时渲染。
- 建议：删 90-94 行；顺带去掉对话框首行的“仓库:”前缀。约 −6 行。
- 验证：`pnpm typecheck`。手机尺寸下没有暂存时不再有原因行，点“提交消息”打开对话框能看到原因。

### 中

**6. 桌面上展开或折叠目录会清空已勾选的文件**

- 位置：`packages/web/src/files/file-browser.tsx:223-235`，`selection.ts:4-31`。
- 现象：勾选了几个文件，再展开另一个目录想继续勾选，之前勾选的全部清空。
- 依据：`enter()` 第 224 行无条件 `setSelected(new Map())`；桌面上 `enter()` 只是切换展开状态，列表还是同一棵树。被删除或移走的项已经由刷新时的 `reconcileFileSelection` 剔除，不靠这里清空。
- 建议：第 224 行改为只在手机布局清空。1 行。
- 验证：桌面布局勾选几个文件后展开、折叠其他目录，计数不变；手机布局进入目录仍清空。折叠含已选项的目录后这些项仍计入选择，操作对话框会逐项列出路径。

**7. 刷新页面或在新标签打开地址后，已打开的文件被关掉**

- 位置：`packages/web/src/workspace/use-work-pages.ts:67-84,91-97`，`packages/web/src/files/files.tsx:145-156`，`drafts.ts:222-229`。
- 现象：打开一个文件后刷新，文件页一闪即关，地址变回只有文件工具的路由。把地址复制到新标签也打不开。
- 依据：文件载入后地址里写入 `draft=<id>`，草稿只在页面内存里。刷新后 `use-work-pages.ts:96` 仍用这个失效的 id 建页，随后 `reconcileDraftIdentities`（`:72`）把“有 id 但找不到草稿”的页关掉。
- 建议：地址里有 `file` 时忽略找不到的 `draft`，按路径建页（`use-work-pages.ts:96`）；`files.tsx:153` 的条件改为 `current.query.draft !== draft.id`，让失效的 id 在载入后被替换。约 +2/−2 行。
- 验证：打开文件后刷新，文件页仍在；复制地址到新标签能打开；未命名草稿的地址刷新后仍不打开。本页内放弃一个草稿再按后退，会按路径从磁盘重新打开，不恢复已放弃的内容。

**8. recorder 被强制结束后，“恢复终端”超时失败，程序停住**

- 位置：`packages/agent/src/terminal/recorder.ts:121-129,164-192`，`packages/terminal-recorder/src/control.ts:182,217-234`，`packages/agent/src/terminal/sessions.ts:380-395`。
- 现象：终端里程序正在大量输出时 recorder 被 `kill -9` 或被系统回收。点“恢复终端”约 30 秒后失败，提示 “Actual terminal dimensions were not received”，再点仍失败，程序因输出被流控保持而停住。
- 依据：此前在真实 tmux 下实测：20 MB 不限速输出时 5 次里 5 次失败，约 300 KB/s 时 10 次里 3 次，低速输出 5 次全部成功；每次失败都能在 `tmux list-clients` 里看到 recorder 留下的控制客户端，手动结束它之后恢复成功。当前 `main` 上成因仍在：`recorder.ts:122` 用普通 `spawn` 启动 recorder，退出处理不清理它的子进程，全仓库没有清理遗留客户端的代码。现有测试（`packages/agent/test/terminal.test.ts:612` 起）只覆盖低输出量下强杀后恢复成功，与实测一致。这次没有重跑。
- 建议：沿用 agent 已有的做法（`tasks/process.ts:59`、`git/process.ts:129`）：`spawn` 加 `detached: true`，recorder 退出时对它的进程组发 `SIGKILL`。tmux server 已经另起会话，不在这个组里。约 +6 行，加一个测试（模板在 `terminal.test.ts:718-723`）。
- 验证：新测试断言强杀后控制客户端消失、随后恢复成功。在真实 tmux 里用大量输出复现一次。Windows 上 recorder 由 Job 管理，按设计已覆盖，需真机确认。

**9. 结果未确认时不再接上错误码的泛泛摘要**

- 位置：`packages/web/src/lib/api.ts:33-39`，`packages/web/test/i18n.test.ts:110-116`。
- 现象：“结果未确认”后面还会接「连接不可用。」「请核对当前状态后继续。」，说的是同一件事（图 2）。
- 依据：第 34 行只对 `io_error` 省略摘要，其他错误码照接。
- 建议：合成一个分支：只在结果不是“未确认”时取摘要。约 +2/−5 行，逻辑比现在少一个特例。
- 验证：`pnpm test packages/web/test/i18n.test.ts`，改 114-115 行的期望，加一条 `conflict` 加未确认的期望。

**10. 删除确认只留一句**

- 位置：`packages/web/src/i18n/zh-CN.ts:717-718`，`en.ts:736-737`，`packages/web/src/files/operation-dialog.tsx:233-238`。
- 现象：每次删除都显示 57 字说明，包括挂载在目录里的其他文件系统这类少见情形（图 2 顶部）。
- 依据：对话框无条件渲染这一句；`docs/guide/usage.md:237` 已有完整的挂载告诫。
- 建议：改为「永久删除所选项？此操作无法撤销。」/ “Permanently delete the selected items? This cannot be undone.”，删掉解释旧文案的两行注释。
- 验证：`pnpm test packages/web/test/i18n.test.ts`；删除一个文件和一个目录，确认框只有一句。

**11. 复制、移动、删除全部成功后自动关闭对话框**

- 位置：`packages/web/src/files/operation-dialog.tsx:149-180,233-238`。
- 现象：全部成功后对话框仍停留，逐行写“已完成”，用户必须再点“关闭”。
- 依据：`run()` 在 `onResult` 之后只设置错误状态，不关闭；目录刷新和清空选择由 `file-browser.tsx:272-298` 收到结果后完成。
- 建议：没有整批错误且每项都成功时调用 `onClose()`，否则照旧显示逐项结果；删除确认句只在还没有结果时显示。约 +2 行。
- 验证：在当前 Chrome 和 Chromium 97 里各做一次全部成功的删除、复制、移动，对话框自动关闭、列表刷新；制造一项失败，对话框保留。用键盘操作一遍，看关闭后的焦点位置。

**12. 连接中断时，顶部提示行直接说“连接中断”**

- 位置：`packages/web/src/workbench.tsx:844,876-880`。
- 现象：浏览器连不上 server 时，顶部红条写「操作未能完成。 [io_error] Failed to fetch」，文件列表等处各自再报一遍，没有一处说连接断了（图 1）。
- 依据：顶部提示行用 `errorMessage(connectionError)`；首页已有现成的 `common.disconnected`（“连接中断”）。
- 建议：顶部提示行显示连接错误时改用这个已有的键，“详情”保留原始错误。约 +1/−1 行。各视图自己的读取错误不动，第 2 项做完后它们只剩一句短说明。
- 验证：打开工作区后停掉 server，顶部显示“连接中断”，恢复后消失。

**13. 设备页去掉重复的版本说明，离线横幅精简**

- 位置：`packages/web/src/devices/device-views.tsx:207-220`，`agent-release-notice.tsx:34,42,56-62`。
- 现象：设备离线且版本不匹配时，标题区已有“版本不匹配 · 最近连接 · Agent x · Server y”，下面又有一行“最后报告 时间”和一行红字。横幅按钮叫“查看升级命令”，设备菜单里同一动作叫“升级 agent”。离线横幅三行，最后一行是很长的排查步骤（图 3）。
- 依据：读了两处组件全文；被删的三个键在测试和文档里没有引用。
- 建议：删 `device-views.tsx:207-220` 整块；横幅改用已有的 `devices.releaseVersions` 和 `devices.upgradeAgent`；离线横幅的“最近连接”并入设备名一行的 `title`，排查句缩短（见附录）。约 +3/−22 行，删 3 个键。
- 验证：`pnpm typecheck`，`pnpm test packages/web/test/i18n.test.ts`。用版本不同的 agent 连接后停掉它，看设备页和工作区页。

![图 3：设备离线横幅](img/device-offline.webp)

*图 3：设备离线时工作区顶部的三行横幅。*

**14. 移除工作区、删除设备的确认框只留一句**

- 位置：`packages/web/src/devices/device-actions.tsx:119-129,143-148`。
- 现象：移除工作区确认框写「请先结束此工作区的终端会话；关闭显示不会结束会话。仅移除登记，设备上的目录和文件保留。」；删除设备确认框先列设备 UUID。
- 依据：有会话时移除会被 server 拒绝，届时已有“前往工作区终端”按钮（`:168-179`）。完整后果在 `docs/guide/usage.md:45,53`。
- 建议：确认框不再显示设备 ID，两句说明各缩成一句（见附录）。约 −2 行。
- 验证：移除有会话的工作区，被拒后出现“前往工作区终端”。

**15. 把“界面文字”规则写进设计文档**

- 位置：`docs/design/interaction.md:120`（“输入与焦点”和“语言”之间），`AGENTS.md:30`，`docs/README.md:39`。
- 现象：仓库没有界面文字写多少、写在哪里的约定，现有文案里实现原理、边缘告诫和重复的指令句很多。
- 建议：加一节，五条：控件已经表达的不写成句子，下一步用按钮或链接；说明只在不读就会做错且不可逆时保留，写成一句；边缘告诫和实现原理不放界面，后果会让人吃惊的写进用户指南；错误提示用一句话说这一次发生了什么；同一件事一屏只说一次。`AGENTS.md` 加一句引用，文档地图补一项。约 +9 行文档。
- 验证：`pnpm format:check`。

### 低

**16. “重绘程序”直接执行，去掉确认框**

- 位置：`packages/web/src/terminal/terminal-view.tsx:165-166,197,229-241,504-532`。
- 现象：点菜单里的“重绘程序”先弹确认框再执行；后果可恢复。
- 依据：失败已经会进终端提示条，对话框里的错误是重复显示。
- 建议：菜单项直接执行，删对话框和 2 个键。约 +1/−43 行。`docs/design/terminal.md:219` 和两份 `usage` 指南第 134 行各改半句。是否把整个动作删掉见第五部分。
- 验证：`pnpm typecheck`；在 vim 里点一次。

**17. 刷新或关闭页面前，撰写框里有未发送的草稿时提示**

- 位置：`packages/web/src/workbench.tsx:117-124`，`packages/web/src/terminal/compose-drafts.ts:70-86`，`docs/guide/usage.md:106` 和 `usage.en.md:106`。
- 现象：撰写框里写了多行内容没发送，刷新或误关标签，草稿直接丢失，浏览器不提示。文件草稿在同样情况下会被离开确认拦住。
- 依据：`beforeunload` 只检查文件草稿（`workbench.tsx:120`）。指南已经写明撰写草稿刷新后清除，所以这是有记载的行为，优先级放低。
- 建议：`ComposeDrafts` 加 `dirty()`，离开确认一并检查。约 +4/−1 行，加一个单元测试，指南补半句。
- 验证：撰写框有字时刷新出现离开确认，发送或清空后不再提示。代价是只敲了几个字也会被拦一次。

**18. 其余两处小减法**

- 定时任务页：分组头「最后读取于 时间，当前状态不可用。」紧接「暂无定时任务」，读起来矛盾。改为「截至 时间」；没有任何任务时右侧不显示“选择任务”。位置 `packages/web/src/tasks/tasks.tsx:172-180,268-275,306-309`，约 +1 行。若第二部分决定砍定时任务，此项取消。
- 编辑器：混合换行的常驻提示行并入底部状态行。位置 `packages/web/src/files/draft-view.tsx:378-393,494-499`，约 +2/−6 行。手机宽度下看一眼状态行是否溢出。

**19. 文案改写，按区域合并**

89 条字符串，中文说明从约 2386 字减到 1009 字。只改 `en.ts` 和 `zh-CN.ts` 的值，少数几条连带删掉渲染它的那几行。每个区域一次改完，逐条定稿在附录。

| 区域 | 条数 | 中文字数 | 主要位置（`packages/web/src/`） | 连带的测试和文档 |
| --- | --- | --- | --- | --- |
| 错误提示 | 4 | 35 → 28 | `lib/api.ts` | `test/auth.test.ts:42`，`test/i18n.test.ts:162-164` |
| 终端 | 3 | 74 → 26 | `terminal/terminal-notice.tsx`、`compose.tsx` | 无 |
| 文件与编辑器 | 18 | 325 → 159 | `files/operation-dialog.tsx`、`draft-view.tsx`、`conflict-dialog.tsx` 等 | `usage.md:164` 和 `usage.en.md:164` 的按钮名 |
| Git | 22 | 491 → 205 | `git/history-view.tsx`、`diff-view.tsx`、`remote-actions.tsx` 等 | `test/git-outcomes.test.ts:261-262` |
| 设备接入与管理 | 25 | 1011 → 381 | `devices/binding-dialog.tsx`、`uninstall-instructions.tsx`、`upgrade-dialog.tsx` 等 | 指南补三句，见下 |
| 初始化、登录与设置 | 9 | 226 → 101 | `auth.tsx`、`cli/`、`credentials-dialog.tsx` | 无 |
| 定时任务 | 8 | 224 → 109 | `tasks/` | 无 |

从界面上拿掉、需要在指南里补上的只有三句，中英文各一份：`docs/guide/devices.md:340`（数据目录里混有项目文件时先迁出再用 `--purge`），`devices.md:278`（不要在 Kiteline 的终端里执行升级），`devices-advanced.md`“在容器中运行”一节（容器部署的卸载做法）。

验证：`pnpm test packages/web/test/i18n.test.ts`（键和插值的一致性检查会自动覆盖），`pnpm typecheck`，每个区域改完在中英文下各看一遍对应界面。远程菜单里“Fetch（默认）”这个说法是否准确，要在没有上游分支的仓库里看一次。

**20. 确认“从侧栏打开的对话框关闭后，下一次 Tab 落点错误”的根因，记录结论**

- 位置：`packages/web/src/components/edge-panel.tsx:42-63`；`@base-ui/react` 1.8.0 的 `floating-ui-react/components/FloatingPortal.js:139-164` 和 `utils/tabbable.js:192-211`。
- 现象：桌面上从侧栏打开对话框或菜单，关闭后按 Tab，焦点不从触发按钮继续，触发按钮上能看到 `tabindex="-1"`。
- 依据：桌面侧栏放在非模态的 Base UI 对话框里。读 Base UI 源码：非模态弹层的容器在焦点移到外面时，把里面所有可聚焦元素设成 `tabindex="-1"`，只在收到“来源元素非空且在容器外”的 `focusin` 时恢复。对话框关闭后焦点由程序送回侧栏，来源元素若已卸载则为空，恢复不会发生。这是读源码得到的推断，没有在浏览器里证实。
- 建议：只做确认，不加补偿代码，不向上游报告。在真实 Chrome 里复现，观察关闭瞬间 `focusin` 的 `relatedTarget` 和侧栏按钮的 `data-tabindex`，把结论写进 `packages/web/src/components/ui/README.md` 的升级复查清单。结论同时决定第二部分“焦点回落规则”能不能简化。
- 验证：结论本身就是产出。

---

## 二、建议砍或简化

仓库历史从 2026-11-02 的一次导入提交开始（567 个文件，约 10 万行），之前修过什么问题查不到；也没有任何使用数据。所以“收益是否明显”只能从代码和定位推断，凡是取决于使用情况的都写成待评估，并写明还缺什么。

规模参照：全仓库 `src` 54497 行，测试 39246 行，设备 RPC 方法 63 个，界面文案 903 个键。

| 功能 | 建议 | 把握 | 规模（代码 / 测试） | 砍或简化后省下 |
| --- | --- | --- | --- | --- |
| 按名称查阅 | 简化 | 中 | 约 1250 / 1340 行 | 约 1200 行代码、1300 行测试、8 个键 |
| 目录分页游标的归还处理 | 简化 | 中 | 约 530 / 764 行 | 约 120–150 行代码、300 行测试、2 条设计规则 |
| 专注与全屏的三态循环 | 简化 | 中 | 约 190 / 0 行 | 30 行；完全去掉全屏约 90 行、4 个键 |
| “重绘程序”菜单动作 | 简化 | 中 | 约 95 / 45 行 | 去确认框约 40 行；整个动作约 95 行、1 个 RPC |
| 终端记录恢复里的“减少历史后重试” | 简化 | 中 | 约 25 / 30 行 | 2 个键、1 个协议取值 |
| 工作区程序状态与报告清除规则 | 留 | 中 | 约 560 / 860 行 | — |
| 开发服务端口代理的两种路径模式 | 留 | 高 | 差异约 50 行 | — |
| 复制代码行引用 | 留 | 高 | 约 30 / 54 行 | — |
| 预置的三个 AI 程序快捷方式 | 留 | 高 | 5 / 20 行 | — |
| 定时任务 | 待评估，倾向砍 | 中 | 约 3800 / 3550 行 | 见下 |
| Diff 切换布局时保持阅读行 | 待评估，倾向砍 | 中 | 约 80 / 0 行 | 80 行、1 处对上游 DOM 的依赖 |
| 焦点回落规则（`finalFocus`） | 待评估 | 低 | 约 75 / 0 行 | 取决于第 20 项的结论 |
| `terminal wait --state --after` 的出现历史 | 待评估 | 低 | 约 245 / 580 行 | 约 150–200 行代码、450 行测试 |
| Windows 设备支持 | 待评估 | 低 | 专用文件约 4100 行 | 没读实现，不下结论 |
| 远程 `kiteline` CLI 与凭据签发 | 待评估 | 低 | 约 2000 / 2000 行 | 没读实现，不下结论 |

### 简化

**按名称查阅。** 位置：`packages/web/src/files/` 下的 `navigation-candidates.ts`、`navigation-tracker.ts`、`code-navigation.ts`、`navigation-peek.tsx`（专用代码 1004 行），加 `use-file-search.ts:50-241` 等处的集成。它用整词正文搜索找名字，再分成“可能的定义”和“其他出现位置”、排序、预览、支持后退回起点、在起点草稿编辑后继续原列表。结果只是文本匹配，不解析绑定，指南自己要求用户核对；“可能的定义”靠一组正则和各语言语法包的节点标签，语言包升级会改变结果。建议保留 F12、Ctrl/Cmd+点击和菜单入口，动作改为把当前词填进普通搜索并勾选整词。用户失去分组排序、预览和后退回起点。不涉及协议和 agent。功能是最近 5 个提交做的，没有修复记录；你若有没写进仓库的使用诉求，这条就不成立。

**目录分页游标的归还处理。** 位置：`packages/web/src/files/directory-pages.ts:57-136,178-195`，`packages/web/src/lib/cursors.ts`，`packages/agent/src/cursor-budget.ts`，`packages/agent/src/files/directories.ts:21-121`，`docs/design/files.md:23-29`。agent 用打开的目录句柄做分页游标，每台设备最多 16 个；浏览器要精确跟踪每个游标归谁、放弃时归还、归还结束前不发新读取。这套处理是一个提交加进来的（260 行代码、764 行测试），修了 6 个泄漏和预算耗尽的问题。没有它时最坏结果是部分目录显示忙，60 秒后可重试，不丢数据。建议把目录列表的游标改成无状态令牌（已读条目数加目录的 dev/ino/mtime），续读时重新打开目录并跳过已读部分，浏览器侧的归还和等待都可以删掉；仓库扫描的游标保留现状。代价：大目录越往后续读越慢；两次打开目录的顺序若不同会重复或漏项。还缺：在 ext4、APFS、NTFS 上实测顺序是否稳定，以及 10 万项目录逐页续读的耗时。实测前不要动。

**专注与全屏的三态循环。** 位置：`packages/web/src/terminal/use-terminal-focus.ts`，`packages/web/src/components/focus-cycle-button.tsx`，`packages/web/src/lib/viewport.ts:43-76`。一个按钮按普通、专注、浏览器全屏循环，不支持全屏的浏览器退化成两态；设置菜单和草稿菜单另有全屏项。没有测试，需要在 Android Chrome 上手测，`viewport.ts` 里有针对全屏时序的适配。建议按钮只做专注的开关，全屏只留设置菜单一个入口。更进一步可以完全不用全屏接口：手机上把工作台加到主屏后本来就没有地址栏，桌面有 F11。

**“重绘程序”菜单动作。** 位置：`packages/web/src/terminal/terminal-view.tsx:229-241,504-532`，`packages/agent/src/terminal/recorder.ts:221-224`，`packages/shared/src/protocol/rpc.ts:131,239`。它把终端尺寸改大一行再改回，逼程序重画。同一机制也是记录恢复的一步（`packages/terminal-recorder/src/session.ts:107`），所以删菜单动作删不掉底层代码，能删的是菜单、对话框、一个 RPC 和“这个请求不受期限约束”的例外规则。先做第 16 项去掉确认框；要不要整个删掉取决于你是否接受用 Ctrl+L 或调整窗口代替，常用的 AI 程序是否响应 Ctrl+L 没有验证。

**“减少历史后重试”。** 位置：`packages/terminal-recorder/src/model.ts:252-275,307-345`，`packages/web/src/terminal/terminal-notice.tsx:97`。恢复画面超限时已经会自动把滚屏减半重试，滚屏减到 0 仍超限时，“只恢复屏幕”同样超限。它只在序列化超时和尾段过大两种情况下更好，这两种情况是否出现过没有数据。建议删掉按钮、2 个键和这个协议取值，agent 继续接受旧网页发来的取值一段时间。终端记录与恢复的其余部分（流控补丁、暂停计时、创建结果不确定时的查证）是“输出不丢不乱”的基础，不建议动；它们在导入后一个多月里被连续修了三次，是全仓库最需要小心的地方。

### 留

- **工作区程序状态与报告清除规则。** “看到就清”是之前的做法，会在页面恢复可见、登录等时候清掉还没看的报告，所以被现在的规则替换（提交 `55f4e42`）。现在的规则不是更简单做法的等价替代。
- **两种代理路径模式。** 两种模式互补：去前缀的适合不能配置 base 的服务，保留前缀的适合 Vite 这类能配置 base 的开发服务器。差异只有约 50 行，而保留前缀的路径已经写进用户项目的配置，删掉会让它们失效。改成每端口一个子域名要通配 DNS 和通配证书，部署更复杂。
- **复制代码行引用**、**预置的三个 AI 程序**：规模很小，没有耦合，与产品定位直接相关。

### 待评估

**定时任务（倾向砍）。** 位置：`packages/agent/src/tasks/`（1414 行）、`packages/agent/src/cli/tasks.ts`（403 行）、`packages/web/src/tasks/`（1775 行）、`packages/shared/src/protocol/tasks.ts`、`docs/design/scheduled-tasks.md` 和两份指南。它是文件、Git、终端之外独立的一块：实现约占 `src` 的 7%，测试约占 9%，14 个 RPC 方法占全部的 22%，109 个文案键占 12%，另有 2 个事件、1 个 HTTP 端点、1 张表、5 个配置键和 `croner` 依赖。复杂度在于 8 种运行状态加 8 种原因码、agent 重启后对未结束运行的核查闭环、未能保存的结果留在内存、跨任务回收输出。与其他部分几乎不耦合，可以整块拔掉。替代办法是在终端里用 crontab、systemd timer 或任务计划程序，失去的是浏览器里的跨设备任务视图、输出查看和 Windows 上的同等能力。还缺：有没有人在用，尤其是 Windows 用户和定时运行 AI 程序的场景，这一点只有你知道。若保留，可以只砍“Agent prompt”对话框（`task-prompt.tsx`，约 90 行、5 个键），指南里已有同样的做法。

**Diff 切换布局时保持阅读行（倾向砍）。** 位置：`packages/web/src/git/diff-view.tsx:43-120,456-478`。约 80 行，没有测试，依赖 `react-diff-view` 渲染出的 DOM 类名，源码注释要求升级时复查；上游改结构时会悄悄失效。按第 3 条标准它属于“依赖上游内部实现”。失去的是切换统一和并排后自动回到同一行。还缺：切换布局的频率。

**焦点回落规则。** 位置：`docs/design/interaction.md:112`，`packages/web/src/components/ui/README.md:11-15`，9 处 `finalFocus` 传值。规则本身必要：没有它，从菜单打开的对话框关闭后焦点落到页面。可以简化的是把“传函数时自己判断焦点是否已离开”收进 `components/ui` 的封装，或者桌面侧栏不再放在非模态对话框里。两条都要等第 20 项的结论。

**`terminal wait --state --after`、Windows 设备支持、远程 CLI。** 这三项只量了规模。第一项只服务于用脚本编排终端里的 AI 程序，缺的是有没有脚本依赖它。后两项没有读实现，Windows 支持还是 README 公开承诺的平台，不给结论。

---

## 三、暂时不做及理由

| 事项 | 理由 |
| --- | --- |
| 察觉静默断连（server 定时发存活消息） | 要加新的协议消息。 |
| Diff 行号、Git 改动列表的键盘导航 | 新增交互和代码，不是可靠性问题。 |
| 侧栏 Tab 落点错误的补偿代码 | 要依赖 Base UI 的内部行为。只保留确认根因（第 20 项）。 |
| 目标目录不存在时“创建目录” | 新增功能。 |
| 部分完成后“删除已复制的部分” | 新增功能，且是一条新的删除路径。 |
| 复制前逐行探测同名 | 新增逻辑和请求。 |
| 刷新时的进度条 | 新增组件。刷新期间按钮已禁用。 |
| 撰写工具栏按钮和快捷键提示 | 新增界面。 |
| 会话状态点、空终端区列出会话、侧栏悬停菜单 | 新增界面。 |
| 表单字节计数只在接近上限时显示 | 要加阈值规则。 |
| 终端记录不可用时把 HTTP 500 改成 503 | 网页和 CLI 都按错误码处理，500 和 503 行为相同；改成 503 会被客户端标成可重试（`packages/shared/src/protocol/client.ts:54-60`），与“要先恢复”的含义相反，还要改 `docs/design/protocol.md:68`。 |
| 恢复失败时具体原因被通用消息覆盖 | 只影响失败后显示的文字；两次读代码都没找到覆盖点。 |
| 在备用屏幕中恢复后，退出全屏程序主屏为空 | 恢复本身成功，属于“恢复不含旧内容”的已知限制；补主屏要扩充捕获和恢复序列。 |
| 终端不接受输入时给键入反馈 | 输入本来就没被接受，提示条已说明；改法要依赖 xterm 的 DOM 类名。 |
| 保存冲突对话框换主按钮 | 覆盖要点一个写着“覆盖”的按钮，只覆盖本次读到的版本，不丢数据。 |
| 移除当前工作区后自动跳转 | 错误页有返回按钮，多一次点击；自动跳转要加路由判定。 |
| 桌面切换布局后按后退画面不变 | 再按一次即可；改了会让历史规则不一致。 |
| 添加工作区时目录读取失败后保留旧列表 | 路径框和根目录菜单仍可用；保留旧列表要额外处理已释放的分页游标，代码不会更少。 |
| 设备离线时终端提示条不显示“重新连接” | 要沿三层组件传设备状态；按钮点了只是再失败一次。 |
| “登录已过期”标题 | 新增文案；草稿在重新登录后保留，不丢数据。 |
| 结果未确认处加“刷新”“打开所在目录”按钮和核查逻辑 | 新增按钮和逻辑。 |
| 禁用的“提交”加原因提示，并改成可点后打开对话框 | 要拆开两类禁用原因、内外各用一个按钮，代码净增。这一条此前定过要做，按现在的标准撤回；原因在提交对话框里已经显示。 |
| 撰写面板显示目标会话；手机辅助键加大；粘贴超限提示改写；提示条可关闭 | 新增界面。 |
| 打不开的文件改成中性状态并加下载；编辑器提示条的其他调整 | 新增界面。 |
| 用应用内确认框替换浏览器原生确认 | 新组件。 |
| 暂存前检查冲突标记；远程操作结果摘要；Diff 降级说明着色；改动列表吸顶；短视口默认折叠历史 | 新增逻辑或界面。 |
| 各处 `finalFocus` 修正；加载更多后的焦点；操作后行消失的焦点 | 等第 20 项的结论，不先加代码。 |
| 无障碍细项（菜单高亮对比度、Escape 关提示、读屏描述、选择栏标签、文件树的键盘树） | 不是可靠性问题，多数是新增；适合单独做一次无障碍检查时一起处理。 |
| 布局细项（工具栏路径截断、窄布局设备名、协同变窄保持窗格、侧栏离线图标、行前类型图标） | 不是可靠性问题，不减少代码。 |
| 绑定命令折行与复制；上传重试标签；提交对话框 Ctrl+Enter；确认框按情况换主按钮 | 新增界面或逻辑。 |
| 显示上限数字；按安装情况置灰快捷方式；保留文件；目录选择器；差异视图 | 五项较大的新增。 |
| 重绘后光标位置不一致 | 源码、测试、文档里都找不到记录，无法复现。 |
| 不加“排查”链接、不加顶栏连接指示、不在断开期间隐藏各视图的读取错误 | 都要加新键或把连接状态传进各视图。 |
| 把每端口代理改成子域名 | 要通配 DNS、通配证书和新的登录流程。 |

与你预期不同的一处：“记录不可用时附着返回 500”原本预期保留，读代码后判为不做，理由见表中对应一行。

---

## 四、没有验证到的范围

- **这次没有运行程序。** 没有在浏览器里操作工作台，没有跑 `pnpm test`。第一部分里标了“实测”的依据来自此前的走查截图和 tmux 复现记录，其余都是读代码。
- **截图。** 3 张图是在合入前的版本上截的。那个版本与 `6016587` 相差 17 个文件，逐个看过：是注释、类型导出、导入顺序、目录分页的内部逻辑和测试，不影响这 3 个界面，所以没有重截。
- **历史。** 仓库从 2026-11-02 的导入提交开始，之前的修复记录不可见。
- **使用情况。** 没有任何使用数据，第二部分凡取决于“有没有人用”的都没有结论。
- **真机。** Android Chrome、Windows、macOS 都没有验证。涉及的有：第 1 项只改桌面，手机行为未动；第 8 项在 Windows 上是否已被 Job 覆盖；`process.kill(-pid)` 在 macOS 上的行为。
- **第 8 项。** 冻结只在大量输出下实测过，这次没有重跑；流控补丁推迟尺寸变化的内部机理没有重读。
- **第 20 项。** 根因是读 Base UI 1.8.0 源码的推断，没有在浏览器里证实。
- **第 11、12、18、19 项。** 自动关闭后的实际焦点位置、断网时重复报错的全部位置、状态行在手机宽度下是否溢出、“Fetch（默认）”是否准确，都没有实测。附录里被缩短的键都确认存在，没有逐一核对行号。
- **第二部分。** 定时任务的 `task-detail.tsx`、`run-detail.tsx`、`task-editor.tsx`、`process.ts`、`outputs.ts` 只读了片段。Windows 分支散在约 30 个源码文件里，没有逐个计量；远程 CLI 的实现没有读。无状态目录续读没有实测。常用 AI 程序是否响应 Ctrl+L 没有验证。行数含空行和注释，大文件里的分段是估计。

---

## 五、需要你决定

| # | 问题 | A | B | C | D | 推荐 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 定时任务 | 整块砍掉，发布说明里给出导出和迁移办法。省约 3800 行代码、3550 行测试、14 个 RPC。失去跨设备任务视图和 Windows 上的同等能力 | 保留，只砍“Agent prompt”对话框 | 保留不动 | 先加一个使用计数，一个发布周期后再定（要加代码） | **A**，前提是你自己不用、也不知道有谁在用；否则 B |
| 2 | 按名称查阅 | 简化成“把词填进普通搜索并勾整词”。省约 1200 行。失去分组排序、预览、后退回起点 | 保留不动 | 连 F12 入口一起砍 | — | **A** |
| 3 | “重绘程序” | 只去确认框（第 16 项） | 整个菜单动作删掉，用 Ctrl+L 或调整窗口代替。再省约 55 行、1 个 RPC、1 条例外规则 | 保留确认框 | — | **A**；B 要先确认常用的 AI 程序响应 Ctrl+L |
| 4 | 专注与全屏 | 按钮只做专注开关，全屏只留设置菜单入口。省约 30 行 | 完全不用全屏接口。省约 90 行、4 个键，失去在浏览器标签页里一键收起地址栏 | 保留三态循环 | — | **A** |
| 5 | 目录分页游标 | 先实测目录顺序稳定性和大目录耗时，通过后改无状态令牌 | 不改令牌，改成“预算满时淘汰最久未用的游标”，浏览器发出即忘 | 保留不动 | — | **A** |
| 6 | Diff 切换布局时保持阅读行 | 砍掉。省 80 行和一处对上游 DOM 的依赖 | 保留 | — | — | **A**，除非你经常在长 diff 中途切换布局 |
| 7 | “减少历史后重试” | 删掉按钮和协议取值 | 保留 | — | — | **A** |
| 8 | 只量了规模的三项 | 都不再评估，保持现状 | 只评估 `terminal wait --after` 和远程 CLI，需要你先说明有没有脚本在用 | 三项都评估，包括 Windows 能否改走 WSL | — | **B** |

没有其他需要你决定的。第一部分的 20 项都不依赖这些决定，只有第 18 项的定时任务部分、附录里定时任务和名称查阅的几条文案会随第 1、2 个决定取消。

---

## 附录：文案定稿

第 19 项的逐条清单。“删除”指删掉这个键和渲染它的那几行；“移到指南”指从界面删掉，内容已在或补进用户指南。表里只列中文现状，英文现状见 `packages/web/src/i18n/en.ts` 的同名键。

### 错误提示（4 条）

| 键 | 处理 | 现在 | 改为（中文） | 改为（英文） | 备注 |
| --- | --- | --- | --- | --- | --- |
| `auth.invalidCredentials` | 缩短 | 请核对登录凭据。 | 密码不正确。 | Incorrect password. | — |
| `errors.conflict` | 缩短 | 请核对当前状态后继续。 | 目标已存在或已被改动。 | The target already exists or has changed. | — |
| `errors.invalid_argument` | 缩短 | 请检查输入内容。 | 输入无效。 | Invalid input. | — |
| `errors.not_found` | 缩短 | 所需项目不可用。 | 目标不存在。 | Not found. | — |

### 终端（3 条）

| 键 | 处理 | 现在 | 改为（中文） | 改为（英文） | 备注 |
| --- | --- | --- | --- | --- | --- |
| `terminal.endedMissing` | 缩短 | 已结束：会话已不存在（可能已退出，或 agent、设备已重启） | 会话已不存在 | The session no longer exists | — |
| `terminal.openFileHint` | 缩短 | Ctrl/Cmd 点击在文件中打开 · 路径相对工作区根目录 | Ctrl/Cmd+点击打开 | Ctrl/Cmd+click to open | — |
| `terminal.composeClose` | 缩短 | 关闭（Esc）· 保留草稿 | 关闭（Esc） | Close (Esc) | — |

### 文件与编辑器（18 条）

| 键 | 处理 | 现在 | 改为（中文） | 改为（英文） | 备注 |
| --- | --- | --- | --- | --- | --- |
| `files.directoryDropUnsupported` | 缩短 | 不支持上传目录，请仅拖入文件。 | 不支持上传目录 | Directory upload is not supported | — |
| `files.completedItems_other` | 缩短 | 已处理 {{count, number}} 项（含文件夹） | 已处理 {{count, number}} 项 | Processed {{count, number}} items | 去掉计数口径的括注；执行中进度（operation-dialog.tsx:334）也用这个键，同样适用。 |
| `files.completedItems_one` | 缩短 | 已处理 {{count, number}} 项（含文件夹） | 已处理 {{count, number}} 项 | Processed {{count, number}} item | 去掉计数口径的括注；执行中进度（operation-dialog.tsx:334）也用这个键，同样适用。 |
| `files.errorsOmitted` | 缩短 | 更多失败详情已省略 | 更多失败未显示 | More failures not shown | — |
| `files.copyCodeLineReference` | 缩短 | 复制代码行引用（所选整行，未选择时为光标行） | 复制行引用 | Copy line reference | — |
| `files.noNameToFind` | 缩短 | 请选择单行文本或将光标移到词上 | 光标处没有名称 | No name at the cursor | — |
| `files.peekLocationMissing` | 缩短 | 搜索位置与当前文本不匹配，请在此文件中查找名称。 | 位置已失效，请在文件中查找 | Position is out of date; find it in the file | — |
| `files.navigationOriginMissing` | 缩短 | 原名称命中已失效，请重新发起查阅。 | 原位置已失效 | Original position is out of date | — |
| `files.shrinkToSave` | 缩短 | 内容超过当前编辑容量，请缩小后保存 | 超过编辑容量，无法保存 | Exceeds the editing limit; cannot save | — |
| `files.deletedDraft` | 缩短 | 磁盘文件已删除，当前内容可另存 | 磁盘文件已删除 | Deleted from disk | “另存为”已在“更多文件操作”菜单里，不另加按钮。 |
| `files.missingDraft` | 缩短 | 原路径已不存在，当前内容可另存 | 原路径已不存在 | Original path no longer exists | 同上。 |
| `files.checkingMoved` | 缩短 | 路径已更新，正在核对磁盘版本 | 正在核对磁盘版本 | Checking the disk version | — |
| `files.duplicateDraft` | 缩短 | 目标还有一份打开的草稿，两份内容均已保留 | 另有一份草稿已打开，两份均已保留 | Another draft of this file is open; both were kept | — |
| `files.saveConflict` | 缩短 | 磁盘版本已变化。可以继续编辑、查看磁盘，或覆盖本次读到的版本。 | 磁盘上的文件已变化。 | The file changed on disk. | — |
| `files.diskSnapshot` | 删除 | 本次核对读到的磁盘内容。 | — | — | — |
| `files.replaceLink` | 移到指南 | 替换将移除符号链接，原目标文件不变。 | — | — | — |
| `files.replaceConfirmed` | 缩短 | 已确认替换目标目录项 | 将替换 | Will replace | — |
| `files.imageDecodeFailed` | 缩短 | 图片解码失败，可下载原文件 | 图片无法解码 | The image could not be decoded | 图片工具栏已有“下载文件”按钮。 |

### Git（22 条）

| 键 | 处理 | 现在 | 改为（中文） | 改为（英文） | 备注 |
| --- | --- | --- | --- | --- | --- |
| `git.resolveAndStageFirst` | 缩短 | 请先解决冲突并暂存相关文件。 | 有未解决的冲突 | Unresolved conflicts | — |
| `git.resolveDiskExplain` | 移到指南 | 请先编辑并保存。此操作按磁盘内容暂存，将冲突标记为已解决。 | — | — | — |
| `git.abortConfirm` | 缩短 | 中止当前 {{kind}}？Git 将尝试恢复操作前状态，未提交内容可能受影响。 | 中止{{kind}}？未提交的更改可能丢失。 | Abort the {{kind}}? Uncommitted changes may be lost. | — |
| `git.historyRefreshing` | 删除 | 正在刷新历史，显示上次读取的列表。 | — | — | 直接删除；刷新期间刷新按钮已禁用。 |
| `git.commitFilesRefreshing` | 删除 | 正在刷新所选提交的文件，显示上次读取的列表。 | — | — | 直接删除。 |
| `git.diffRefreshing` | 删除 | 正在刷新所选比较，显示上次读取的 diff。 | — | — | 直接删除；diff 区域已有 aria-busy。 |
| `git.historyStale` | 缩短 | 历史刷新失败，显示上次读取的列表。 | 历史刷新失败 | History refresh failed | — |
| `git.commitFilesStale` | 缩短 | 所选提交或 parent 当前不可读，显示上次读取的文件列表。 | 无法读取所选提交 | The selected commit could not be read | — |
| `git.historyUnavailable` | 缩短 | 设备不可用，保留上次读取的历史内容。 | 设备不可用 | Device unavailable | — |
| `git.staleDiff` | 缩短 | 刷新失败，显示上次结果：{{error}} | 刷新失败：{{error}} | Refresh failed: {{error}} | — |
| `git.draftComparisonWorktree` | 缩短 | 此比较读取设备上的磁盘版本，不读取编辑器草稿。 | 不含未保存的修改 | Excludes unsaved changes | — |
| `git.draftComparisonStaged` | 缩短 | 此比较读取暂存区版本，不读取编辑器草稿。 | 不含未保存的修改 | Excludes unsaved changes | — |
| `git.draftLineNavigation` | 删除 | 从差异行打开时，会保留未保存稿的当前位置。 | — | — | — |
| `git.selectionCleared_other` | 缩短 | 列表已更新，已取消 {{count, number}} 项勾选 | 已取消 {{count, number}} 项勾选 | {{count, number}} items unchecked | — |
| `git.selectionCleared_one` | 缩短 | 列表已更新，已取消 {{count, number}} 项勾选 | 已取消 {{count, number}} 项勾选 | {{count, number}} item unchecked | — |
| `git.fetchConfigured` | 缩短 | Fetch · 按设备 Git 配置 | Fetch（默认） | Fetch (default) | — |
| `git.pullConfigured` | 缩短 | Pull · 按设备 Git 配置 | Pull（默认） | Pull (default) | — |
| `git.pushConfigured` | 缩短 | Push · 按设备 Git 配置 | Push（默认） | Push (default) | — |
| `git.pushConfiguredRemote` | 缩短 | Push · 按设备 Git 配置 · {{remote}} | Push · {{remote}} | Push · {{remote}} | — |
| `git.rawPatchLimited` | 缩短 | 仅显示部分原始 patch | （部分） | (partial) | 接在降级原因那一行末尾（diff-view.tsx:447-452 的两个 <p> 合成一个），不再单占一行。 |
| `git.commitStagedCount` | 缩短 | 当前仓库暂存文件：{{count, number}} | 已暂存 {{count, number}} 个文件 | {{count, number}} staged files | — |
| `git.commitWriting` | 缩短 | 正在执行 Git 写操作。 | Git 正忙 | Git is busy | — |

### 设备接入与管理（25 条）

| 键 | 处理 | 现在 | 改为（中文） | 改为（英文） | 备注 |
| --- | --- | --- | --- | --- | --- |
| `devices.bindIntro` | 删除 | 在要接入的电脑上，以拥有项目文件的日常账户执行下面的命令。命令会下载并安装 agent、完成绑定，然后在该终端前台运行 agent。 | — | — | — |
| `devices.projectUser` | 缩短 | 以项目用户在设备终端执行 | 在设备上以项目所属账户执行 | Run on the device as the account that owns your projects | — |
| `devices.loopbackOrigin` | 缩短 | 命令使用 server 地址 {{origin}}。回环地址指执行命令的那台电脑，只有在那里能通过此地址访问当前 server 时才适用；否则请用目标设备可访问的 server 地址打开工作台，再生成命令。 | 命令使用 {{origin}}，只适用于本机；要接入其他设备，请用它能访问的地址打开工作台再生成命令。 | This command uses {{origin}} and only works on this computer. To connect another device, open the workbench at an address it can reach, then generate the command again. | — |
| `devices.windowsHint` | 缩短 | 在普通（非管理员）PowerShell 窗口中执行；安装时会请求 UAC 确认。 | 用普通（非管理员）PowerShell 执行。 | Run in a regular (non-administrator) PowerShell. | — |
| `devices.bindOnlyRun` | 缩短 | 绑定后在设备上执行 kiteline-agent run 启动 agent。 | 绑定后执行 kiteline-agent run。 | Then run kiteline-agent run. | — |
| `devices.uninstallStop` | 缩短 | 先停止 agent 及外部自动重启，再在目标设备执行。 | 先停止 agent 及其服务，再在设备上执行： | Stop the agent and its service, then run this on the device: | — |
| `devices.uninstallKeepsData` | 删除 | 删除程序、命令入口和安装记录，保留数据、运行目录及 Unix 安装 env。 | — | — | 默认模式不再显示说明，只在选了完整清理时显示 uninstallPurgesData（uninstall-instructions.tsx:71-73）。 |
| `devices.uninstallPurgesData` | 缩短 | 删除安装及整个 agent 专用数据、运行目录，包括任务记录、日志和附加文件。目录内混有项目或工作文件时，请保留数据或先迁出。 | 将删除 agent 数据目录中的全部内容（含任务记录和日志），无法恢复。 | Deletes everything in the agent data directory, including task records and logs. This cannot be undone. | — |
| `devices.uninstallUpgrade` | 缩短 | 此设备尚不能确认支持完整清理。需要清理数据时，请先按指南升级 agent，再卸载。 | 完整清理需先升级 agent。 | Upgrade the agent to enable full removal. | — |
| `devices.uninstallContainer` | 移到指南 | 按原部署方式停止并移除 agent 容器，保留挂载的项目和状态目录。 | — | — | 整个“容器部署”折叠块删除（uninstall-instructions.tsx:88-93）；下面已有指南链接。 |
| `devices.containerDeployment` | 删除 | 容器部署 | — | — | 整个“容器部署”折叠块删除（uninstall-instructions.tsx:88-93）；下面已有指南链接。 |
| `devices.offlineHint` | 缩短 | 在这台设备上以项目用户运行 kiteline-agent run，或启动 agent 服务；仍无法连接时，执行 kiteline-agent doctor 检查运行环境。 | 在设备上运行 kiteline-agent run 或启动 agent 服务。 | Start the agent on the device: kiteline-agent run, or start its service. | — |
| `devices.noWorkspacesHint` | 删除 | 添加这台设备上的项目目录，即可打开终端、文件和 Git。 | — | — | 标题已是“0 个工作区”，旁边就是“添加工作区”，整句删除（device-views.tsx:250-252）。 |
| `devices.stripPrefixHelp` | 删除 | 去掉代理前缀后交给服务；适合服务按根路径接收请求的页面。 | — | — | — |
| `devices.keepPrefixHelp` | 缩短 | 把完整前缀交给服务；项目需要按下方 base 提供页面和资源。 | 项目需使用下方 base。 | The project must use the base below. | — |
| `devices.proxyResourceHint` | 移到指南 | 如果页面从 / 开头加载资源，请同时检查项目 base 和 WebSocket 路径。 | — | — | 删除；不加“路径模式说明”链接。 |
| `devices.nextWorkspace` | 删除 | 下一步：添加项目目录作为工作区，即可打开终端、文件和 Git。 | — | — | — |
| `devices.waitingRun` | 缩短 | 在已登记的设备上，以绑定时的项目用户、同一 agent 数据目录执行 kiteline-agent run；凭据已保存时无需重新绑定。 | 在设备上执行 kiteline-agent run 启动 agent。 | Start the agent on the device: kiteline-agent run | — |
| `devices.removeHint` | 缩短 | 请先结束此工作区的终端会话；关闭显示不会结束会话。仅移除登记，设备上的目录和文件保留。 | 目录和文件会保留在设备上。 | The directory and its files stay on the device. | — |
| `devices.upgradeHint` | 缩短 | 在独立终端或 SSH 中升级：先停止所有 agent 实例，并暂停自动重启；升级后重新启动。绑定、配置、工作区、任务定义及保留结果仍在。 | 在 Kiteline 以外的终端或 SSH 中执行：先停止 agent，升级后再启动。 | Run outside Kiteline's terminal, such as over SSH: stop the agent first, then start it again after upgrading. | — |
| `devices.upgradeTarget` | 缩短 | 配套目标版本：{{version}} | 目标版本 {{version}} | Target version {{version}} | — |
| `devices.selectPlatform` | 缩短 | 请选择目标设备的平台以显示命令。 | 选择平台后显示命令。 | Choose a platform to show the command. | — |
| `devices.deleteHint` | 缩短 | 将删除设备及关联的绑定记录和任务摘要，断开访问。设备上的任务和本机数据保留，重新接入需要再次绑定。 | 删除后需重新绑定才能再次接入；设备上的数据不受影响。 | You must bind the device again to reconnect. Data on the device is not affected. | — |
| `devices.noDevicesHint` | 删除 | 接入项目所在的电脑，再添加项目目录作为工作区。 | — | — | — |
| `devices.listedDirectory` | 删除 | 当前列表目录：{{path}} | — | — | 只在输入与列表目录不一致时显示，复用已有的 inputMatchesListing 条件。 |

### 初始化、登录与设置（9 条）

| 键 | 处理 | 现在 | 改为（中文） | 改为（英文） | 备注 |
| --- | --- | --- | --- | --- | --- |
| `auth.setupTokenHelp` | 缩短 | 使用 server 首次启动日志中的初始化凭据。凭据有有效期，过期或丢失后可重新生成。 | 见 server 首次启动日志。 | Find it in the server's first startup log. | — |
| `auth.passwordHelp` | 缩短 | 密码需为 8–72 个 UTF-8 字节。 | 8–72 字节（UTF-8） | 8–72 bytes (UTF-8) | 登录页（initialized）不显示，复用已有 initialized 条件。 |
| `auth.recoveryCommand` | 缩短 | 先停止统一服务，在相同数据目录执行： | 停止 server，在同一数据目录执行： | Stop the server, then run this with the same data directory: | — |
| `cliSetup.credentialHint` | 删除 | 选择要访问的设备并签发 token，或使用已保存的 token。 | — | — | — |
| `cliSetup.loginHint` | 缩短 | 在本机终端执行此命令，出现提示后再复制并粘贴 token。 | 执行后按提示粘贴 token。 | Run it, then paste the token when prompted. | — |
| `credentials.noDevices` | 缩短 | 请先绑定设备，再签发 token。 | 尚未绑定设备 | No devices connected | — |
| `shell.notificationsUnavailable` | 缩短 | 系统通知需要 HTTPS 或 localhost，以及浏览器支持。 | 需要 HTTPS 或 localhost | Requires HTTPS or localhost | 菜单项已禁用；保留为短句，不改成 tooltip。 |
| `release.reloadDrafts` | 缩短 | 刷新页面不会保留未保存的内容。 | 未保存的内容会丢失。 | Unsaved changes will be lost. | — |
| `common.watchRefresh` | 删除 | 查看文件或 Git 时仍会定时刷新。 | — | — | — |

### 定时任务（8 条）

| 键 | 处理 | 现在 | 改为（中文） | 改为（英文） | 备注 |
| --- | --- | --- | --- | --- | --- |
| `schedules.deleteConfirm` | 缩短 | 删除“{{name}}”及其保留结果？命令写入的文件仍会保留。 | 删除“{{name}}”及其运行记录？ | Delete {{name}} and its run history? | — |
| `schedules.stopConfirm` | 缩短 | 停止本次运行？命令已经完成的改动仍会保留。 | 停止本次运行？ | Stop this run? | — |
| `schedules.pendingReview` | 缩短 | 请先核查上次运行的进程。确认核查后任务保持暂停。 | 上次运行结果未知，请核查进程： | The previous run's result is unknown. Check its process: | — |
| `schedules.missingRun` | 缩短 | 记录不存在或已清理。再次运行前，请核查此前的执行情况。 | 运行记录不存在或已清理。 | This run record does not exist or was cleared. | — |
| `schedules.conflict` | 缩短 | 任务已被其他入口修改。请先读取当前定义，再保存你的编辑。 | 任务已在别处修改。 | This task was changed elsewhere. | — |
| `schedules.stale` | 缩短 | 最后读取于 {{time}}，当前状态不可用。 | 截至 {{time}} | As of {{time}} | “离线”在浏览器断开而设备在线时不准确，只留时间。 |
| `schedules.disconnected` | 缩短 | 当前无法读取此设备的任务详情与输出。 | 暂时无法读取 | Cannot be read right now | 这里 online 为假也包括浏览器断开、读取过期，不能改成“设备离线”。 |
| `schedules.storageRecovery` | 缩短 | 查看 agent 日志或运行 kiteline-agent doctor；按诊断处理后重启 agent。 | 运行 kiteline-agent doctor 查看原因。 | Run kiteline-agent doctor to see why. | — |
