# continuity：会话的命有多长，终端有多原生

> 长期子 agent `continuity` 的工作文档。端口 8110–8119。临时物：`/tmp/claude-0/s/719184418406/scratchpad/continuity/`，原型：`research/prototypes/continuity/`。
> 标注：【实测】【源码】【他人说法】【推断】。基线 `4c7361a`。

## 0. 接续提示（压缩后先读这里）

- 当前阶段：第 1 轮进行中。
- 实验台：`node research/lab/lab.mjs up --name continuity --port 8110 --devices 2 --repo <临时仓库>`

## 1. 开工前自己的判断（等待被推翻）

1. 会话寿命绑在 agent 进程上，这是选择而不是必然：tmux server 本来就是守护进程，`sessions.recover` 已经能对“只剩 socket”的 pane 重建记录。缺的只是“启动时认领”。预计原型很小。
2. 升级 = 清场，而且是“先全部失联、再逐台清场”：server 先升级，所有设备立刻 426 离线，逐台 SSH 上去升级，每台停 agent 时杀掉全部会话。
3. 真正丢失的不是对话（Claude Code/codex 有 resume），而是正在跑的回合、开发服务器、滚屏、布局与“我在哪”的位置感。
4. 四层结构里 recorder 是最重的自研；但它也是手机恢复画面、快照、wait 的基础。要不要砍，取决于 tmux 自己的 capture 能不能替代。

