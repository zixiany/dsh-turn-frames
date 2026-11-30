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

**每一轮画一个覆盖层，而不是每行一段。** 覆盖层是追加在对话列（`div[data-chat-flow]`）里的一个
`<div data-tf-frame="<轮次号>">`，`position: absolute`，用内联样式绘制；坐标由"这一轮第一条可见行
的顶"到"最后一条可见行的底"实测得出。这样无论一轮内部被拆成多少段（折叠过程组、正文、工具块、
插话），外框都是一条连续圆角矩形。

为什么不用"每行一段"：宿主在不同区域之间会插入 4px / 12px / 16px 不等的行距，每行一段的边线
会因此被切成好几截，看起来像断开的。整轮一个覆盖层从构造上就不可能断。

为什么不用 `::before`：最初用伪元素 + `z-index:-1` + `color-mix()` 变量，结果边框、底色完全不显示。
分界点是 `color-mix()`——这个运行环境不认它。现在所有颜色都由 JS 从墨水色算出 `rgba()`，
线宽 1px、透明度 `(12 + 强度×0.34)/100`，底色约 3%。

行级只留三件事（都是内联样式）：轮首行的 `margin-block-start`（轮间距）、首行的 `padding-block-start: 8px`
与末行的 `padding-block-end: 10px`（框内上下留白）。横向留白由样式表的 `[data-tf-run]{padding-inline:20px}` 负责。

**第 2、3 级竖线**是真正的 CSS 规则，直接写在生成样式表里：

```
[data-step-process] [data-step-process-content]  → 左侧 1px、透明度 ×0.62
[data-tool] [data-tool]                          → 左侧 1px、透明度 ×0.44（任意深度命中）
```

## 设置与持久化

- 形状：`{ version, enabled, ink, strength, gap, levels:{turn,process,tool} }`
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
- 折叠组折叠/展开时，覆盖层按行实时重算高度，所以高度跟着变；如果某一帧没跟上，最多一个 rAF 就纠正。
- 第三级在工具子调用被拍平时不显示。
- 依赖非公开属性，DSH 改名会静默失效。

## 验证方法

1. 打开一段有工具调用和多轮对话的会话，确认每一轮都有独立的圆角框，**左右边线从框顶到框底连续不断**，轮间有间距。
2. 展开一个折叠的过程组，确认组内出现更淡的第二级竖线。
3. 展开一个带子调用的工具（例如并行调用），确认第三级竖线出现。
4. 设置里把强度拉到 0 和 100，确认边线可见度跟着变；关掉第 2 级确认那条线消失；拖轮间距确认轮间空白跟着变。
5. 切换会话、折叠展开、滚动，确认框不闪、不抖、不错位、不残留。
