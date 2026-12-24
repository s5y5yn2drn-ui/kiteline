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

- 【实测】在清掉容器环境变量后，Claude Code 2.1.357 原生发出 OSC 7501：信任目录时 `state=blocked kind=permission msg="trust this folder"`，进入输入框后 `state=idle app=claude-code`。STATE.md 初始判断 6（programStatus 为 null）是本容器环境变量造成的假象。
- 【实测】Claude Code 2.1.357 默认权限模式是 auto，不再逐条弹权限；仍在 alternate screen。
