import { test } from 'node:test'
import assert from 'node:assert/strict'
import plugin from '../dist/persian-tui.js'
import { layout, glyphs } from '../dist/bidi-layout.js'

const show = (s, w = 80) =>
  layout(s, w)
    .visual.map((g) => g.text)
    .join('')
test('Persian glyphs stay editable and LTR runs remain literal', () => {
  assert.equal(show('سلام'), 'ﻡﺎﻠﺳ')
  assert.equal(show('لا'), 'ﺎﻟ')
  assert.equal(show('گچپژ'), 'ﮋﭙﭽﮔ')
  assert.match(show('می‌روم'), /ﯽ\u200c/)
  for (const text of [
    'src/index.ts',
    'npm install -g sample',
    'https://gcat.ir/x?q=1',
    'D:\\work\\test.js',
    '۱۲۳۴',
    '2026-12-31',
    '(OpenCode)',
    '🐈',
    '👩‍💻',
    '🇮🇷',
  ]) {
    const s = 'مدل ' + text + ' را بخوان'
    assert.ok(show(s).includes(text), text + ' ' + show(s))
    const row = layout(s, 80)
    const stops = row.caret.filter((n) => n !== undefined)
    assert.equal(new Set(stops).size, stops.length, text)
    assert.equal(stops.length, glyphs(s).items.length + 1)
    assert.equal(Math.max(...stops), 80)
    assert.equal(Math.min(...stops), 80 - row.width)
    assert.equal(
      row.visual
        .slice()
        .sort((a, b) => a.from - b.from)
        .map((g) => g.text.normalize('NFKC'))
        .join(''),
      s,
    )
  }
})

function fixture(version = '2.7.0') {
  const calls = [],
    commands = [],
    alerts = []
  const editor = {
    id: 'textarea-1',
    visible: true,
    x: 2,
    y: 0,
    width: 48,
    height: 1,
    plainText: 'سلام دنیا',
    getChildren: () => [],
    get lineInfo() {
      return { lineSources: [0], lineWidthCols: [glyphs(this.plainText).width] }
    },
    get visualCursor() {
      return { visualRow: 0, visualCol: this.cursorOffset }
    },
    cursorOffset: 9,
    hasSelection: () => false,
    shouldStartSelection: () => true,
    onSelectionChanged: (s) => calls.push(s),
    moveCursorLeft() {
      this.cursorOffset--
    },
    moveCursorRight() {
      this.cursorOffset++
    },
  }
  let frame,
    route = { type: 'home' },
    mode = 'base',
    msg
  const renderer = {
    root: { visible: true, id: 'root', getChildren: () => [editor] },
    currentFocusedEditor: editor,
    addPostProcessFn: (f) => {
      frame = f
    },
    removePostProcessFn: (f) => {
      assert.equal(f, frame)
      frame = null
    },
    getCursorState: () => ({ visible: true }),
    setCursorPosition: (...args) => calls.push(args),
    requestRender() {},
  }
  const cleanup = plugin.setup({
    app: { version },
    renderer,
    data: { session: { message: { get: () => msg } } },
    ui: { router: { current: () => route }, toast: { show: (o) => alerts.push(o) } },
    keymap: { mode: { current: () => mode }, layer: (fn) => commands.push(...fn().commands) },
  })
  function paint(value = editor.plainText) {
    calls.length = 0
    const width = editor.width + 2
    frame?.({
      getSpanLines: () => [
        { spans: [{ text: '  ' + value.padEnd(editor.width), width, fg: 1, bg: 2, attributes: 3 }] },
      ],
      drawText: (...args) => calls.push(args),
    })
    return calls
      .filter((a) => typeof a[0] === 'string')
      .map((a) => a[0])
      .join('')
  }
  return {
    editor,
    calls,
    cleanup,
    paint,
    commands,
    alerts,
    renderer,
    mode(v) {
      mode = v
    },
    message(value) {
      msg = value
      route = { type: 'session', sessionID: 'local' }
    },
    press(key) {
      return commands.find((c) => c.bind === key).run()
    },
  }
}
test('right alignment, visual editing, mouse translation, keyboard ranges, resize and cleanup', () => {
  const env = fixture()
  const { editor, calls, cleanup, paint, press } = env
  const before = editor.onSelectionChanged
  assert.equal(paint(), ' '.repeat(39) + show(editor.plainText))
  assert.deepEqual(calls.at(-1), [41, 1, true])
  assert.equal(editor.shouldStartSelection(49, 0), true)
  const s = { anchor: { x: 49, y: 0 }, focus: { x: 46, y: 0 }, isActive: true, isStart: true }
  editor.onSelectionChanged(s)
  assert.deepEqual(calls.at(-1).anchor, { x: 2, y: 0 })
  assert.deepEqual(calls.at(-1).focus, { x: 5, y: 0 })
  editor.onSelectionChanged({ ...s })
  assert.equal(calls.at(-1).anchor.x, 49)
  press('right')
  assert.equal(editor.cursorOffset, 8)
  press('shift+left')
  assert.equal(editor.cursorOffset, 9)
  editor.plainText = 'سلام src/main.ts را'
  editor.cursorOffset = 0
  for (const w of [120, 80, 54]) {
    editor.width = w
    const text = paint()
    assert.equal(text.length, w)
    assert.ok(text.includes('src/main.ts'))
    const visited = new Set()
    for (let n = 0; n < editor.plainText.length; n++) {
      visited.add(editor.cursorOffset)
      press('left')
    }
    assert.equal(visited.size, editor.plainText.length)
    assert.equal(editor.cursorOffset, editor.plainText.length)
    for (let n = 0; n < editor.plainText.length; n++) press('right')
    assert.equal(editor.cursorOffset, 0)
  }
  assert.equal(paint('hidden'), '')
  assert.equal(editor.onSelectionChanged, before)
  env.mode('dialog')
  assert.equal(paint(), '')
  env.mode('base')
  const command = env.commands.find((c) => c.slash?.name === 'gcat-rtl')
  command.run('off')
  assert.equal(paint(), '')
  command.run('on')
  assert.ok(paint())
  cleanup()
  assert.equal(editor.onSelectionChanged, before)
  assert.equal(paint(), '')
})
test('streams only matching user and assistant prose, leaving tools, code and English alone', () => {
  const f = fixture()
  const { renderer: r, editor, paint } = f
  r.currentFocusedEditor = null
  const n = { ...editor, id: 'markdown-1-block-0', getTextChildren: () => [] }
  const markdown = { id: 'markdown-1', visible: true, getChildren: () => [n] }
  const msg = { id: 'msg_1', visible: true, y: 0, height: 1, getChildren: () => [markdown] }
  r.root.getChildren = () => [msg]
  for (const text of ['س', 'سل', 'سلا', 'سلام', 'سلام OpenCode']) {
    n.plainText = markdown.content = text
    n.lineInfo = { lineSources: [0], lineWidthCols: [text.length] }
    f.message({ type: 'assistant', content: [{ type: 'text', text }] })
    assert.equal(paint(text).trim(), show(text))
    f.message({ type: 'assistant', content: [{ type: 'tool', text }] })
    assert.equal(paint(text), '')
    f.message({ type: 'user', text })
    assert.equal(paint(text).trim(), show(text))
  }
  f.message({ type: 'assistant', content: [{ type: 'text', text: n.plainText }] })
  n.getTextChildren = undefined
  assert.equal(paint(n.plainText), '')
  for (const text of ['hello', '/models', '/cmd سلام', '! echo سلام']) {
    editor.plainText = text
    r.root.getChildren = () => [editor]
    r.currentFocusedEditor = editor
    assert.equal(paint(), '')
  }
  f.cleanup()
})
test('unknown host versions or invalid renderer data pause safely', () => {
  const unsupported = fixture('2.7.1')
  assert.equal(unsupported.paint(), '')
  assert.match(unsupported.alerts[0].message, /Unsupported/)
  const f = fixture()
  f.renderer.root.getChildren = () => {
    throw Error('private content')
  }
  f.paint()
  assert.match(f.alerts[0].message, /doctor/)
  assert.doesNotMatch(JSON.stringify(f.alerts), /private/)
  f.paint()
  assert.equal(f.alerts.length, 1)
  f.cleanup()
})
