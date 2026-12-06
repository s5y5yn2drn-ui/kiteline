# 两个兼容下限：Git 2.23 与 Chromium 97

这份记录是报告第 3 节里两个下限条目的量测依据，基线 `6016587`（0.5.0）。每条数据标了来源：

- **实测**：这次实际运行得到。
- **源码**：直接读仓库里的代码或文档。
- **网页**：一般性的网页查询，注明出处。
- **记忆**：凭记忆写下，这次没有核实。
- **推断**：从代码或算术推出，没有运行。

## Git 2.23

### 量法

- 在全仓库（不含 `node_modules` 和 `dist`）搜索 `2.23`、`older Git`、`Git 数字.数字`、`git >=`，以及 `gitRequirement`、版本解析、`pathspec-from-file`、`init -b`、`symbolic-ref`、`init.defaultBranch`。
- 读了 `packages/agent/src/git/` 的全部 13 个文件（2,790 行）和 `packages/agent/src/prerequisites.ts`，列出每一处 Git 调用和它的参数。
- 看了 `.github/workflows/` 下的 `ci.yml` 和 `build.yml` 里有没有安装或测试旧版 Git 的任务。
- 行为对照用两个版本：从 v2.23.0 标签编译的 Git 2.23.0 和系统的 Git 2.43.0，配置隔离（`HOME` 指向空目录，`GIT_CONFIG_NOSYSTEM=1`）。隔离是必要的：宿主的全局配置里有 `gpg.format=ssh`，Git 2.23 不认这个值。
- 测试对照：在构建好的基线副本里，对两个版本各跑一遍五个与 Git 有关的测试文件：

  ```sh
  F="packages/agent/test/git-read.test.ts packages/agent/test/git-rpc.test.ts packages/agent/test/git-sync.test.ts packages/agent/test/git-write.test.ts packages/agent/test/watches.test.ts"
  HOME=<空目录> PATH=<放着 git 2.23 的目录>:$PATH GIT_EXEC_PATH=<git 2.23 的目录> \
    GIT_TEMPLATE_DIR=<git 2.23 的目录>/templates/blt node node_modules/vitest/vitest.mjs run --maxWorkers=2 $F
  ```

  Git 2.23 要编全：除本体外还要 `make git-credential-cache git-credential-cache--daemon NO_GETTEXT=1` 和 `make -C templates`。缺了它们有 2 条测试因为环境失败（没有 `.git/hooks`，`credential-cache` 不是 Git 命令）。

### 下限在哪里声明和检查（源码）

| 位置                                                          | 内容                                                                                                                        |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `packages/agent/src/prerequisites.ts:14`                      | `const gitRequirement = { file: "git", major: 2, minor: 23 }`                                                               |
| `packages/agent/src/prerequisites.ts:26-39`                   | `checkToolVersion` 用 `/(\d+)\.(\d+)/` 解析 `git --version` 的第一行                                                        |
| `packages/agent/src/prerequisites.ts:98, 163, 168`            | 在 `kiteline-agent check` 和安装时执行检查，给出失败信息                                                                    |
| `README.md:31`、`README.en.md:31`                             | “Git 2.23+”                                                                                                                 |
| `docs/guide/devices.md` 和 `devices.en.md` 的 25、211、230 行 | 前置条件；CentOS 7 自带的 Git 更旧，要装 SCL 的 `rh-git227`（Git 2.27）                                                     |
| `docs/development/setup.md:134`、`AGENTS.md:34`               | 用 Git 2.23 以上运行 `pnpm test`                                                                                            |
| CI                                                            | 没有。`build.yml` 在 `ubuntu-24.04` 上用运行器自带的 Git 跑 `pnpm test`；没有任务安装或测试旧版 Git，也没有测试检查版本门槛 |

为什么是 2.23（推断）：代码使用 `git switch`（`packages/agent/src/git/refs.ts:355, 394`）和 `git restore`（`packages/agent/src/git/changes.ts:275, 500`），两者都从 2.23 起才有（网页：kernel.org 上的 2.23.0 发布说明）。历史里没有提交说明这个下限的理由。`for-each-ref` 的 `%(worktreepath)`（`history.ts:266`）在 2.23 上可用（实测）。

### 代码里与旧版 Git 有关的地方

代码里只有一处提到 Git 的版本，其余用到的功能在 2.23 上都有。

| 编号 | 位置                                                                                               | 行数            | 内容                                                                                                                     | 抬高下限后能否去掉                                                                                                                                                                                                                                                             |
| ---- | -------------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1   | `packages/agent/src/git/format.ts:26-27`                                                           | 2               | 排除用的 pathspec 前缀加一个反斜杠。注释写的是 “Git 2.23 otherwise treats the plain prefix as the gitlink itself.”       | 不能（实测）。有一个 gitlink `sub` 时，`git add -A -- ':(top,literal)sub' ':(top,glob,exclude)sub/**'` 在 2.23.0 和 2.43.0 上都以 `fatal: Pathspec ... is in submodule 'sub'` 失败，加了反斜杠的写法在两个版本上都成功。这段代码在任何下限上都需要，注释把原因说成了 2.23 独有 |
| A2   | `packages/agent/test/support/git.ts:23-24`，`packages/agent/test/watches.test.ts:121-123, 198-199` | 3 处，各多 1 行 | `git init` 之后接 `git symbolic-ref HEAD refs/heads/main`。`git init -b` 要 2.28（实测：2.23 上报 `unknown switch 'b'`） | 下限到 2.28 以上时，每处可以合成 `git init -b main`，共省 3 行。这样写未必是为了旧版 Git                                                                                                                                                                                       |

看起来像是为旧版绕开、其实不是的（在两个版本上实测，或读源码确认）：

- `history.ts:271-272` 按 `"\0\n"` 切分 `for-each-ref` 的输出：`for-each-ref -z` 在 2.43 上也不存在（`unknown switch 'z'`）。
- `history.ts:282-297` 处理主 worktree 是裸仓库的情况：2.23 和 2.43 都把裸目录报告为 `%(worktreepath)`。
- `repos.ts:315-339` 每个路径调用一次 `rev-parse` 再用 `resolve()` 解析：`--path-format=absolute`（2.31）去不掉 `realPath`。
- `in-progress.ts` 直接读 `rebase-merge/`、`sequencer/` 等文件：没有哪个 Git 版本提供机器可读的“操作进行中”报告。
- `status.ts` 已经用 `status --porcelain=v2 -z`（2.11 起就有），`changes.ts:103` 用 `ls-files --stage -z`，都是机器可读的。
- `remotes.ts:381-393` 从 `push.default` 推出推送目标，没有考虑 `push.autoSetupRemote`（2.37）。这只影响按钮上的文字（`packages/web/src/git/remote-actions.tsx:53`）；读这个配置在任何下限上都做得到。
- 代码完全没有用到的新功能：`worktree list --porcelain -z`（2.36）、`merge-tree --write-tree`（2.38）、`diff --merge-base`（2.30）、`--remerge-diff`、trace2、`branch --show-current`。

**会改变代码的一个新功能：`--pathspec-from-file --pathspec-file-nul`。** 2.25.0 的发布说明写的是“几条命令学会了 `--pathspec-from-file`”（网页），2.26 又加了 `rm` 和 `stash`；实测 2.23 上没有，2.43 上对 `add` 和 `restore` 都可用，并且接受 `:(top,literal)` 和 `:(top,glob,exclude)`。`restore` 具体是不是 2.25 起就有，没有核实。

- 现在 `stagePaths`、`unstagePaths` 和 `discard` 把最多 1,000 个选中的路径作为命令行参数传入，每个路径两个参数（`changes.ts:249`、`272-283`、`497-508`）。
- 推断：每个路径约占 40 加两倍路径长度个字符；路径长 50 个字符时，约 230 个路径以上就会超过 Windows 命令行的 32,767 个字符。没有在 Windows 上验证。Linux 上有 512 KiB 的结果上限，`ARG_MAX` 不成问题。
- 改成从标准输入给 pathspec 是替换三处参数列表，不是删代码。`diff`（`diff.ts:136-141`）没有这个选项。

### 各候选下限能删什么

| 下限 | 删掉的源码行 | 删掉的测试行               | CI                            | 新增可用、并且对这份代码有意义的功能                                                    |
| ---- | ------------ | -------------------------- | ----------------------------- | --------------------------------------------------------------------------------------- |
| 2.25 | 0            | 0                          | 0（现在就没有旧版 Git 的 CI） | `add` 和 `restore` 的 `--pathspec-from-file`：替换命令行里的 pathspec，行数净变化约为 0 |
| 2.30 | 0            | 3（A2，`init -b` 要 2.28） | 0                             | 无                                                                                      |
| 2.34 | 0            | 3                          | 0                             | 无                                                                                      |
| 2.39 | 0            | 3                          | 0                             | 无                                                                                      |
| 2.43 | 0            | 3                          | 0                             | 无                                                                                      |

不论抬到哪一档，要改的声明和文档相同：`prerequisites.ts:14`、两份自述文件、两份设备指南、`setup.md`、`AGENTS.md`。下限高于 2.27 时，CentOS 7 的做法（`docs/guide/devices.md` 和 `devices.en.md` 的 211 到 220 行，`rh-git227`）要换掉，或者把 CentOS 7.9 从支持的系统表（`devices.en.md:13`）里去掉。

### 各系统自带的 Git

| 系统                             | Git                                                                                                  | 来源                                               | 支持状态（2026-12）                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------- |
| CentOS 7.9（在仓库的支持列表里） | 自带 1.8.3；经 SCL 的 `rh-git227` 是 2.27，这是文档写的做法                                          | 源码（`devices.en.md:211`）；版本号凭记忆          | 2024-06 终止支持（记忆），仓库仍列着      |
| Ubuntu 20.04                     | 2.25.1                                                                                               | 网页（Launchpad：`1:2.25.1-1ubuntu3.x`）           | 标准支持 2025-05 结束，之后是 ESM（记忆） |
| Debian 11                        | 2.30.2                                                                                               | 网页（packages.debian.org：`1:2.30.2-1+deb11u5`）  | LTS 2026-08 结束，只剩 ELTS（记忆）       |
| Ubuntu 22.04                     | 2.34.1                                                                                               | 网页（Launchpad）                                  | 标准支持到 2027-04（记忆）                |
| Debian 12                        | 2.39.5                                                                                               | 网页（packages.debian.org）                        | oldstable，仍受支持                       |
| Ubuntu 24.04                     | 2.43.0                                                                                               | 网页（Launchpad）                                  | 受支持                                    |
| Debian 13                        | 2.47.3                                                                                               | 网页（packages.debian.org）                        | stable                                    |
| RHEL、Alma、Rocky 8              | 随小版本更新；8.10 约为 2.43（Oracle Linux 8 的 AppStream 列的是 2.43.7，更早的小版本是 2.31、2.39） | 网页（yum.oracle.com、Red Hat 的公告），部分未核实 | 支持到 2029（记忆）                       |
| RHEL、Alma、Rocky 9              | 2.43.5（9.5）；另有一个升到 2.51 的变更在跟踪中                                                      | 网页（access.redhat.com）                          | 受支持                                    |
| Amazon Linux 2、2023             | 约 2.40 以上                                                                                         | 记忆，未核实                                       | AL2 2026-06 终止（记忆）                  |
| macOS 的 Xcode 命令行工具        | Apple Git 2.39.3、2.39.5 或 2.50.1，取决于工具的版本                                                 | 网页（第三方指南；Apple 没有列出版本的页面）       | 无                                        |
| Git for Windows                  | 当前版本                                                                                             | 记忆                                               | 无                                        |
| Alpine 3.23（在支持列表里）      | 2.5x                                                                                                 | 记忆                                               | 无                                        |

各档下限排除谁：

- 2.25 不排除仓库文档里的任何系统。
- 2.30 排除 Ubuntu 20.04 和 CentOS 7 的 `rh-git227`。
- 2.34 再排除 Debian 11。
- 2.39 再排除 Ubuntu 22.04，它仍在标准支持期内。
- 2.43 再排除 Debian 12、macOS 命令行工具里的 2.39.x 和较旧的 RHEL 8、9 小版本。

### 下限现在是否成立（实测）

在编全的 Git 2.23.0 和系统的 Git 2.43.0 上，`git-read`、`git-rpc`、`git-sync`、`git-write`、`watches` 五个测试文件都通过：130 条里 129 条通过、1 条跳过，两个版本相同；一次运行分别约 27 秒和 35 秒。平时没有任何自动化的检查覆盖这个下限。

## Chromium 97

### 量法

- 读了 `packages/web/vite.config.ts`、`eslint.config.mjs`、`packages/web/postcss/editor-reset-compat.ts`、`packages/web/src/lib/browser-compat.ts`、`packages/web/src/styles.css`、`packages/web/package.json`、`pnpm-workspace.yaml` 和 `docs/design/architecture.md` 的浏览器兼容一节。
- 在 `packages/web/src` 里搜索 `chrom`、`older browser`、`fallback`、`polyfill`、`@supports` 和特性检测，以及 lint 禁用的那些 API 和它们手写的等价写法。
- 确认仓库里没有 browserslist、`@vitejs/plugin-legacy`、为兼容设的 tsconfig 目标，也没有扫描构建产物的测试；`packages/web/test/` 里没有兼容性测试。
- 在所有引用上用 `git log --all --grep` 和 `git grep` 搜索 “Chromium 97”、“97”、WebView、kiosk 等词，找这个下限的理由。
- 构建体积（实测）：在构建好的基线副本里（它的 `packages/`、`scripts/` 和锁文件与 `6016587` 逐字节相同）执行 `cd packages/web && node_modules/.bin/vite build`，得到的 `dist` 与原有的逐字节相同。各个变体的做法是：把 `vite.config.ts` 里的 `"chrome97"` 换成别的目标；可选地去掉 `src/main.tsx` 里对 `browser-compat` 的导入；可选地去掉 `editorResetCompat` 插件和 `cssCodeSplit: false`。每个变体构建后用 `scripts/audit/bundle-size.mjs` 统计。变体要改动仓库副本里的两个文件，所以这里只收统计脚本，不收改文件的脚本。
- 没有运行任何旧版 Chromium；97、99、111 上的实际渲染没有测。

### 下限在哪里声明和检查（源码）

| 位置                                                           | 内容                                                                                                                                                                                                                   |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/web/vite.config.ts:51-54`                            | `build.target: "chrome97"`、`cssTarget: "chrome97"`、`cssCodeSplit: false`（注释：层叠层的转换需要完整的样式表）                                                                                                       |
| `packages/web/vite.config.ts:5, 15-16, 49`                     | 导入并注册 `editorResetCompat()`；Tailwind 以 `optimize: { minify: false }` 运行，好给这个插件留下 reset 的层                                                                                                          |
| `packages/web/postcss/editor-reset-compat.ts:1-88`             | 用 `@csstools/postcss-cascade-layers` 把 `@layer` 展平，再给 CodeMirror 编辑器范围内补上低优先级的 reset 副本（注释：Chromium 97 没有 `@layer`）                                                                       |
| `packages/web/src/lib/browser-compat.ts:1-4`、`src/main.tsx:1` | 经 `@ungap/structured-clone` 补上 `structuredClone`                                                                                                                                                                    |
| `eslint.config.mjs:34-56`                                      | `no-restricted-properties`：`toSorted`、`toReversed`、`toSpliced`、`throwIfAborted`、`Promise.withResolvers`、`AbortSignal.timeout`、`AbortSignal.any`、`Intl.supportedValuesOf`（提示：Chromium 97 的运行环境里没有） |
| `packages/web/package.json:23, 45, 48, 50, 51`                 | `@ungap/structured-clone`、`@types/ungap__structured-clone`、`@csstools/postcss-cascade-layers`、`postcss`、`postcss-selector-parser`                                                                                  |
| `docs/design/architecture.md:134-148`                          | 浏览器兼容一节，含在 Chromium 97 上要复查什么                                                                                                                                                                          |
| `docs/guide/usage.md:11`、`usage.en.md:11`                     | 工作台要求至少 Chromium 97                                                                                                                                                                                             |
| `AGENTS.md:30, 34`、`docs/development/setup.md:146, 151`       | 保持 Chromium 97 兼容；界面改动要在 Chromium 97 的桌面和手机尺寸下人工检查                                                                                                                                             |
| tsconfig、browserslist、plugin-legacy、CI                      | 没有与兼容有关的设置；没有自动化测试检查 Chromium 97，CI 里不运行浏览器                                                                                                                                                |

为什么是 97（源码）：仓库没有给出理由。用户指南只陈述要求，`AGENTS.md`、`setup.md`、`architecture.md` 写的是怎样保持，不是为什么；没有提交提到它。Chromium 97 发布于 2022 年 1 月，比下表里任何一个停在旧版上的系统所能用的版本都新，所以这些系统解释不了 97 这个数。

### 受这个下限影响的代码

| 编号 | 位置                                                                                                                               | 行数                           | 特性（Chrome 版本）                                 | 说明                                                                                                                                                                                                                                                                     |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B1   | `src/lib/browser-compat.ts:1-4`、`src/main.tsx:1`、2 个依赖                                                                        | 源码 5 行，`package.json` 2 行 | `structuredClone`（98；网页：Chrome 98 的发布文章） | `@ungap/structured-clone` 无论如何还装着并被打包：`mdast-util-to-hast`（react-markdown 的依赖）要用它（`pnpm-lock.yaml:4520`）                                                                                                                                           |
| B2   | 只是构建目标                                                                                                                       | 0                              | V8 的静态类字段修复（98）                           | 目标是 `chrome97` 时，转译器把类字段降级成一个辅助函数块，被 12 个块导入；目标是 `chrome98` 时这个块消失（实测）                                                                                                                                                         |
| B3   | `postcss/editor-reset-compat.ts`（88 行），`vite.config.ts` 的 5、15-16、49、53-54 行（6 行），3 个开发依赖，`architecture.md:144` | 源码 94 行，3 个依赖           | `@layer`（99；网页：Chrome 99 的新特性文章）        | 最大的一项。层被展平，CSS 里因此多出 7,028 个 `:not(#\#)` 来抬高优先级，并且必须作为一个文件发布。`styles.css` 里的 `@layer kiteline-editor-reset` 留着，原生就能工作                                                                                                    |
| B4   | `styles.css:238-257`                                                                                                               | 20                             | 独立的 `translate` 属性（104；记忆）                | 给对话框、菜单、提示的过渡用的 `@supports not (translate: 0 1px)` 回退。相关的习惯：`src` 里没有用 Tailwind 的 `translate-*`、`scale-*`、`rotate-*` 工具类（搜索无结果）                                                                                                 |
| B5   | `styles.css:123-128`（31-32 行改成 `100dvh`、`100lvh`）                                                                            | 6                              | `dvh`、`lvh`（108；记忆）                           | `src/lib/viewport.ts` 量的是考虑键盘之后的高度，在任何下限上都留着；设计文档写明它有意不依赖 `dvh`（`architecture.md:140`）                                                                                                                                              |
| B6   | `styles.css:182-187`                                                                                                               | 6                              | `color-mix()`（111；记忆）                          | 占位文字颜色的回退。Tailwind 自己生成的 `@supports (color:color-mix(...))` 回退（4 块）在任何目标下都会输出，去不掉（实测）。TSX 里只用了 4 个带不透明度的工具类。在 97 上，Tailwind 给 `text-muted-foreground/70` 的静态回退用的是浅色主题的颜色（实测 `#596574b3`）    |
| B7   | `eslint.config.mjs:34-56`                                                                                                          | 23                             | 禁用的 API 列表                                     | 各条在这些版本之后不再需要：`Intl.supportedValuesOf` 99，`throwIfAborted` 100，`AbortSignal.timeout` 103，`toSorted`、`toReversed`、`toSpliced` 110，`AbortSignal.any` 116，`Promise.withResolvers` 119（都是记忆）。到 120 整块可以去掉，除非留着它作为下一个下限的机制 |
| B8   | `src/files/text-diff.ts:8`、`navigation-tracker.ts:67, 238, 257`、`lib/cursors.ts:16`                                              | 净变化约 0                     | `throwIfAborted`（100）                             | 手写的 `if (signal.aborted) throw new DOMException(...)`。换成原生方法会改变抛出的值（`signal.reason`），不是单纯的删除                                                                                                                                                  |
| B9   | `src/terminal/display.ts:371`、`src/files/content.ts:39`                                                                           | 净变化约 0                     | `Promise.withResolvers`（119）                      | 两处 `let x!: …` 的延迟 promise 写法，影响很小                                                                                                                                                                                                                           |

另有两处与兼容有关、但对不上具体版本的，不计入：`src/terminal/terminal-aux-keys.tsx:126-129`（4 行，处理 Chromium 97 上 `detail` 为 0 的触摸点击，查不到哪个版本改了这个行为）；`styles.css:341-343` 的一条注释和 `188-195` 的一处 `focus-visible` 覆盖。

不是因为 97 才有的（源码）：xterm 的补丁、从源码构建的 xterm，以及 React、Base UI、CodeMirror 的版本，都是当前版本。

依赖没有被这个下限压住。Tailwind 已经是 v4（`tailwindcss` 和 `@tailwindcss/vite` 4.3.3），它官方支持的范围从 Chrome 111 起（网页：tailwindcss.com 的兼容性页面）；仓库靠 B3、不用变换类的工具类（B4）和人工检查（`architecture.md:144`），让它在支持范围之外运行。Base UI 1.8、React 19.2、xterm 6.1 和 CodeMirror 6 没有查到公布的浏览器下限。

### 各目标的构建体积（实测，`vite build`）

单位是字节，斜线后是 gzip -9 之后的大小。

| 变体                              | 全部 JS               | 首屏 JS 加 CSS                | CSS              |
| --------------------------------- | --------------------- | ----------------------------- | ---------------- |
| 97，现状                          | 8,431,092 / 2,575,667 | 668,153 / 193,850（7 个文件） | 133,099 / 15,856 |
| 98，只改目标                      | 8,411,968 / 2,573,182 | 666,671 / 193,264（6 个文件） | 133,099 / 15,856 |
| 98，改目标并去掉 polyfill         | 8,411,886 / 2,573,207 | 663,564 / 192,162             | 133,099 / 15,856 |
| 99 以上，去掉 polyfill 和层的展平 | 8,412,097 / 2,573,146 | 591,134 / 189,074             | 60,669 / 12,769  |
| 105、108、111（同样的改动）       | 8,412,097 / 2,573,147 | 591,074 / 189,076             | 60,609 / 12,768  |
| 120（同样的改动）                 | 8,412,097 / 2,573,230 | 590,820 / 189,059             | 60,355 / 12,752  |

- 到 98，全部 JS 少约 19 KB（gzip 后约 2.5 KB），只来自类字段不再降级；polyfill 让首屏少约 3 KB（gzip 后约 1 KB）。
- 到 99，CSS 少 54%（原始 72.4 KB，gzip 后 3.1 KB）。
- 99 以上，构建目标本身几乎不再带来变化（CSS 最多差 320 字节）；剩下能省的是手写的 CSS 回退和 lint 条目，这些在上面的构建里没有删。
- 每个变体的构建时间都是约 2 秒。

### 各候选下限累计能删什么

行数是从现有文件里数的；除 B1 和 B3 在实测的构建里确实去掉了以外，其余改动没有实际做过再构建（推断）。

| 下限     | 累计删掉的源码行                                             | 测试行 | 去掉的依赖                                                                            | 构建产物                                                  | 人工检查                                                                                                   |
| -------- | ------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 98       | 5（B1）                                                      | 0      | 2 个直接依赖（`@ungap/structured-clone` 和它的类型；这个库仍作为间接依赖留着）        | JS 少 19 KB（gzip 后 2.5 KB），首屏少 4.6 KB              | 旧浏览器的检查照旧                                                                                         |
| 99       | 99（B1 加 B3），另加 lint 的 1 条                            | 0      | 5 个（再加 `@csstools/postcss-cascade-layers`、`postcss`、`postcss-selector-parser`） | 再加 CSS 少 72 KB（gzip 后 3.1 KB）；CSS 可以重新按块拆分 | 设计文档里“升级 Tailwind、cascade-layers 或 CodeMirror 之后复查编辑器 reset”一步少掉 cascade-layers 的部分 |
| 105      | 119（再加 104 起可去的 B4），lint 少 3 条                    | 0      | 5                                                                                     | 大致不变                                                  | `:has()` 和容器查询可用；代码现在没有为它们做的绕开                                                        |
| 108、109 | 125（再加 B5）                                               | 0      | 5                                                                                     | 大致不变                                                  | 109 是 Windows 7 和 8.1 上最后的 Chrome（记忆）                                                            |
| 111      | 131（再加 B6），lint 的 8 条里少 6 条                        | 0      | 5                                                                                     | 大致不变                                                  | 进入 Tailwind v4 官方支持的范围，`color-mix` 和 oklch 原生可用                                             |
| 120      | 131，再加 lint 配置的 23 行（整块）和两处延迟 promise 的简化 | 0      | 5                                                                                     | CSS 再少 0.3 KB                                           | 无                                                                                                         |

不论哪一档，都还要在下限那个版本的浏览器上人工检查一遍（`setup.md:146`）：抬高下限换的是检查哪个旧版本，不是要不要检查。变短的是设计文档里已知差异的复查清单（`architecture.md:142-146`）。任何一档都没有可删的测试，因为现在就没有兼容性测试。

### 谁受影响

| 人群                                      | 最后可用的 Chrome | 来源                                         |
| ----------------------------------------- | ----------------- | -------------------------------------------- |
| Windows 7、8.1                            | 109               | 记忆（广泛报道过）                           |
| macOS 10.13、10.14                        | 116               | 网页（多家媒体引用的 Chrome 116 企业版说明） |
| macOS 10.15                               | 128               | 记忆，未核实                                 |
| Android 7                                 | 119               | 记忆，未核实                                 |
| 固定在旧内核上的嵌入式或厂商定制 Chromium | 不明              | 仓库里没有说明                               |

## 实测与推断的界线

- 实测：A1、`init -b`、`pathspec-from-file`、`for-each-ref -z`、`%(worktreepath)` 和裸仓库的报告在 2.23.0 与 2.43.0 上的行为；两个版本上的五个测试文件；全部构建体积，以及类字段降级在 98 消失；Tailwind 的 `@supports` 回退在每个目标下都保留。
- 推断：2.23 这个数的理由（来自 `switch` 和 `restore`）；Windows 命令行长度的风险（只是算术）；将来各项改动的行数。
- 没有核实：`translate`（104）、`dvh`（108）、`color-mix`（111）和 lint 列表里各 API 对应的 Chrome 版本，Windows 与 Android 的截止版本（都是记忆）；经网页核实的有 `structuredClone` 98、`@layer` 99、macOS 10.13 和 10.14 停在 116、Tailwind v4 从 111 起。Amazon Linux 和 RHEL 8 的确切 Git 版本。Base UI、React、xterm、CodeMirror 的浏览器下限。
