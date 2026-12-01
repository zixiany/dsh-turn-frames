# dsh-turn-frames

[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0-or-later-blue.svg)](LICENSE)

给 DeepSeek Harness（DSH）对话视图里**真正的一轮**画一个框。当一段对话里混着正文、思维链、工具调用、用户插话和提问回答时，一眼就能看出哪些内容属于同一轮。

[English](README.en.md)

## 特性

- **一轮一个连续框**：每轮只画一个圆角矩形，从第一条可见行量到最后一条；一轮被拆成多少步、多少个过程组和工具块，边线都不会断。轮与轮之间是可用滑杆调整的间距。
- **逐级收窄的竖线**：折叠的过程组在轮框内再画一条更淡的第二级竖线，工具子调用再画第三级。越深越窄越淡，读起来像大纲。
- **设置里可调**：设置 →「轮次框线」：启用开关、框线颜色、强度滑杆、轮间距滑杆（0–100）、三个层级的独立开关，还有一个可折叠的「诊断」行显示当前识别状态。
- **主题安全**：所有颜色都是插件自己墨水色的 `rgba()` 在绘制时算出来的；中间不经过主题变量、`color-mix()` 或自定义属性。

## 安装

在 DSH 里打开 **插件 → 添加插件**，填入以下任意一种：

- **包名**：`dsh-turn-frames`，或 `dsh-turn-frames@0.1.2` 锁版本。
- **仓库地址**：`github:zixiany/dsh-turn-frames`，或 `https://github.com/zixiany/dsh-turn-frames`。
- **本地目录**：把本目录克隆或复制到磁盘任意位置，在同一个对话框里选它。

如果框线没有立刻出现，刷新一次页面。无构建步骤、无 npm 依赖。

## 实现要点

- 每个 Chat 行包裹本来就带 `data-chat-turn`，折叠的过程组也带，所以"这行属于第几轮"不需要额外数据。
- CSS 无法比较相邻行的属性值，所以由一个小 `MutationObserver` 标出每轮的首行、末行、单行。框本身是**每轮一个绝对定位的覆盖层**，按这两行之间的实际范围测量、用内联样式绘制；层级竖线才是生成的样式表规则。
- 可能有多个对话列同时挂载，所以按"真正渲染出盒子的行数"挑当前那一列，而不是靠 DOM 顺序。
- 逐级竖线来自真实的 DOM 嵌套：第二级用 `[data-step-process] [data-step-process-content]`，第三级用 `[data-tool] [data-tool]`，后者在任意深度都会命中。
- 对话列表没有虚拟滚动，所有行都在 DOM 里，因此不需要测量坐标、也不画悬浮层——这是滚动时不抖的原因。

## 数据与隐私

- 框线设置只是展示配置：不写会话日志、不发模型提供方；不联网、不埋点。
- 主机端只写一个 JSON 文件（本插件目录的 `config.json`，可用配置项 `storePath` 改路径），不删除任何其它文件。

## 限制

- 依赖宿主两个属性（`data-chat-flow`、`data-chat-turn`）以及过程组、工具子调用的嵌套结构。DSH 升级若改名，框线会静默消失而不是把界面弄坏。
- 没有回合信息的行（例如还在发送中的本地回声、运行状态行）会落在框外。
- 第三级需要工具子调用在 DOM 里是嵌套的；如果某个版本把它拍平了，这一级自动不显示。
- 只做对话视图；轨迹账本和输入框是另外两个面。

## 开发

```
package.json        bundle 清单（dsh.bundle.patch + dsh.client）
cordis.patch.yml    插入的 row
index.js            主机端：设置路由
client.js           客户端：轮次标记、框线样式、设置页
locale/*.json       插件管理器显示信息
docs/DETAIL.md      更细的中文说明
```

`client.js` 是直接交给 DSH 模块加载器的纯 JavaScript，没有打包器。

## 许可证

GPL-3.0-or-later。版权所有 (C) 2026 zixiany。见 [LICENSE](LICENSE)。
