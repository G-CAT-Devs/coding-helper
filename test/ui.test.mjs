import React from 'react'
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { render, cleanup } from 'ink-testing-library'
import { setTimeout as delay } from 'node:timers/promises'
import { Screen, persian, splitCells } from '../dist/screen.js'
import { bundled, changePlugin } from '../dist/plugins.js'
import width from 'string-width'
afterEach(cleanup)
async function waitForUpdate(ready) {
  const deadline = Date.now() + 5000
  while (!ready()) {
    assert.ok(Date.now() < deadline, 'Timed out waiting for the terminal to update')
    await delay(10)
  }
  // Let React commit the input handler for the new frame before the next key.
  await new Promise((resolve) => setImmediate(resolve))
}
async function screen(view) {
  const answers = []
  const s = render(React.createElement(Screen, { view, done: (x) => answers.push(x) }))
  await waitForUpdate(() => s.stdin.listenerCount('readable') > 0)
  const send = async (input) => {
    const frames = s.frames.length
    const submitted = answers.length
    s.stdin.write(input)
    await waitForUpdate(() => s.frames.length > frames || answers.length > submitted)
  }
  return { ...s, answers, send }
}
test('secret paste and editing never reveal input', async () => {
  const s = await screen({ title: 'Key', input: 'secret' })
  await s.send('sk-secret_value')
  await s.send('\x7f')
  await s.send('\r')
  assert.deepEqual(s.answers, ['sk-secret_valu'])
  assert.ok(!s.frames.join('').includes('secret'))
  assert.match(s.lastFrame(), /●/)
})
test('keyboard filtering, selecting and returning', async () => {
  const s = await screen({
    title: 'Models',
    options: [
      ['a', 'alpha'],
      ['b', 'beta'],
    ],
    search: true,
  })
  for (const ch of ['/', 'bet', '\r', '\r']) await s.send(ch)
  assert.deepEqual(s.answers, ['b'])
  assert.ok(!s.lastFrame().includes('alpha'))
})
test('multi-select uses space and Enter', async () => {
  const s = await screen({
    title: 'Tools',
    options: [
      ['a', 'alpha'],
      ['b', 'beta'],
    ],
    multi: ['a'],
  })
  for (const ch of ['\x1b[B', ' ', '\r']) await s.send(ch)
  assert.deepEqual(s.answers, ['a,b'])
})
test('narrow terminal clips dynamic rows without splitting wide glyphs', async () => {
  const s = await screen({
    title: 'Models',
    body: ['x'.repeat(300)],
    options: Array.from({ length: 50 }, (_, i) => [String(i), '文'.repeat(70)]),
  })
  Object.defineProperties(s.stdout, { columns: { value: 54 }, rows: { value: 20 } })
  const frames = s.frames.length
  s.stdout.emit('resize')
  await waitForUpdate(() => s.frames.length > frames)
  const lines = s.lastFrame().split('\n')
  assert.ok(lines.length <= 20)
  assert.ok(lines.every((l) => width(l) <= 54))
  assert.deepEqual(splitCells('سلام دنیا', 7, true), ['سلام', 'دنیا'])
  assert.ok(splitCells('文a文', 3).every((l) => width(l) <= 3))
})
test('Persian shaping changes script order and retains Latin digits', () => {
  const s = persian('مدل 123')
  assert.match(s, /123/)
  assert.match(s, /[\uFB50-\uFEFF]/)
})
test('plugin catalogue contains four local skills, dry run skips CLI invocation', () => {
  assert.equal(bundled.length, 4)
  assert.match(changePlugin('register', 'gcat', true), /gcat-coding-plugins/)
  assert.throws(() => changePlugin('install', 'bad & whoami', true))
})

test('one press of P from either keyboard layout enables Persian without intercepting typed input', async () => {
  for (const key of ['p', 'P', 'ح']) {
    const s = await screen({
      title: 'OpenCode',
      options: [
        ['models', 'Models'],
        ['persian-enable', 'Persian'],
      ],
    })
    await s.send(key)
    assert.deepEqual(s.answers, ['persian-enable'])
    s.unmount()
  }
  const input = await screen({ title: 'Enter', input: 'text' })
  await input.send('p')
  await input.send('\r')
  assert.deepEqual(input.answers, ['p'])
})

test('startup hotkeys on both keyboard layouts stay literal in credentials', async () => {
  const view = {
    fa: true,
    compat: true,
    title: 'اتصال',
    shortcuts: true,
    options: [['api', 'api.gcat.ir']],
  }
  for (const [keys, result] of [
    ['eث', 'session-en'],
    ['fب', 'fix'],
    ['tف', 'test'],
    ['pح', 'persian-enable'],
  ]) {
    for (const key of keys) {
      const s = await screen(view)
      await s.send(key)
      assert.deepEqual(s.answers, [result])
      s.unmount()
    }
  }
  const s = await screen({ ...view, input: 'secret' })
  await s.send('eftpثبفح')
  await s.send('\r')
  assert.deepEqual(s.answers, ['eftpثبفح'])
  assert.ok(!s.frames.join('').includes('eftp'))
})
