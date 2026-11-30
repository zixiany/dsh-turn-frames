window.__ModuleLoader__.load({
  id: 'dsh-turn-frames',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    // ---------------------------------------------------------------------
    // Why this plugin can be pure CSS plus a tiny marking pass:
    //
    //  • Every Chat row wrapper carries `data-chat-turn` (ChatNodeSeat), and a
    //    folded process group carries it too, so "which Turn is this row in"
    //    is already in the DOM. There is no per-Turn container element.
    //  • Rows are children of the flow slot's `display: contents` anchor
    //    (`[data-slot="conversation.chat.flow"]`), not of `div[data-chat-flow]`,
    //    so no ancestor selector is trusted; only our own marks are.
    //  • The Chat list is not windowed, so every row exists and CSS sees them.
    //  • CSS cannot compare a row's attribute with the next row's, so first and
    //    last rows of each Turn are marked here. Everything else is stylesheet.
    //
    // Nested rails come from real DOM nesting:
    //  • level 2 — `[data-step-process] [data-step-process-content]`
    //  • level 3 — tool rows nest their subcalls, so `[data-tool] [data-tool]`
    //    matches at every depth and each nested row adds its own rail.
    // ---------------------------------------------------------------------

    const ROUTE = 'api/turn-frames/config'
    const CACHE_KEY = 'dsh.turn-frames.v1'
    const NS = 'turnFrames'
    const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
    const MARK_ATTRS = ['data-tf-run', 'data-tf-first', 'data-tf-last', 'data-tf-solo']

    const DEFAULTS = {
      enabled: true,
      ink: '#80ac89',
      strength: 45,
      gap: 50,
      levels: { turn: true, process: true, tool: true },
    }

    const DICT_ZH = {
      'section.label': '轮次框线',
      'page.title': '轮次框线',
      'page.desc': '给「对话」里真正的一轮画一个连续的框：整轮只有一个圆角矩形，从第一条到最后一条都在里面，思维链、工具块、正文分段再多也不会把边线切断；折叠的过程组与工具子调用在其内部再收窄一条竖线。',
      'action.enable': '启用',
      'action.reset': '恢复默认',
      'color.heading': '颜色',
      'color.ink': '框线',
      'strength.heading': '强度',
      'gap.heading': '轮间距',
      'strength.value': '当前',
      'level.heading': '显示层级',
      'level.turn': '第 1 级：整轮外框',
      'level.process': '第 2 级：折叠的过程组',
      'level.tool': '第 3 级：工具子调用',
      'mark.heading': '额外标注',
      'status.saved': '已保存',      'status.saving': '保存中…',
      'status.local': '仅本地暂存',
      'hint.scope': '只改对话视图的框线，不改变字号、间距和正文颜色；轨迹视图不受影响。',
      'hint.levels': '每一级都要比上一级更淡、更窄，形成大纲感；关掉某一级只会少一条竖线。',
      'hint.cache': '设置存在插件目录的 config.json，浏览器里另留一份缓存。',
      'note.plain': '无回合信息的行（例如正在发送的本地回声）会落在框外。',
      'diag.label': '诊断',
    }
    const DICT_EN = {
      'section.label': 'Turn frames',
      'page.title': 'Turn frames',
      'page.desc': 'Frames each real Turn in Chat with one continuous rounded rectangle: however the flow splits a Turn into steps and regions, the border never breaks. A folded process group and nested tool subcalls add narrower rails inside it.',
      'action.enable': 'Enabled',
      'action.reset': 'Reset',
      'color.heading': 'Colours',
      'color.ink': 'Frame',
      'strength.heading': 'Strength',
      'gap.heading': 'Turn gap',
      'strength.value': 'Now',
      'level.heading': 'Levels',
      'level.turn': 'Level 1: whole Turn',
      'level.process': 'Level 2: folded process group',
      'level.tool': 'Level 3: tool subcalls',
      'mark.heading': 'Extra marks',
      'status.saved': 'Saved',
      'status.saving': 'Saving…',
      'status.local': 'Local only',
      'hint.scope': 'Frame styling only — font size, spacing and text colour are untouched. The Trajectory view is unaffected.',
      'hint.levels': 'Each level is lighter and narrower than the one above it. Turning a level off only removes that rail.',
      'hint.cache': 'Settings live in the plugin folder as config.json, with a browser cache beside it.',
      'note.plain': 'Rows without Turn information, such as a local echo still being sent, stay outside the frame.',
      'diag.label': 'Diagnostics',
    }

    function makeTranslator(t) {
      return function translate(key) {
        if (typeof t === 'function') {
          try {
            const value = t(key)
            if (typeof value === 'string' && value !== '' && value !== key) return value
          } catch (_translatorFailed) {
            // Fall through to the built-in copy.
          }
        }
        const fallback = DICT_ZH[key]
        return fallback === undefined ? key : fallback
      }
    }

    const isObject = value => value !== null && typeof value === 'object'
    const hexOr = (value, fallback) => (typeof value === 'string' && HEX_RE.test(value) ? value.toLowerCase() : fallback)
    const clampInt = (value, fallback, max = 100) => {
      const numeric = typeof value === 'number' ? value : Number(value)
      if (!Number.isFinite(numeric)) return fallback
      return Math.min(max, Math.max(0, Math.round(numeric)))
    }

    /** Normalize one incoming settings object; missing fields keep the previous value. */
    function normalize(value, fallback) {
      const source = isObject(value) ? value : {}
      const previous = isObject(fallback) ? fallback : DEFAULTS
      const levels = isObject(source.levels) ? source.levels : isObject(previous.levels) ? previous.levels : DEFAULTS.levels
      return {
        enabled: source.enabled !== false,
        ink: hexOr(source.ink, hexOr(previous.ink, DEFAULTS.ink)),
        strength: clampInt(source.strength === undefined ? previous.strength : source.strength, DEFAULTS.strength),
        gap: clampInt(source.gap === undefined ? previous.gap : source.gap, DEFAULTS.gap, 100),
        levels: {
          turn: levels.turn !== false,
          process: levels.process !== false,
          tool: levels.tool !== false,
        },
      }
    }

    // ---------------------------------------------------------------------
    // Stylesheet
    // ---------------------------------------------------------------------

    /** The complete stylesheet for one setting; empty while disabled. */
    function buildCss(config) {
      if (config.enabled !== true) return '/* turn-frames: disabled */\n'
      const ink = config.ink || DEFAULTS.ink
      const lineAlpha = (12 + config.strength * 0.34) / 100
      // Plain `rgba()` throughout: `color-mix()` and custom-property indirection
      // were the one difference between the rules that never painted here and
      // the ones that did, so nothing in this file depends on them.
      const rail2 = rgba(ink, lineAlpha * 0.62)
      const rail3 = rgba(ink, lineAlpha * 0.44)
      const parts = []
      if (config.levels.turn === true) {
        // Level 1 geometry is painted in JS (`paintRow`) with a real child
        // element; this rule only owns the row's own layout.
        parts.push('[data-tf-run]{position:relative;padding-inline:20px;}')
      }
      if (config.levels.process === true) {
        // Level 2. The group's body is genuinely nested, so one rail inside the
        // group narrows the whole folded process block.
        parts.push('[data-step-process] [data-step-process-content]{'
          + `border-inline-start:1px solid ${rail2};margin-inline-start:10px;padding-inline-start:12px;}`)
      }
      if (config.levels.tool === true) {
        // Level 3. Tool rows nest their subcalls, so this matches at every
        // depth and each nested row contributes its own narrower rail.
        parts.push('[data-tool] [data-tool]{'
          + `border-inline-start:1px solid ${rail3};margin-inline-start:10px;padding-inline-start:10px;}`)
      }
      return parts.length === 0 ? '/* turn-frames: no rules */\n' : `${parts.join('\n')}\n`
    }

    // ---------------------------------------------------------------------
    // Turn-run marking: the only logic CSS cannot express.
    // ---------------------------------------------------------------------
    const state = {
      column: null,
      flow: null,
      observer: null,
      docObserver: null,
      signature: null,
      frame: null,
      timer: null,
      debug: { css: false, container: false, rows: 0, runs: 0, error: null, cssLen: 0, turnRule: false, varOk: false, flows: 0, boxes: 0 },
    }

    /** Drop every mark inside the column, so a removed Turn leaves no residue. */
    function clearMarks(column) {
      for (const row of Array.from(column.children)) {
        for (const attribute of MARK_ATTRS) row.removeAttribute(attribute)
        resetRow(row)
      }
      if (state.flow !== null) for (const element of framesOf(state.flow)) element.remove()
      state.signature = null
    }

    /**
     * Whether this row renders a box. `data-turn-process-hidden` cannot be
     * trusted on its own: a completed Turn's process control carries it while
     * still being visible ("已完成，用时 …"), and dropping that row put the bar
     * outside every frame. Measured height is the truth.
     */
    function isShown(row) {
      if (row.hasAttribute('hidden')) return false
      const rect = row.getBoundingClientRect()
      return rect.height > 1 || rect.width > 1
    }

    const FRAME_ATTR = 'data-tf-frame'

    /** `#rrggbb` or `#rgb` into channel values. */
    function hexRgb(hex) {
      const raw = hex.replace('#', '')
      const full = raw.length === 3 ? raw.split('').map(part => part + part).join('') : raw
      const value = Number.parseInt(full, 16)
      return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 }
    }

    /** One CSS colour string; no `color-mix` and no custom property involved. */
    function rgba(hex, alpha) {
      const { r, g, b } = hexRgb(hex)
      return `rgba(${r}, ${g}, ${b}, ${Math.round(alpha * 1000) / 1000})`
    }

    /** Every per-Turn overlay frame currently parented by one flow column. */
    function framesOf(flow) {
      return Array.from(flow.children).filter(element => element.hasAttribute(FRAME_ATTR))
    }

    /** Undo the row-level layout this plugin added. */
    function resetRow(row) {
      row.style.marginBlockStart = ''
      row.style.marginBlockEnd = ''
      row.style.paddingBlockStart = ''
      row.style.paddingBlockEnd = ''
    }

    /** `first`, `mid`, `last` or `solo` inside a Turn run. */
    function partOf(row) {
      if (row.hasAttribute('data-tf-solo')) return 'solo'
      if (row.hasAttribute('data-tf-first')) return 'first'
      if (row.hasAttribute('data-tf-last')) return 'last'
      return 'mid'
    }

    /**
     * Paint one continuous frame per Turn.
     *
     * A box per row cut the side lines into segments wherever the flow leaves
     * space between regions — a folded process group, an answer step, a
     * steering note — so the frame read as several broken pieces. One overlay
     * per Turn, measured from its first visible row to its last, cannot break
     * that way.
     */
    function paintColumn() {
      const container = state.column
      const flow = state.flow
      if (container === null || flow === null) return
      const config = snapshot
      const enabled = config.enabled === true && config.levels.turn === true
      const existing = new Map()
      for (const element of framesOf(flow)) existing.set(element.getAttribute(FRAME_ATTR), element)
      if (!enabled) {
        for (const element of existing.values()) element.remove()
        for (const row of Array.from(container.children)) resetRow(row)
        return
      }
      // Row-level layout first: the gap before a Turn and the breathing room at
      // its ends are row styles, so the frame below is measured after they apply.
      for (const row of Array.from(container.children)) {
        if (!row.hasAttribute('data-tf-run')) continue
        const part = partOf(row)
        row.style.marginBlockStart = part === 'first' || part === 'solo' ? `${config.gap}px` : ''
        row.style.marginBlockEnd = ''
        row.style.paddingBlockStart = part === 'first' || part === 'solo' ? '8px' : ''
        row.style.paddingBlockEnd = part === 'last' || part === 'solo' ? '10px' : ''
      }
      const lineAlpha = (12 + config.strength * 0.34) / 100
      const washAlpha = (0.8 + config.strength * 0.05) / 100
      const border = `1px solid ${rgba(config.ink, lineAlpha)}`
      const wash = rgba(config.ink, washAlpha)
      const base = flow.getBoundingClientRect()
      const used = new Set()
      const settle = rows => {
        const shown = rows.filter(isShown)
        if (shown.length === 0) return
        const top = shown[0].getBoundingClientRect()
        const bottom = shown[shown.length - 1].getBoundingClientRect()
        const height = bottom.bottom - top.top
        if (height < 2) return
        const turn = shown[0].getAttribute('data-chat-turn') ?? '0'
        let frame = existing.get(turn) ?? null
        if (frame === null) {
          frame = document.createElement('div')
          frame.setAttribute(FRAME_ATTR, turn)
          frame.setAttribute('aria-hidden', 'true')
          flow.appendChild(frame)
        }
        used.add(turn)
        const style = frame.style
        style.position = 'absolute'
        style.boxSizing = 'border-box'
        style.left = `${Math.round(top.left - base.left) + 2}px`
        style.top = `${Math.round(top.top - base.top)}px`
        style.width = `${Math.max(0, Math.round(top.width) - 4)}px`
        style.height = `${Math.round(height)}px`
        style.border = border
        style.borderRadius = '12px'
        style.background = wash
        style.pointerEvents = 'none'
      }
      let run = null
      for (const row of Array.from(container.children)) {
        if (!row.hasAttribute('data-tf-run')) continue
        if (row.hasAttribute('data-tf-first')) {
          if (run !== null) settle(run)
          run = []
        }
        if (run !== null) run.push(row)
      }
      if (run !== null) settle(run)
      for (const [turn, element] of existing) if (!used.has(turn)) element.remove()
    }

    /** Mark first, last and solo rows of every Turn run under one column. */
    function markColumn(column) {
      const rows = []
      for (const row of Array.from(column.children)) {
        if (row.hasAttribute('data-chat-turn')) rows.push(row)
        else for (const attribute of MARK_ATTRS) row.removeAttribute(attribute)
      }
      let run = []
      let current = null
      const flush = () => {
        if (run.length === 0) return
        const shown = run.filter(isShown)
        const first = shown[0]
        const last = shown[shown.length - 1]
        for (const row of run) {
          row.setAttribute('data-tf-run', '')
          row.toggleAttribute('data-tf-first', row === first)
          row.toggleAttribute('data-tf-last', row === last)
          row.toggleAttribute('data-tf-solo', shown.length === 1 && row === first)
        }
        run = []
      }
      for (const row of rows) {
        const turn = row.getAttribute('data-chat-turn')
        if (turn !== current) {
          flush()
          current = turn
        }
        run.push(row)
      }
      flush()
    }

    /** Recompute only when the visible Turn layout actually changed. */
    function tick() {
      state.frame = null
      try {
        const picked = runContainer()
        const container = picked === null ? null : picked.container
        const styleElement = document.querySelector('style[data-plugin="turn-frames/frames"]')
        const cssText = styleElement === null ? '' : styleElement.textContent
        const base = { css: styleElement !== null, cssLen: cssText.length, turnRule: cssText.includes('[data-tf-run]'), flows: document.querySelectorAll('[data-chat-flow]:not([data-step-process-content])').length }
        if (container === null) {
          if (state.column !== null) clearMarks(state.column)
          if (state.flow !== null) for (const element of framesOf(state.flow)) element.remove()
          state.column = null
          state.flow = null
          reportDebug(Object.assign(base, { container: false, rows: 0, runs: 0, varOk: false, boxes: 0, error: null }))
          return
        }
        if (container !== state.column) {
          if (state.observer !== null) state.observer.disconnect()
          state.column = container
          state.flow = picked.flow
          state.signature = null
          state.observer = new MutationObserver(schedule)
          state.observer.observe(container, { childList: true, attributes: true, attributeFilter: ['data-chat-turn', 'data-turn-process-hidden'] })
        }
        const signature = Array.from(container.children)
          .map(row => `${row.getAttribute('data-chat-turn') ?? '-'}${isShown(row) ? '' : 'h'}`)
          .join('|')
        if (signature !== state.signature) {
          state.signature = signature
          markColumn(container)
        }
        // Unconditional: a React re-render can drop an overlay while the row
        // keys stay the same, and this repaint puts it back.
        paintColumn()
        const boxes = (state.flow === null ? [] : framesOf(state.flow)).filter((element) => {
          const rect = element.getBoundingClientRect()
          return rect.width > 0 && rect.height > 0
        }).length
        reportDebug(Object.assign(base, {
          container: true,
          rows: container.querySelectorAll('[data-tf-run]').length,
          runs: container.querySelectorAll('[data-tf-first]').length,
          varOk: false,
          boxes,
          error: null,
        }))
      } catch (error) {
        reportDebug({
          css: false, cssLen: 0, turnRule: false, container: state.column !== null, rows: 0, runs: 0, varOk: false, flows: 0,
          error: error !== null && typeof error === 'object' && error.message !== undefined ? String(error.message) : String(error),
        })
      }
    }

    /** Publish the diagnostic once per actual change, never per frame. */
    function reportDebug(next) {
      const last = state.debug
      if (Object.keys(next).every(key => last[key] === next[key])) return
      state.debug = next
      publish({ debug: next })
    }

    /**
     * The element whose direct children are the top-level Chat rows.
     *
     * Several conversation columns can stay mounted at once (open tabs, cached
     * transcripts), and `querySelector` returns the first in DOM order — which
     * is often a hidden one. Rows are chosen by how many of them actually have
     * a rendered box, so the marks always land on the transcript on screen.
     */
    function runContainer() {
      if (state.column !== null && state.flow !== null && state.column.isConnected && visibleRows(state.column) > 0) {
        return { container: state.column, flow: state.flow }
      }
      let best = null
      let bestFlow = null
      let bestScore = 0
      for (const flow of document.querySelectorAll('[data-chat-flow]:not([data-step-process-content])')) {
        const candidates = []
        const anchor = flow.querySelector('[data-slot="conversation.chat.flow"]')
        if (anchor !== null && anchor.parentElement === flow) candidates.push(anchor)
        for (const row of flow.querySelectorAll('[data-chat-turn]')) {
          if (row.closest('[data-step-process-content]') === null && row.parentElement !== null) candidates.push(row.parentElement)
        }
        for (const container of candidates) {
          const score = visibleRows(container)
          if (score > bestScore) {
            best = container
            bestFlow = flow
            bestScore = score
          }
        }
      }
      return best === null ? null : { container: best, flow: bestFlow }
    }

    /** Count rows that render a box; a hidden column reports zero. */
    function visibleRows(container) {
      let shown = 0
      for (const row of container.children) {
        if (!row.hasAttribute('data-chat-turn')) continue
        const rect = row.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) shown += 1
      }
      return shown
    }

    function schedule() {
      if (state.frame !== null) return
      state.frame = window.requestAnimationFrame(tick)
    }

    /** Start (or restart) marking; returns the disposer. */
    function watchTurns() {
      state.column = null
      state.flow = null
      state.signature = null
      if (state.observer !== null) state.observer.disconnect()
      state.observer = null
      // The column is replaced on session switches, so watch the document at
      // low cost and rebind whenever the query returns another element.
      state.docObserver = new MutationObserver(schedule)
      state.docObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-chat-turn', 'data-turn-process-hidden'],
      })
      schedule()
      // A transcript that was mounted but never mutated (a tab the reader
      // switches to) still needs its marks, so a slow tick re-checks which
      // column is visible. It is O(1) while the current column stays visible.
      state.timer = window.setInterval(schedule, 800)
      return () => {
        if (state.timer !== null) window.clearInterval(state.timer)
        state.timer = null
        if (state.frame !== null) window.cancelAnimationFrame(state.frame)
        state.frame = null
        if (state.observer !== null) state.observer.disconnect()
        if (state.docObserver !== null) state.docObserver.disconnect()
        state.observer = null
        state.docObserver = null
        if (state.column !== null) clearMarks(state.column)
        state.column = null
      }
    }

    // ---------------------------------------------------------------------
    // Settings store: one module-level source for the stylesheet and the page.
    // ---------------------------------------------------------------------
    let snapshot = { enabled: true, ink: DEFAULTS.ink, strength: DEFAULTS.strength, gap: DEFAULTS.gap, levels: Object.assign({}, DEFAULTS.levels), status: 'idle', save: 'idle', error: null, debug: { css: false, container: false, rows: 0, runs: 0, error: null, cssLen: 0, turnRule: false, varOk: false, flows: 0, boxes: 0 } }
    let saveTimer = null
    let loadPromise = null
    const listeners = new Set()

    function publish(patch) {
      snapshot = Object.assign({}, snapshot, patch)
      for (const listener of Array.from(listeners)) listener()
    }

    function subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    }

    function getSnapshot() {
      return snapshot
    }

    function payload() {
      return {
        version: 1,
        enabled: snapshot.enabled,
        ink: snapshot.ink,
        strength: snapshot.strength,
        gap: snapshot.gap,
        levels: snapshot.levels,
      }
    }

    function readCache() {
      try {
        const raw = window.localStorage.getItem(CACHE_KEY)
        return raw === null ? null : normalize(JSON.parse(raw), DEFAULTS)
      } catch (_cacheUnavailable) {
        return null
      }
    }

    function writeCache(settings) {
      try {
        window.localStorage.setItem(CACHE_KEY, JSON.stringify({
          version: 1,
          enabled: settings.enabled,
          ink: settings.ink,
          strength: settings.strength,
          gap: settings.gap,
          levels: settings.levels,
        }))
      } catch (_cacheUnavailable) {
        // Private mode or quota: the in-memory settings still work this run.
      }
    }

    async function requestSettings(method, body) {
      const url = new URL(ROUTE, document.baseURI)
      const init = { method, headers: {}, cache: 'no-store' }
      if (body !== undefined) {
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(body)
      }
      const carrier = globalThis.__DSH_TRANSPORT__ !== undefined && globalThis.__DSH_TRANSPORT__ !== null
        ? globalThis.__DSH_TRANSPORT__.fetch
        : undefined
      const response = typeof carrier === 'function' ? await carrier(url.href, init) : await fetch(url.href, init)
      if (!response.ok) {
        let text = ''
        try { text = await response.text() } catch (_unreadable) { text = '' }
        return { ok: false, error: { code: `http/${response.status}`, message: text.slice(0, 200) } }
      }
      return response.json()
    }

    async function flushSettings() {
      try {
        const response = await requestSettings('POST', payload())
        publish(response !== null && response.ok === true
          ? { save: 'saved', error: null }
          : { save: 'failed', error: response !== null && response.error !== undefined ? response.error.message : null })
      } catch (error) {
        publish({
          save: 'failed',
          error: error !== null && typeof error === 'object' && error.message !== undefined ? String(error.message) : String(error),
        })
      }
    }

    function queueSave() {
      writeCache(snapshot)
      publish({ save: 'pending' })
      if (saveTimer !== null) window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(() => { saveTimer = null; void flushSettings() }, 300)
    }

    function setField(key, value) {
      publish({ [key]: value })
      queueSave()
    }

    function setLevel(key, enabled) {
      publish({ levels: Object.assign({}, snapshot.levels, { [key]: enabled === true }) })
      queueSave()
    }

    function resetSettings() {
      publish({
        ink: DEFAULTS.ink,
        strength: DEFAULTS.strength,
        gap: DEFAULTS.gap,
        levels: Object.assign({}, DEFAULTS.levels),
        enabled: true,
      })
      queueSave()
    }

    /** Load the Host copy once per page; a browser cache covers an offline route. */
    function ensureSettings() {
      if (loadPromise !== null) return loadPromise
      loadPromise = (async () => {
        const cached = readCache()
        if (cached !== null) publish(cached)
        publish({ status: 'loading' })
        try {
          const response = await requestSettings('GET')
          if (response !== null && response.ok === true && response.value !== undefined && response.value !== null) {
            const host = normalize(response.value, snapshot)
            publish(Object.assign({ status: 'ready', error: null }, host))
            writeCache(host)
          } else {
            publish({
              status: 'ready',
              error: response !== null && response.error !== undefined ? response.error.message : null,
            })
          }
        } catch (error) {
          publish({
            status: 'ready',
            error: error !== null && typeof error === 'object' && error.message !== undefined ? String(error.message) : String(error),
          })
        }
        return snapshot
      })()
      return loadPromise
    }

    // ---------------------------------------------------------------------
    // Settings page
    // ---------------------------------------------------------------------
    function ColorRow(props) {
      const { label, color, onColor } = props
      const [draft, setDraft] = React.useState(color)
      React.useEffect(() => { setDraft(color) }, [color])
      const commit = value => { if (HEX_RE.test(value)) onColor(value) }
      return h('div', { className: 'tf-row' }, [
        h('span', { key: 'name', className: 'tf-name' }, label),
        h('span', {
          key: 'sample',
          className: 'tf-sample',
          style: { borderColor: color, background: `color-mix(in srgb, ${color} 14%, transparent)` },
        }),
        h('input', {
          key: 'picker',
          className: 'tf-picker',
          type: 'color',
          value: color,
          'aria-label': label,
          onChange: event => { commit(event.target.value) },
        }),
        h('input', {
          key: 'hex',
          className: 'tf-hex',
          type: 'text',
          spellCheck: false,
          value: draft,
          onBlur: () => { commit(draft) },
          onChange: event => {
            setDraft(event.target.value)
            const value = event.target.value.trim()
            if (HEX_RE.test(value)) onColor(value)
          },
          onKeyDown: event => { if (event.key === 'Enter') commit(draft) },
        }),
      ])
    }

    function CheckRow(props) {
      const { label, checked, onChange } = props
      return h('label', { className: 'tf-check' }, [
        h('input', {
          key: 'box',
          type: 'checkbox',
          checked: checked === true,
          onChange: event => { onChange(event.target.checked === true) },
        }),
        h('span', { key: 'label' }, label),
      ])
    }

    function SettingsPage(props) {
      const t = makeTranslator(props !== null && props !== undefined ? props.t : undefined)
      const current = React.useSyncExternalStore(subscribe, getSnapshot)
      const status = current.save === 'pending'
        ? t('status.saving')
        : current.save === 'failed'
          ? t('status.local')
          : t('status.saved')
      return h('div', { className: 'tf-page' }, [
        h('div', { key: 'head', className: 'tf-head' }, [
          h('div', { key: 'title', className: 'tf-title' }, t('page.title')),
          h('button', {
            key: 'enable',
            type: 'button',
            className: 'tf-switch',
            role: 'switch',
            'aria-checked': current.enabled ? true : false,
            onClick: () => setField('enabled', !current.enabled),
          }, [
            h('span', { key: 'dot', className: current.enabled ? 'tf-dot is-on' : 'tf-dot' }),
            h('span', { key: 'label' }, t('action.enable')),
          ]),
        ]),
        h('p', { key: 'desc', className: 'tf-desc' }, t('page.desc')),
        h('div', { key: 'body', className: current.enabled ? 'tf-body' : 'tf-body is-off' }, [
          h('div', { key: 'colorhead', className: 'tf-grouphead' }, t('color.heading')),
          h(ColorRow, {
            key: 'ink',
            label: t('color.ink'),
            color: current.ink,
            onColor: value => setField('ink', value),
          }),
          h('div', { key: 'strengthhead', className: 'tf-grouphead' }, t('strength.heading')),
          h('div', { key: 'strength', className: 'tf-slider' }, [
            h('input', {
              key: 'range',
              type: 'range',
              min: 0,
              max: 100,
              step: 1,
              value: current.strength,
              'aria-label': t('strength.heading'),
              onChange: event => setField('strength', clampInt(event.target.value, DEFAULTS.strength)),
            }),
            h('span', { key: 'value', className: 'tf-value' }, String(current.strength)),
          ]),
          h('div', { key: 'gaphead', className: 'tf-grouphead' }, t('gap.heading')),
          h('div', { key: 'gap', className: 'tf-slider' }, [
            h('input', {
              key: 'range',
              type: 'range',
              min: 0,
              max: 100,
              step: 1,
              value: current.gap,
              'aria-label': t('gap.heading'),
              onChange: event => setField('gap', clampInt(event.target.value, DEFAULTS.gap, 100)),
            }),
            h('span', { key: 'value', className: 'tf-value' }, `${current.gap}px`),
          ]),
          h('div', { key: 'levelhead', className: 'tf-grouphead' }, t('level.heading')),
          h(CheckRow, {
            key: 'turn',
            label: t('level.turn'),
            checked: current.levels.turn,
            onChange: value => setLevel('turn', value),
          }),
          h(CheckRow, {
            key: 'process',
            label: t('level.process'),
            checked: current.levels.process,
            onChange: value => setLevel('process', value),
          }),
          h(CheckRow, {
            key: 'tool',
            label: t('level.tool'),
            checked: current.levels.tool,
            onChange: value => setLevel('tool', value),
          }),
        ]),
        h('details', { key: 'diagwrap', className: 'tf-diagwrap' }, [
          h('summary', { key: 'summary', className: 'tf-diagsum' }, t('diag.label')),
          h('div', { key: 'diag', className: 'tf-diag' }, (() => {
            const d = current.debug
            const mark = value => value === true ? '✓' : '✗'
            const base = `CSS ${mark(d.css)} ${d.cssLen}B · rule ${mark(d.turnRule)} · DOM ${mark(d.container)} · flows ${d.flows} · boxes ${d.boxes} · rows ${d.rows} · turns ${d.runs}`
            return d.error === null ? base : `${base} · ${d.error}`
          })()),
        ]),
        h('div', { key: 'actions', className: 'tf-actions' }, [
          h('button', {
            key: 'reset',
            type: 'button',
            className: 'tf-btn',
            onClick: resetSettings,
          }, t('action.reset')),
          h('span', { key: 'status', className: current.save === 'failed' ? 'tf-err' : '' }, status),
        ]),
        h('div', { key: 'foot', className: 'tf-foot' }, [
          h('span', { key: 'h1' }, t('hint.scope')),
          h('span', { key: 'h2' }, t('hint.levels')),
          h('span', { key: 'h3' }, t('hint.cache')),
          h('span', { key: 'h4' }, t('note.plain')),
        ]),
      ])
    }

    const CSS = `
.tf-page{display:flex;flex-direction:column;gap:12px;padding:4px 2px 18px;color:var(--dsw-alias-label-primary)}
.tf-head{display:flex;align-items:center;gap:10px}
.tf-title{font-size:14px;font-weight:600}
.tf-switch{margin-left:auto;display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer}
.tf-switch[aria-checked="true"]{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary)}
.tf-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
.tf-dot.is-on{background:var(--dsw-alias-brand-primary)}
.tf-desc{margin:0;max-width:62ch;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.65}
.tf-body{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;overflow:hidden}
.tf-body.is-off{opacity:.5}
.tf-grouphead{padding:8px 10px 6px;font-size:11px;font-weight:600;letter-spacing:.03em;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border-top:1px solid var(--dsw-alias-border-l1)}
.tf-grouphead:first-child{border-top:0}
.tf-row{display:grid;grid-template-columns:120px 46px 30px 86px;align-items:center;gap:10px;padding:7px 10px;background:var(--dsw-alias-bg-layer-1)}
.tf-row+.tf-row{border-top:1px solid var(--dsw-alias-border-l1)}
.tf-name{font-size:12px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tf-sample{height:22px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px}
.tf-picker{width:26px;height:26px;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-2);cursor:pointer}
.tf-hex{height:26px;padding:0 7px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:12px/1 var(--ds-font-family-code);outline:none}
.tf-hex:focus{border-color:var(--dsw-alias-brand-primary)}
.tf-slider{display:flex;align-items:center;gap:10px;padding:7px 10px;background:var(--dsw-alias-bg-layer-1);border-top:1px solid var(--dsw-alias-border-l1)}
.tf-slider input[type="range"]{flex:1;accent-color:var(--dsw-alias-brand-primary)}
.tf-value{min-width:26px;text-align:right;font:12px/1 var(--ds-font-family-code);color:var(--dsw-alias-label-secondary)}
.tf-check{display:flex;align-items:center;gap:8px;padding:7px 10px;background:var(--dsw-alias-bg-layer-1);border-top:1px solid var(--dsw-alias-border-l1);font-size:12px;color:var(--dsw-alias-label-primary);cursor:pointer}
.tf-check:first-of-type{border-top:1px solid var(--dsw-alias-border-l1)}
.tf-check input{accent-color:var(--dsw-alias-brand-primary)}
.tf-actions{display:flex;align-items:center;gap:10px}
.tf-btn{height:26px;padding:0 10px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer}
.tf-btn:hover{background:var(--dsw-alias-bg-layer-1)}
.tf-err{color:var(--dsw-alias-state-error-primary)}
.tf-foot{display:flex;flex-direction:column;gap:4px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.6}
.tf-diagwrap{font-size:11px;color:var(--dsw-alias-label-secondary)}
.tf-diagsum{cursor:pointer;padding:2px 0;color:var(--dsw-alias-label-secondary)}
.tf-diag{font:11px/1.5 var(--ds-font-family-code);color:var(--dsw-alias-label-secondary);padding:6px 8px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);overflow-wrap:anywhere}
@media (max-width:720px){.tf-row{grid-template-columns:88px 34px 26px 78px}}
    `

    // ---------------------------------------------------------------------
    // Plugin body
    // ---------------------------------------------------------------------
    return {
      inject: ['slots'],
      apply(ctx) {
        let locale
        try {
          locale = ctx.get('locale')
        } catch (_noLocaleService) {
          locale = undefined
        }
        if (locale !== undefined && locale !== null && typeof locale.register === 'function') {
          ctx.effect(() => locale.register(NS, 'zh', DICT_ZH), 'turn-frames: zh copy')
          ctx.effect(() => locale.register(NS, 'en', DICT_EN), 'turn-frames: en copy')
        }
        let sectionLabel = () => DICT_ZH['section.label']
        try {
          if (locale !== undefined && locale !== null && typeof locale.bind === 'function') {
            const bound = locale.bind(NS)
            sectionLabel = () => {
              try {
                const value = bound('section.label')
                return typeof value === 'string' && value !== '' ? value : DICT_ZH['section.label']
              } catch (_missingCopy) {
                return DICT_ZH['section.label']
              }
            }
          }
        } catch (_noBind) {
          // Keep the built-in label.
        }

        // Two package-owned stylesheets: frame rules follow the settings, page
        // chrome is static.
        ctx.effect(() => {
          const frames = document.createElement('style')
          frames.setAttribute('data-plugin', 'turn-frames/frames')
          frames.textContent = buildCss(snapshot)
          const page = document.createElement('style')
          page.setAttribute('data-plugin', 'turn-frames/page')
          page.textContent = CSS
          document.head.appendChild(frames)
          document.head.appendChild(page)
          const unsubscribe = subscribe(() => { frames.textContent = buildCss(snapshot) })
          return () => {
            unsubscribe()
            frames.remove()
            page.remove()
          }
        }, 'turn-frames: frame rules')

        ctx.effect(() => watchTurns(), 'turn-frames: turn marking')
        // Settings changes repaint the existing rows without re-marking them.
        ctx.effect(() => {
          const unsubscribe = subscribe(() => { paintColumn() })
          return () => unsubscribe()
        }, 'turn-frames: frame repaint')
        ctx.effect(() => { void ensureSettings() }, 'turn-frames: settings load')

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'turn-frames',
          order: 62,
          label: sectionLabel,
          locale: NS,
        }, SettingsPage))
      },
    }
  },
})
