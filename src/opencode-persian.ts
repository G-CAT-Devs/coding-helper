import { glyphs, hasPersian, layout, type Layout } from './bidi-layout.js'

export const supportedOpenCode = '2.7.0'
const id = 'gcat.persian.cli'

// Structural subset of OpenCode 2.7's plugin context. The host supplies OpenTUI.
// A second copy of its native runtime must never be loaded into the process.
type Span = { text: string; width: number; fg: unknown; bg: unknown; attributes: number }
type BufferView = {
  getSpanLines(): { spans: Span[] }[]
  drawText(text: string, x: number, y: number, fg: unknown, bg: unknown, attributes: number): void
}
type Point = { x: number; y: number }
type Selection = {
  anchor: Point
  focus: Point
  isActive: boolean
  isStart: boolean
  isDragging: boolean
  behavior: string
}
type NodeView = Point & {
  id: string
  visible: boolean
  width: number
  height: number
  scrollY?: number
  getChildren(): NodeView[]
  plainText?: string
  content?: unknown
  getTextChildren?: () => unknown
  lineInfo: { lineWidthCols: number[]; lineSources: number[]; lineStartCols: number[] }
  shouldStartSelection(x: number, y: number): boolean
  onSelectionChanged(selection: Selection | null): boolean
}
type Editor = NodeView & {
  visualCursor: { visualRow: number; visualCol: number }
  cursorOffset: number
  hasSelection(): boolean
  moveCursorLeft(opts: { select: boolean }): boolean
  moveCursorRight(opts: { select: boolean }): boolean
}
type Frame = (buf: BufferView) => void
type Message = { type: string; text?: string; content?: { type: string; text?: string }[] }
type Context = {
  app: { version: string }
  renderer: {
    root: NodeView
    currentFocusedEditor: Editor | null
    addPostProcessFn(fn: Frame): void
    removePostProcessFn(fn: Frame): void
    getCursorState(): Point & { visible: boolean }
    setCursorPosition(x: number, y: number, visible: boolean): void
    requestRender(): void
  }
  data: { session: { message: { get(session: string, id: string): Message | undefined } } }
  keymap: { mode: { current(): string }; layer(fn: () => unknown): void }
  ui: {
    router: { current(): { type: string; sessionID?: string } }
    toast: { show(opts: { title: string; message: string; variant: string; duration: number }): void }
  }
}

function readRow(spans: Span[], x: number, w: number) {
  const styles: Span[] = []
  let col = 0,
    text = ''
  for (const span of spans) {
    const start = col
    col += span.width
    if (start >= x + w) break
    if (col <= x) continue
    const a = Math.max(0, x - start),
      b = Math.min(span.width, x + w - start)
    if (a === 0 && b === span.width) text += span.text
    else if (/^[ -~]*$/.test(span.text)) text += span.text.slice(a, b)
    else
      text += glyphs(span.text)
        .items.filter((g) => g.from >= a && g.from < b)
        .map((g) => g.text)
        .join('')
    for (let j = a; j < b; j++) styles.push(span)
  }
  return { styles, text }
}
function paint(buf: BufferView, row: Layout, x: number, y: number, styles: Span[]) {
  const blank = styles[styles.length - 1]
  const pad = styles.length - row.width
  if (pad > 0) buf.drawText(' '.repeat(pad), x, y, blank.fg, blank.bg, 0)
  let i = 0
  while (i < row.visual.length) {
    const first = row.visual[i],
      style = styles[first.from]
    let text = ''
    do {
      text += row.visual[i++].text
    } while (i < row.visual.length && styles[row.visual[i].from] === style)
    // Joining has already been resolved. Do not emit zero-width joining controls as cells.
    buf.drawText(
      text.replace(/[\u200c\u200d]/g, ''),
      x + first.x,
      y,
      style.fg,
      style.bg,
      style.attributes,
    )
  }
}
type Rows = Map<number, Layout>

// Translate mouse gestures before OpenTUI calculates selections. Keyboard selection
// already uses document offsets. Never write visual order into its editor or clipboard.
function bind(node: NodeView, editor: Editor | null) {
  const start = node.shouldStartSelection,
    change = node.onSelectionChanged
  let rows: Rows = new Map()
  let mouse = false
  const hits = new WeakSet<Selection>()
  const point = (p: Point) => {
    const row = rows.get(p.y)
    if (!row || p.x < node.x || p.x >= node.x + node.width) return p
    return { x: node.x + (row.toLogical[p.x - node.x] ?? row.width), y: p.y }
  }
  const begin: typeof start = function (x, y) {
    mouse = start.call(node, x, y)
    return mouse
  }
  const select: typeof change = function (s) {
    if (s && mouse && s.isStart) hits.add(s)
    if (s) mouse = false
    if (!s || !hits.has(s)) return change.call(node, s)
    return change.call(node, {
      anchor: point(s.anchor),
      focus: point(s.focus),
      isStart: s.isStart,
      isActive: s.isActive,
      isDragging: s.isDragging,
      behavior: s.behavior,
    })
  }
  node.shouldStartSelection = begin
  node.onSelectionChanged = select
  const press = (key: string) => {
    if (!editor) return false
    const { visualRow, visualCol } = editor.visualCursor
    const line = rows.get(editor.y + visualRow)
    if (!line || line.caret[visualCol] === undefined) return false
    const right = key.endsWith('right')
    const select = key.startsWith('shift')
    const step = right ? 1 : -1
    const x = line.caret[visualCol]
    let target = -1
    for (let pos = x + step; pos >= node.width - line.width && pos <= node.width; pos += step) {
      target = line.caret.indexOf(pos)
      if (target >= 0) break
    }
    if (target >= 0 && !select && !editor.hasSelection()) {
      editor.cursorOffset += target - visualCol
      return true
    }
    // Let OpenTUI manage extmarks, the selection anchor and line crossings.
    const forward = target < 0 ? !right : target > visualCol
    const goal = editor.cursorOffset + target - visualCol
    for (let n = 0; n <= line.width; n++) {
      const before = editor.cursorOffset
      if (forward) editor.moveCursorRight({ select })
      else editor.moveCursorLeft({ select })
      if (
        target < 0 ||
        !select ||
        before === editor.cursorOffset ||
        (forward ? editor.cursorOffset >= goal : editor.cursorOffset <= goal)
      )
        break
    }
    return true
  }
  return {
    press,
    set(value: Rows) {
      rows = value
    },
    dispose() {
      if (node.shouldStartSelection === begin) node.shouldStartSelection = start
      if (node.onSelectionChanged === select) node.onSelectionChanged = change
    },
  }
}
function codeLines(lines: string[]) {
  const skip = new Set<number>()
  let fence = ''
  for (const [i, line] of lines.entries()) {
    const delimiter = line.match(/^\s*(`{3,}|~{3,})/)?.[1]
    if (fence || delimiter) skip.add(i)
    if (delimiter) {
      if (!fence) fence = delimiter
      else if (delimiter.startsWith(fence)) fence = ''
    }
  }
  return skip
}

function setup(ctx: Context) {
  const r = ctx.renderer
  const bindings = new Map<NodeView, ReturnType<typeof bind>>()
  const toast = (title: string, message: string, variant = 'warning') =>
    ctx.ui.toast.show({ title, message, variant, duration: 7000 })
  let active = true
  let failed = false
  function clear() {
    for (const b of bindings.values()) b.dispose()
    bindings.clear()
  }
  function render(buf: BufferView) {
    if (!active) return
    const route = ctx.ui.router.current()
    const focus = r.currentFocusedEditor
    const seen = new Set<NodeView>()
    let screen: ReturnType<BufferView['getSpanLines']> | undefined
    function draw(node: NodeView, editor: Editor | null, list = false) {
      const text = node.plainText
      if (!text || !hasPersian(text) || node.width < 2 || node.x < 0 || node.y + node.height <= 0) return
      if (editor && /^\s*[!/]/.test(text)) return
      const lines = text.split('\n')
      const ignore = codeLines(lines)
      const info = node.lineInfo
      const rows: Rows = new Map()
      screen ??= buf.getSpanLines()
      const top = node.scrollY ?? 0
      for (
        let offset = Math.max(0, -node.y);
        offset < node.height && offset + node.y < screen.length;
        offset++
      ) {
        const y = node.y + offset,
          idx = top + offset,
          source = info.lineSources[idx]
        const width = info.lineWidthCols[idx]
        if (!width || width > node.width || ignore.has(source)) continue
        const logical = lines[source]
        if (!logical || !hasPersian(logical)) continue
        const { text: rendered, styles } = readRow(screen[y].spans, node.x, node.width)
        if (styles.length !== node.width) continue
        // Overlays, hidden content and mismatched cell measurements stay untouched.
        const value = rendered.trimEnd()
        if (!value || !logical.includes(value) || /[\u202a-\u202e\u2066-\u2069]/.test(value)) continue
        const spaces = width - glyphs(value).width
        if (spaces < 0) continue
        // OpenTUI paints a Markdown list marker in a separate sibling.
        // Move only the recognized marker and leave its parent's borders alone.
        const prefix = list && idx === 0 ? readRow(screen[y].spans, 0, node.x) : undefined
        const marker = prefix?.text.match(/(?:^|\s)([-*+•]|\d+[.)]) $/)?.[1]
        const indent = marker && node.width - width > marker.length ? marker.length + 1 : 0
        const row = layout(value + ' '.repeat(spaces), node.width - indent)
        if (row.width !== width) continue
        if (indent && prefix && marker) {
          const style = prefix.styles[node.x - indent]
          buf.drawText(' '.repeat(indent), node.x - indent, y, style.fg, style.bg, 0)
          buf.drawText(
            ' ' + marker,
            node.x + node.width - indent,
            y,
            style.fg,
            style.bg,
            style.attributes,
          )
        }
        paint(buf, row, node.x, y, indent ? styles.slice(0, -indent) : styles)
        rows.set(y, row)
        if (editor) {
          const cur = r.getCursorState()
          const pos = editor.visualCursor
          const col = row.caret[pos.visualCol]
          if (cur.visible && pos.visualRow === offset && col !== undefined)
            r.setCursorPosition(node.x + Math.max(1, col), y + 1, true)
        }
      }
      if (
        rows.size &&
        typeof node.onSelectionChanged === 'function' &&
        typeof node.shouldStartSelection === 'function'
      ) {
        seen.add(node)
        if (!bindings.has(node)) bindings.set(node, bind(node, editor))
        bindings.get(node)!.set(rows)
      }
    }
    function visit(node: NodeView, msg?: Message, prose = false, list = false) {
      if (!node.visible) return
      if (/^title_shimmer-\d+$/.test(node.id) && node.lineInfo) draw(node, null)
      if (node === focus && /^textarea-\d+$/.test(node.id)) draw(node, focus)
      if (route.sessionID && node.id?.startsWith('msg_')) {
        if (node.y + node.height <= 0) return
        msg = ctx.data.session.message.get(route.sessionID, node.id)
        if (msg?.type !== 'user' && msg?.type !== 'assistant') return
      }
      if (msg && /^markdown-\d+$/.test(node.id)) {
        prose = !!msg.content?.some((part) => part.type === 'text' && part.text?.trim() === node.content)
      }
      if (
        msg &&
        node.getTextChildren &&
        (prose || (msg.type === 'user' && msg.text?.includes(node.plainText ?? '')))
      )
        draw(node, null, list)
      for (const child of node.getChildren?.() ?? [])
        visit(child, msg, prose, prose && /-block-\d+-content$/.test(node.id))
    }
    if ((route.type === 'home' || route.type === 'session') && ctx.keymap.mode.current() === 'base')
      visit(r.root)
    for (const [node, binding] of bindings)
      if (!seen.has(node)) {
        binding.dispose()
        bindings.delete(node)
      }
  }
  const after: Frame = (buf) => {
    try {
      render(buf)
    } catch {
      failed = true
      active = false
      clear()
      toast('G-CAT Persian paused', 'Incompatible display. Run gcat-helper persian doctor opencode.')
    }
  }
  if (
    ctx.app.version !== supportedOpenCode ||
    typeof r?.addPostProcessFn !== 'function' ||
    typeof r.removePostProcessFn !== 'function'
  ) {
    toast(
      'G-CAT Persian paused',
      'Unsupported OpenCode version. Run gcat-helper persian doctor opencode.',
    )
    return
  }
  ctx.keymap.layer(() => ({
    mode: 'global',
    commands: [
      {
        id: 'gcat.persian',
        title: 'G-CAT Persian display status and recovery',
        palette: true,
        slash: { name: 'gcat-rtl', arguments: true },
        run(input = '') {
          if (!failed && ['off', 'on'].includes(input.trim())) {
            active = input.trim() === 'on'
            if (!active) clear()
            r.requestRender()
          }
          const sample = layout('سلام OpenCode', 22)
            .visual.map((g) => g.text)
            .join('')
          toast(
            'G-CAT Persian · ' + (active ? 'on' : 'off'),
            sample + ' · /gcat-rtl on | off',
            active ? 'success' : 'warning',
          )
        },
      },
    ],
  }))
  ctx.keymap.layer(() => ({
    priority: 100,
    commands: ['left', 'right', 'shift+left', 'shift+right'].map((key) => ({
      id: 'gcat.persian.' + key.replace('+', '.'),
      bind: key,
      run() {
        const editor = r.currentFocusedEditor
        if (!editor || !bindings.get(editor)?.press(key)) return false
      },
    })),
  }))
  r.addPostProcessFn(after)
  return () => {
    active = false
    r.removePostProcessFn(after)
    clear()
  }
}
export default { id, setup }
