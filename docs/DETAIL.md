# 轮次框线（dsh-turn-frames）实现细节

## 要解决的问题

一段长对话里，正文、思维链、工具调用、用户插话、提问回答是平铺在同一列里的兄弟节点，
没有任何"这一轮"的容器。因此很难一眼看出哪些行属于同一轮，尤其是中途有插话和问答时。

## 宿主的既有锚点

| 锚点 | 位置 | 含义 |
| --- | --- | --- |
| `data-chat-flow` | 对话列 `div`，折叠组的正文里也有一个 | 列容器（**不是**行的父节点） |
| `data-slot="conversation.chat.flow"` | 列下面那个 `display:contents` 锚点 | 行的真正父节点 |
| `data-chat-turn` | 每个行包裹（`ChatNodeSeat`）、每个折叠组（`ChatGroupSeat`） | 该行属于第几轮（数字） |
| `data-chat-flow-kind` | 行包裹 | 节点类型：`user`、`assistant-step`、`tool-call`、`turn-trigger`、`turn-tail`、`turn-process`、`steering`、`question-reply` 等 |
| `data-step-process` / `data-step-process-content` | 折叠组外壳 / 组内正文 | 真正的 DOM 嵌套，第二级竖线由此而来 |
| `data-tool` | 工具行根节点 | 子调用嵌套渲染，第三级竖线由此而来 |

**第一个坑（0.1.0 修复）**：flow 槽不是直接渲染行，而是先渲染一个 `display:contents`
的锚点元素，行是这个锚点的子节点。因此"列的直接子元素"里只有一个锚点，找不到任何
`data-chat-turn`，而 `[data-chat-flow] > [data-tf-run]` 这类后代选择器也永远不命中。
现在的做法：JS 先找锚点（找不到再从第一个顶层行向上走），CSS 完全不依赖祖先结构，
只用插件自己打的 `data-tf-*` 标记。

注意：折叠组正文里的那个 `data-chat-flow` 会让人误以为组内成员是顶层行；实际标记只
遍历锚点的直接子节点，所以组内成员不会被当成一轮的边界。

## 标记逻辑（唯一的 JS）

CSS 不能把"这一行的 `data-chat-turn`"和"下一行的 `data-chat-turn`"做比较，所以：

1. `MutationObserver` 观察 `document.body`（子节点变化），用 `requestAnimationFrame` 合并；
2. 每次取列元素 `[data-chat-flow]:not([data-step-process-content])`，若换了元素就重绑；
3. 用"直接子节点的 `data-chat-turn` 序列"作为签名，签名没变就直接跳过；
4. 变的时侯按轮分组，给每行打 `data-tf-run`，并给首行 `data-tf-first`、末行 `data-tf-last`、单行 `data-tf-solo`。

设置属性不会触发自身观察（`attributeFilter` 只含 `data-chat-turn`），所以不会自激。

## 绘制方式

**第 1 级（整轮框）不是样式表画的，而是行里插入的一个真实 `<div data-tf-box>`，用内联样式绘制。**

原因是一次踩坑：最初用 `::before` + `z-index:-1` + `color-mix()` 变量，结果**边框、底色完全不显示**（而 `padding-inline` 这类普通声明正常生效）。
逐步排除后确认，分界点就是 `color-mix()`——这个运行环境不认它。现在：

- 所有颜色都由 JS 从墨水色算出 `rgba()`，例如线宽 1px、透明度 `(12 + 强度×0.34)/100`；
- 框元素的 `left/right` 各内缩 2px，`top/bottom` 在首/末行贴齐行沿（0），中间行外扩 2px 去覆盖宿主 4px 行距；
- 首行加 `padding-block-start: 8px`、末行加 `padding-block-end: 10px`，并加内联 `margin-block` 制造轮间距（内联样式能压过宿主的 `margin-top: var(--dsh-chat-flow-gap)`）；
- 圆角 12px：首行 `12px 12px 0 0`，末行 `0 0 12px 12px`，单行整圈。

**第 2、3 级竖线**是真正的 CSS 规则，直接写在生成样式表里：

```
[data-step-process] [data-step-process-content]  → 左侧 1px、透明度 ×0.62
[data-tool] [data-tool]                          → 左侧 1px、透明度 ×0.44（任意深度命中）
```

## 设置与持久化

- 形状：`{ version, enabled, ink, accent, strength, gap, levels:{turn,process,tool}, markInputs }`
- `strength` 0–100 决定线/底色浓度；`gap` 0–100 决定轮间距（默认 50，滑杆正中）。
- host 路由：`/api/turn-frames/config`，GET/POST，整文件重写 `config.json`；
  主机端只做形状校验（hex、0–100 整数、布尔），未知字段丢弃。
- 浏览器缓存键：`dsh.turn-frames.v1`，路由不可用时仍能生效。
- 设置页注册在 `settings.section`，`id: turn-frames`，`order: 62`。

## 已知边界

- **`color-mix()` 不可用**：最初全部视觉都靠它，结果一条线都不显示；现在一律用 `rgba()`。
- **同时挂载多个对话列**：早期按 `document.querySelector` 取第一个 `[data-chat-flow]`，标记全打在了隐藏列上（诊断里 `turns 4` 而实际 16 轮）。现在按"渲染出盒子的行数"挑列。
- **行不是列的直接子节点**：flow 槽是 `display:contents` 锚点，祖先选择器不可靠，一律只用自己的 `data-tf-*` 标记。
- **客户端 bundle 有缓存**：改完 `client.js` 必须"关-开 bundle"（或重启应用）再刷新页面，否则加载的仍是旧字节。
- 没有轮次信息的行（本地发送回声、运行状态行）落在框外。
- 折叠组折叠状态下框只有组标题那一行的高度，展开后自然变高——因为框是行级的，跟着走。
- 第三级在工具子调用被拍平时不显示。
- 依赖非公开属性，DSH 改名会静默失效。

## 验证方法

1. 打开一段有工具调用和多轮对话的会话，确认每一轮都有独立的圆角框，轮间有缝。
2. 展开一个折叠的过程组，确认组内出现更淡的第二级竖线。
3. 展开一个带子调用的工具（例如并行调用），确认第三级竖线出现。
4. 找一条用户插话或提问回答，确认它是虚线边界 + 强调色短条。
5. 设置里把强度拉到 0 和 100，确认边线可见度跟着变；关掉第 2 级确认那条线消失。
6. 切换会话、折叠展开、滚动，确认框不闪、不抖、不错位。
