# 等待的会话结束时得到什么，以及 `--command` 的原型

对应报告条目：P1、A1（`--command`）。基线 `main` @ `6016587`（0.5.0）。

## 问题

1. 会话里的程序退出时，正在等待的 `wait` 和结束之后才发起的 `wait`、`snapshot` 各得到什么，能不能拿到退出码。
2. 在 recorder 销毁模型之前先把等待者结算成 `ended`，够不够。
3. 用一条命令启动会话（`terminal new --command`）之后，调用方能不能拿到退出码和最后一屏；隔多久再来就拿不到。
4. 设备端 agent 在内存里把结束的结果多留一会儿，能不能补上第 2、3 条留下的空隙。

## 环境

- 4 核 Linux 容器（Ubuntu 24.04），Node 22，Kiteline 自带的 tmux（`tmux -V` 报 3.4）。
- 从基线的独立副本构建，启动 server 和设备端 agent，状态放在私有目录里（`scripts/stack/boot.sh`）。
- 第 1 条在未改动的基线上做；第 2 到 4 条在同一份副本上做了一次性的原型，原型代码不随证据收录，下面用文字说明它改了什么。
- 经过的层：本机 CLI（`kiteline-agent`）到 agent 的本机 IPC，到 recorder，到 tmux。第 4 条另外以网页登录身份经 server 的 RPC 测了一次。没有经过远程 CLI 和浏览器。

## 1. 基线上的现状

脚本：`scripts/wait/waiters-on-exit.sh`、`scripts/wait/silent-exit-change.sh`。会话里执行 `sleep 2; exit 3`；不打印任何内容就退出的情形用 `exec sh -c 'sleep 2; exit 3'`。

| 调用                                                                | 结果                                                                                         |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 等待中的 `--state done,blocked,error`、`--contains`、`--mode quiet` | 文本和 `--json` 都是 `recording_unavailable: Recording interrupted`，退出码 1，等了约 1.6 秒 |
| 等待中的 `--mode change`，登录 shell 退出时打印了 `logout`          | `changed`，退出码 0                                                                          |
| 等待中的 `--mode change`，程序不打印就退出                          | `recording_unavailable`，退出码 1                                                            |
| 结束后再发起的 `snapshot`、`wait`                                   | `not_found: Terminal session does not exist`，退出码 1                                       |

任何一种结果里都没有程序的退出码。`change` 那一例里，紧跟着的 `snapshot` 两次都成功，是因为它落在 `logout` 和真正退出之间；随后的 `wait` 两次都是 `not_found`。

“程序退出”到“已在等待的 `wait` 返回”的延迟（`scripts/wait/exit-latency.sh`，程序先写下纳秒时间戳再退出，`sleep` 从 1.1 到 1.6 秒每次加 0.1 秒）：31、920、827、722、629、523 毫秒。延迟随退出的时刻按 1 秒的周期线性变化，是一个周期刻度，不是固定延迟。推断它来自 recorder 在 tmux 上的存活订阅，每秒检查一次；没有另外验证。

## 2. 原型：销毁模型之前先结算等待者

改动：在 recorder 的 `finish()` 的同一个有序任务里、销毁模型之前，把等待者结算成 `ended`，带退出码和最后一屏。约 15 行，agent 和本机 IPC 不用改。

- 重跑第 1 条的用例：`--state`、`--contains`、`--mode quiet` 都得到 `reason=ended`、`exitCode=3`，退出码 0，标准输出是最后一屏。不打印就退出的 `--mode change` 得到 `ended` 和 3。
- 60 个等待，每 50 毫秒发起一个，跨过退出的时刻：36 个 `ended`（退出码 3），24 个 `not_found`。
- `--contains` 对一个每 100 毫秒打印一行、随后以 3 退出的程序，8 次都得到 `ended` 和 3。
- 每 20 毫秒发起一个等待、共 80 个，重复 10 遍（800 次）：342 次 `ended`，455 次 `not_found`，3 次 `recording_unavailable: Terminal recording is unavailable`。后者出现在 agent 把请求转给 recorder 时，recorder 已经移除了这个会话（`packages/terminal-recorder/src/main.ts`）。下面的延迟阶梯里 0.9 秒那一档也出现过 1 次。

结论：只做这一步，仍然有等待得到 `recording_unavailable`，结束之后才来的调用仍然是 `not_found`。

## 3. 原型：`terminal new --command`

改动：4 个文件，增 16 行、删 3 行。命令字符串交给登录 shell 执行。

- `exit 7` 得到 `ended` 和 7；`true` 得到 0；不存在的命令得到 127 并带错误行；`seq 1 200; exit 4` 加 `--tail 300` 拿到全部 200 行；引号和 `$VAR` 原样到达，变量在 agent 的环境里展开；没有结尾换行的 `printf` 那一行也在。
- `new --command` 的 CLI 耗时 81 到 111 毫秒；从 `new` 返回到命令开始执行 81 到 108 毫秒；加一个会打印并睡 0.3 秒的 profile 之后是 383 毫秒。
- `exit 7` 之后立即 `wait`，约 1000 毫秒返回（999 毫秒）。
- profile 打印的内容出现在最后一屏上，位于命令输出之上，调用方分不清哪些是 profile 打印的。连续快速创建 20 次 `exit 7` 全部成功。

建会话的命令返回之后隔一段时间再 `wait`（`exit 7`，只有第 2、3 条的改动）：

| 延迟（秒）          | 0   | 0.3 | 0.6 | 0.8 | 0.9          | 0.95 | 1.0 | 1.2 | 2   | 5   |
| ------------------- | --- | --- | --- | --- | ------------ | ---- | --- | --- | --- | --- |
| 得到 `ended` 的次数 | 5/5 | 5/5 | 5/5 | 5/5 | 4/5 和 19/20 | 0/20 | 0/5 | 0/5 | 0/5 | 0/5 |

得不到 `ended` 的都是 `not_found`（0.9 秒那档有 1 次是 `recording_unavailable`）。`sleep 1; exit 7` 到 1.2 秒仍是 `ended`，2 秒和 5 秒是 `not_found`。边界取决于第 1 条量到的察觉延迟和 CLI 的启动速度，不是一个稳定的数字。

## 4. 原型：设备端 agent 在内存里保留结束的结果

改动：recorder 发给 agent 的结束消息带上最后一屏（不含滚出屏幕的行）。agent 收到后按会话 ID 存下工作区、退出码和最后一屏，保留 5 分钟，最多 64 条，插入时清掉过期的。`snapshot` 和 `wait` 遇到 `not_found` 或 `recording_unavailable` 时，如果表里有这个 ID、工作区对得上、尚未过期，就返回 `ended`、退出码和最后一屏。共 5 个文件，增 72 行、删 11 行，其中一部分只是把原来的函数体缩进进包装里。结束消息不转发到 server。

- 延迟阶梯：`exit 7` 在 0、0.3、0.6、0.9、1.2、2、5、30 秒各 3/3 得到 `ended` 和 7；`sleep 1; exit 7` 在同样各档各 2/2。
- 第 2 条的 800 次密集等待：800/800 `ended`，没有 `not_found`，也没有 `recording_unavailable`。
- 其他命令：本机 `terminal list` 和经 server 的 `sessions.list` 都不出现这个 ID；`send` 和对已结束 ID 的 `terminal end` 得到 `not_found`，退出码 1；工作区不对时是 `not_found`；`snapshot` 的文本输出是 `reason=ended exitCode=5` 和最后一屏，退出码 0；`--contains hello-final` 在最后一屏上得到 `matched`；`--contains NEVER` 在 0.27 秒内返回 `ended` 和 5，不会一直轮询。
- 经 server：`sessions.wait` 和 `sessions.snapshot` 都得到 `succeeded`、`ended`、退出码 5，server 不用改。
- 测试：recorder 的恢复测试里有两条逐字比对结束消息，消息多了一个字段，这两条失败（139 条里 2 条）。agent 和 CLI 的 5 个终端测试文件 100 条全过，`pnpm typecheck` 通过。

## 5. 几种边界情形

脚本：`scripts/wait/done-then-exit.sh`（基线上可以直接运行；原型上的结果见下）。

- 程序先用 OSC 7501 上报 done 再退出（间隔 0 或 0.5 秒）：正在 `wait --state done` 的调用方在基线和原型上都得到 `matched`，结果里没有退出码。退出之后再发起的 `wait --state done`，基线得到 `not_found`；原型得到 `ended` 和退出码 4，`programStatus` 里能看到 done 记录。
- 等待期间用 `terminal end` 结束会话（会话里在跑 `sleep 100`）：基线得到 `recording_unavailable: Recording interrupted`，退出码 1，之后再等是 `not_found`。原型得到 `ended`，退出码为空，之后再等仍是 `ended` 和空的退出码，因为主动结束也经过同一个结束路径，会写进那张表。
- 原型保留的是不含滚出屏幕部分的最后一屏。结束之后才来的 `wait --tail` 拿不到滚出屏幕的行，立即等待的能拿到（上面 200 行的例子）。
- 记录正在恢复、画面还没取回时程序就退出，原型保留下来的最后一屏是尚未恢复的空屏。

## 局限

- 5 分钟过期和 64 条上限的淘汰没有实际触发，只读过代码。
- 没有经过远程 CLI；经 server 只测了第 4 条里的两个方法。
- 对已结束的会话执行 `recover` 没有测。
- 登录 shell 只用了 bash。
