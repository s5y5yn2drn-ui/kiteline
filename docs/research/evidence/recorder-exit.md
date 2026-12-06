# recorder 意外退出后残留的 tmux 控制客户端

对应报告条目：P8。基线 `main` @ `6016587`（0.5.0），没有改代码。这是对 `recorder-stall.md` 第 2 节的复核和展开。

## 问题

1. recorder 被强行结束之后，残留的控制客户端、程序停住、`recover` 失败这几件事能不能稳定复现。
2. 这是不是实验环境造成的假象；recorder 以别的方式退出时是否一样。
3. 有哪些办法能让停住的会话继续。

## 环境

- 4 核 Linux 容器（Ubuntu 24.04），Node 22，Kiteline 自带的 tmux（`tmux -V` 报 3.4）。从基线的独立副本构建并启动 server 和设备端 agent（`scripts/stack/boot.sh`，带远程 CLI 登录）；agent 用 `nohup` 启动，不在 systemd 下。
- 会话用 `scripts/recorder/lib.sh` 的 `mk` 建立：循环体里把计数写进文件，`exit-logger.sh` 每 0.5 秒记一行。“大量输出”的会话每次迭代执行 `seq 1 3000`，“输出少”的每秒一行。
- 进程用 `/proc/<pid>/comm` 区分 `tmux: client` 和 `tmux: server`。tmux server 本来就是守护进程，父进程是 1 号进程，命令行与客户端相同，只看 `ps` 会把它当成残留的客户端。
- 经过的层：本机的进程接口（`kill`、`/proc`、`lsof`、`strace`、`gdb`、直接连会话私有的 tmux socket）；本机 CLI；远程 CLI 的 `recover`。没有经过浏览器。

## 1. 复现：SIGKILL recorder

脚本：`scripts/recorder/exit-observe.sh`、`exit-recover.sh`。

- 第 1 次（A 大量输出，C 空闲）：SIGKILL 之后 1 秒，A 的控制客户端的父进程变成 1 号进程，C 的客户端消失。A 在 60 秒的观察窗口里一直前进（计数 7514 到 25941），约 85 秒后停在 42388。这期间对 tmux server 做 `strace`，只看到它在读 pty，没有写客户端的输出。
- 第 2 次（同一组会话 `recover` 之后再 SIGKILL）：A 在 1 秒内停住，90 秒不动。残留的客户端父进程是 1 号进程，睡在 `poll` 里，标准输入输出是对端已关闭的 socketpair，另有一个描述符连着 tmux server。tmux server 的 `poll` 集合里只剩信号管道、与客户端的消息通道和监听 socket，不再包含这个客户端的标准输入输出和 pty。会话里的 `seq` 阻塞在写终端。
- 一共 8 次 SIGKILL：5 次在 1 到 3 秒内停住；3 次没有立刻停，其中两次在约 85 秒和约 80 秒后停住（期间没有人碰），另一次在第 22 秒还在前进时残留的客户端就被结束了，没有看到它是否会停。延迟的原因没有查清。
- agent 的日志没有任何记录。本机 `terminal list` 仍显示 `running`；`terminal snapshot` 返回 `recording_unavailable: Recover terminal recording first`，退出码 1；`doctor` 显示 `Recorder: Not running`，每个终端一行 `recording=unavailable; Terminal recorder exited with signal SIGKILL`。
- 经远程 CLI 的 `recover`：对 A 两次都失败。`recover` 本身以 0 退出，显示正在恢复；之后 90 秒 `snapshot` 一直是 `recording_unavailable`，`doctor` 显示 `Actual terminal dimensions were not received; reopen the display and try again`，A 不前进。另一个大量输出的会话 B 也一样。空闲的 C 在 `recover` 之后 5 秒变为可用。

## 2. 是不是环境造成的假象

不是。机制来自控制模式下 tmux 接管客户端的标准输入输出，与 `nohup`、容器或 1 号进程无关。

- recorder 用管道方式启动 `tmux -C`（`packages/terminal-recorder/src/control.ts`），没有让它脱离，也没有在父进程退出时清理。Node 的管道实际是 unix socketpair。SIGKILL 之前用 `lsof` 看：客户端标准输入输出的对端只有 recorder，同一对 socket 也出现在 tmux server 里（控制模式的客户端把标准输入输出交给 server 直接读写）。agent 不持有这些 socket。SIGKILL 之后，客户端的 socket 没有对端。
- 推断：客户端自己只等 server 的消息，退不退出由 server 决定；server 在背压状态下不再读这个客户端的标准输入，看不到对端关闭，所以不让它退出。空闲会话的 server 仍在读，看到对端关闭后客户端就退出了。
- SIGTERM：recorder 走正常的关闭路径，3 秒内所有客户端都退出，没有残留；大量输出的会话继续前进；`doctor` 显示 `exited with code 0`。
- 不经清理的退出：用 `gdb` 让 recorder 直接 `_exit(3)`。`doctor` 显示 `exited with code 3`；两个大量输出的会话都留下父进程为 1 号进程的客户端，3 秒内停住；空闲会话的客户端退出。与 SIGKILL 相同。推断：凡是不经正常关闭路径的退出都会这样。
- 往 recorder 的标准输入写非法的一行没有实测：读代码可知解析失败后走的是正常关闭路径，而且外部写不进它的标准输入。
- 每秒一行的会话：SIGKILL 之后 1 秒内客户端退出，程序继续计数（60 秒里从 55 到 115）。输出少的会话不留残留的客户端。

## 3. 让停住的会话继续的办法

| 办法                                                                       | 结果                                                                                                                              |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 对残留的客户端发 SIGTERM（两次）                                           | 会话都在 0.5 秒内继续前进，之后 `recover` 成功（5 秒内可用）                                                                      |
| 对残留的客户端发 SIGKILL（一次）                                           | 0.6 秒内继续，`recover` 成功                                                                                                      |
| 在会话私有的 socket 上执行 `list-clients`                                  | 列得出残留的客户端，标志是 `attached,focused,control-mode,flow-control,UTF-8`                                                     |
| `detach-client -t <客户端>`、`detach-client -a`、`detach-client -s <会话>` | 退出码都是 0，但不起作用：客户端还在列表里，进程还在，计数不动（三种写法在一个会话上都试过，`-t` 在另一个停住的会话上又试了一次） |
| 本机 `terminal end`（三个带残留客户端的会话）                              | 都成功，退出码 0，不到 1 秒；残留的客户端、tmux server 和会话里的程序都被清掉                                                     |

`kill-server` 和 `detach-client -P` 没有试。

## 没有复现的一条

`recorder-stall.md` 里“输出少的会话 `recover` 成功之后，一旦大量输出又会停住”在这里没有复现：每秒一行的会话在 `recover` 之后改成大量输出，60 秒以上一直前进（计数 1929 到 25325）。这一次测的是残留客户端已经自行退出的会话；前一次是残留客户端还在的会话。

## 局限

- SIGKILL 之后延迟约 80 秒才停住的原因没有查清（当时没有对照 tmux 源码）。
- “重新打开终端视图”这一步没有实际试过，不知道它对卡在恢复中的会话有没有用。
- 用 `list-clients` 找出残留的客户端再发 SIGTERM，是手动做的；由 agent 自动清理没有做原型。让 tmux 补丁排除正在退出的客户端也没有试。
- Windows、macOS 和 systemd 下的情况没有涉及。
