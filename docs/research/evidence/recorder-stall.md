# recorder 不响应或被结束时，各会话里的程序会不会停

对应报告条目：P8。基线 `main` @ `6016587`（0.5.0），没有改代码。

## 问题

1. recorder 进程不响应（用 SIGSTOP 模拟）时，会话里的程序是否停住，各条命令和状态显示什么，恢复之后怎样。
2. 不响应的 recorder 被强行结束之后，程序是否继续，会话能不能 `recover`。
3. 设备端 agent 有没有探测 recorder 存活的机制，有没有现成的强制结束入口；正常情况下经 recorder 的一次往返要多久。

## 环境

- 4 核 Linux 容器（Ubuntu 24.04），Node 22，Kiteline 自带的 tmux（`tmux -V` 报 3.4）。
- 从基线的独立副本构建并启动 server 和设备端 agent（`scripts/stack/boot.sh`，带远程 CLI 登录）。agent 用 `nohup` 启动，不在 systemd 下。
- 三个会话：A 持续大量输出，B 每 0.2 秒输出约 7 字节，C 空闲。A 和 B 的循环每次迭代把计数写进一个文件，从外部每 0.5 秒采样一次，以此判断程序是否前进（`scripts/recorder/setup.sh`、`monitor.sh`；`setup.sh` 是按记录补写的，实验当时这一步是手工做的）。
- 经过的层：本机 CLI 到 agent 的本机 IPC；以网页登录身份经 server 的 RPC；远程 CLI。没有经过浏览器。

## 1. SIGSTOP recorder

脚本：`scripts/recorder/stall.sh`（SIGSTOP 之后约 165 秒发 SIGCONT）。

- A 的计数在 0.3 秒内（下一次采样）停住，之后 165 秒不变，没有自己恢复。
- B 在 165 秒里一直正常前进，速度不变。按补丁的条件（积压的原始输出达到 65536 字节才暂停）估算，B 要约 30 分钟才会被暂停；这是推算，没有等到。
- SIGSTOP 之后 15 秒并发探测：

| 调用                                    | 耗时     | 结果                                                                              |
| --------------------------------------- | -------- | --------------------------------------------------------------------------------- |
| 本机 `terminal list`                    | 0.117 秒 | 退出码 0，所有会话仍显示 `running`。经 server 的 `sessions.list` 里记录状态是可用 |
| 本机 `terminal snapshot`（A、C 各一次） | 30.1 秒  | 退出码 3，`timeout: Recorder did not acknowledge the operation`                   |
| 经 server 的 `sessions.snapshot`        | 30.0 秒  | 结果是 `unknown`，错误码 `timeout`。这是只读操作                                  |
| 本机 `terminal send`（发给 C）          | 30.1 秒  | 退出码 3，`timeout`。这条输入之后也没有执行                                       |
| 本机 `terminal new`                     | 30.1 秒  | 退出码 3，`cancelled: Terminal creation confirmation was interrupted`，带会话 ID  |

- `send` 没有补执行：SIGCONT 之后标记文件没有生成，C 的屏幕上也没有这段文字。`send` 的默认期限是 5 秒，recorder 恢复时期限已过，输入被拒绝（`packages/terminal-recorder/src/input.ts`）。
- `new` 报了失败，会话却建出来了：随后的列表里多一个 `starting` 的会话，SIGCONT 之后变成 `running`，但记录不可用，要手动 `recover`。
- agent 的日志在整个过程中没有新增任何一行。
- SIGCONT 之后：A 在 0.5 秒内恢复，速度与之前相同（约每秒 400 次迭代）；`list` 和 `snapshot` 都在约 0.1 秒内返回，退出码 0。A 的快照尾部连续，`historyGap=false`，粗看没有丢输出（没有逐行核对）。

## 2. SIGSTOP 之后 SIGKILL recorder

脚本：`scripts/recorder/stall-then-kill.sh`。

- SIGSTOP 时 A 停住；10 秒后 SIGKILL。此后 A 在 90 秒以上的时间里一直没有前进，B 照常运行。
- 原因：recorder 为 A 和 B 启动的 tmux 控制客户端（`tmux -C`）没有随 recorder 退出，被 1 号进程收养，停在 `poll` 里，仍然连着各自的 tmux server。空闲的 C 和另一个空闲会话的客户端已经退出。这些客户端与 agent 在同一个进程组里。
- agent 的反应：日志一行都没有，recorder 的标准错误也没有输出。agent 不会自己再启动 recorder：SIGKILL 之后 25 秒内 agent 下面没有子进程，直到有人调用 `recover`，recorder 才被按需启动。
- 此时各处看到的状态：

| 调用                          | 结果                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------ |
| 本机 `terminal list`          | 只有 `running` 一列，看不到记录状态                                                        |
| 远程 `kiteline terminal list` | 4 个会话都是 `running unavailable historyGap Terminal recorder exited with signal SIGKILL` |
| 本机和远程的 `snapshot`       | 约 0.1 秒返回，退出码 1，`recording_unavailable: Recover terminal recording first`         |
| `doctor`                      | `[warn] Recorder: Not running`                                                             |

- 经远程 CLI 对每个会话执行 `recover`（每次约 0.13 秒返回，显示正在恢复）：
  - B 和 C 在 5 秒内变成可用。B 的 `snapshot` 正常（`historyGap=true`）；远程 `send` 给 C 的命令执行了。
  - A 停在“正在恢复”约 60 秒，最后变成不可用：`Actual terminal dimensions were not received; reopen the display and try again`。推断：补丁里判断窗口是否被阻塞时会遍历窗口上所有开了流量控制的客户端，残留的客户端一直有积压，于是改尺寸被推迟，新的客户端收不到尺寸。
- B 恢复成可用之后，残留的客户端仍然在。让 B 改成大量输出，B 在 2 次迭代之内停住，记录状态却还显示可用。
- 手动结束两个残留的客户端：A 和 B 在 1 秒内同时恢复前进。之后再 `recover` A 和另一个会话，1 秒内都变成可用，A 的 `snapshot` 正常（`historyGap=true`）。A 的程序从停住到恢复一直活着，只是被阻塞了约 2 分钟。
- 补充：recorder 正常运行、A 和 B 都在大量输出时直接 SIGKILL（不先 SIGSTOP）。A 和 B 都立刻停住，6 秒内没有前进，并留下两个残留的客户端；结束它们之后 A 和 B 在 2 秒内恢复，4 个会话 `recover` 之后全部可用。（“立刻停住”在后续的重复实验里不是每次都成立，见 `recorder-exit.md`。）

## 3. 存活探测、强制结束入口、往返时间

读代码（`packages/agent/src/terminal/`）：

- agent 里与此相关的定时器只有每 2 秒一次的检查，它只针对记录不可用的会话，直接用 tmux 查 pane，不访问 recorder。没有心跳。
- 各个调用的期限是 `limits.interactionTimeout`（30 秒），超时只让当次调用以“结果未确认”结束，不结束进程。重绘调用没有期限。
- 现成的强制结束入口是一个私有函数（Linux 上是对子进程发 SIGKILL），只在两处走到：recorder 的标准输出解析失败时，和创建会话的取消失败时。正常关闭是先 SIGTERM，30 秒后再 SIGKILL。
- 这些入口都只结束 recorder 本身，不清理它的 tmux 控制客户端。

往返时间（`scripts/recorder/round-trip.sh`，各 20 次）：

| 调用                                          | 负载                   | 中位数        | 最大值    |
| --------------------------------------------- | ---------------------- | ------------- | --------- |
| 经 server `sessions.snapshot`（空闲的 C）     | A、B 都在大量输出      | 13.8 毫秒     | 21.4 毫秒 |
| 经 server `sessions.list`（不经 recorder）    | 同上                   | 14.0 毫秒     | 22.8 毫秒 |
| 经 server `sessions.snapshot`（正在输出的 A） | 同上                   | 17 毫秒       | 27 毫秒   |
| 经 server `sessions.snapshot`（C）            | A 已停、B 仍在大量输出 | 9.6 毫秒      | 12.9 毫秒 |
| 经 server `sessions.list`                     | 同上                   | 8.9 毫秒      | 12.3 毫秒 |
| 本机 CLI `snapshot`                           | 未记                   | 81 到 92 毫秒 | 未记      |
| 本机 CLI `list`                               | 未记                   | 77 到 87 毫秒 | 未记      |

本机 CLI 的耗时主要是 Node 的启动。经 recorder 的往返在毫秒级，与不经 recorder 的对照分不开。第二组原本打算在全部空闲时测，但没能停下 B 的循环，所以如实标注了当时的负载。

## 局限

- B 因积压而停下的时刻没有观察到。
- 残留的客户端在 agent 退出之后是否还在，没有测；没有在 systemd 下测。
- 没有经过浏览器。Windows 和 macOS 没有涉及。
