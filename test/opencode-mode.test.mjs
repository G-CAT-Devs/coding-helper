import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { load } from '../dist/config.js'
import { read, documentValue, listBackups } from '../dist/storage.js'
import { paths, detect } from '../dist/tools.js'
import { start } from '../dist/ui.js'
import { backup } from '../dist/service.js'
import { persianMode, persianStatus, replies, rtl } from '../dist/preferences.js'

const root = mkdtempSync(join(tmpdir(), 'gcat persian '))
after(() => rmSync(root, { recursive: true, force: true }))
const put = (path, data) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data, { mode: 0o700 })
}
let file, info, dir, home
const doc = () => documentValue(file, read(file))
function toggle(on = true, dry = false) {
  const { cfg, raw } = load()
  return persianMode(cfg, raw, on).commit(dry)
}
beforeEach(() => {
  home = mkdtempSync(join(root, 'فارسی '))
  for (const k of [
    'GCAT_API_KEY',
    'GCAT_KEY',
    'OPENCODE_CONFIG',
    'OPENCODE_CONFIG_DIR',
    'XDG_CONFIG_HOME',
  ])
    delete process.env[k]
  Object.assign(process.env, {
    HOME: home,
    USERPROFILE: home,
    PATH: home,
    GCAT_HELPER_HOME: join(home, 'helper'),
  })
  put(join(home, process.platform === 'win32' ? 'opencode.cmd' : 'opencode'), '')
  info = join(home, 'node_modules/@opencode/cli/package.json')
  put(info, '{"version":"2.7.0"}')
  detect('opencode', true)
  file = paths('opencode')
  dir = join(home, 'helper', 'gcat-persian')
})
test('one action works before login, survives npx eviction and is reversible', async () => {
  assert.equal(toggle(true, true).files.length, 6)
  assert.equal(load().raw, null)
  assert.equal(read(file), null)
  const views = []
  await start('welcome', {}, async (v) => {
    views.push(v)
    return ['persian-enable', 'go', 'ok', 'exit'][views.length - 1] ?? null
  })
  assert.equal(views.length, 4)
  assert.ok(views[1].options.some((x) => x[0] === 'go'))
  assert.ok(views[0].options.some((x) => x[0] === 'persian-enable'))
  assert.ok(views[3].options.some((x) => x[0] === 'persian-disable'))
  assert.equal(load().cfg.apiKey, '')
  assert.equal(doc().plugins[0].package, dir)
  assert.match(read(doc().instructions[0]), /Iranian Persian/)
  assert.equal((await import(pathToFileURL(join(dir, 'tui.js')))).default.id, 'gcat.persian.cli')
  assert.equal(persianStatus(load().cfg).state, 'configured')
  assert.deepEqual(toggle().files, [])
  assert.equal(listBackups().length, 1)
  const undo = toggle(false)
  assert.equal(read(join(dir, 'tui.js')), null)
  assert.equal(doc().plugins.length, 0)
  assert.equal(doc().instructions.length, 0)
  assert.deepEqual(toggle(false).files, [])
  backup(undo.backup).commit()
  assert.equal(persianStatus(load().cfg).state, 'configured')
  backup(listBackups().at(-1)).commit()
  assert.equal(read(file), null)
  assert.equal(load().raw, null)
})
test('migrate pinned and built helper plugins without touching settings, preserve independent replies', () => {
  for (const local of [undefined, join(home, 'local')]) {
    if (local) {
      put(join(local, 'package.json'), '{"name":"opencode-rtl-fa"}')
      for (const f of ['index.js', 'tui.js', 'dist/index.js', 'dist/server.js', 'dist/tui.js'])
        put(join(local, f), '// fixture')
    }
    process.env.OPENCODE_CONFIG = join(home, 'my config', 'opencode.jsonc')
    file = paths('opencode')
    if (!read(file))
      put(
        file,
        '{ // preserve\\n "plugins":["mine"], "instructions":["own.md"], "providers":{"custom":{}} }'.replace(
          '\\n',
          '\n',
        ),
      )
    let s = load()
    replies(s.cfg, s.raw, 'opencode', true).commit()
    s = load()
    rtl(s.cfg, s.raw, true, local).commit()
    const old = read(file)
    const first = toggle()
    assert.match(read(file), /\/\/ preserve/)
    assert.deepEqual(doc().plugins, ['mine', { package: dir }])
    assert.equal(doc().instructions.length, 2)
    assert.deepEqual(doc().providers, { custom: {} })
    backup(first.backup).commit()
    assert.equal(read(file), old)
    toggle()
    assert.throws(() => rtl(load().cfg, load().raw, true), /Disable/)
    toggle(false)
    assert.deepEqual(doc().plugins, ['mine'])
    assert.equal(doc().instructions.length, 2)
  }
})
test('unsupported and externally changed installations fail without overwrites', () => {
  for (const v of ['1.19.0', '2.6.6', '2.7.1', '3.0.0']) {
    put(info, JSON.stringify({ version: v }))
    assert.throws(() => toggle(), /requires OpenCode/)
    assert.equal(load().raw, null)
  }
  put(info, '{"version":"2.7.0"}')
  put(file, '{"plugins":["opencode-rtl@1.0.0"]}')
  assert.throws(() => toggle(), /Existing RTL/)
  put(file, '{"plugins":[]}')
  toggle()
  const original = read(file)
  put(file, JSON.stringify({ ...doc(), plugins: [...doc().plugins, ...doc().plugins] }))
  assert.throws(() => toggle(), /externally/)
  put(file, original)
  put(join(dir, 'tui.js'), 'external')
  assert.equal(persianStatus(load().cfg).state, 'needs attention')
  assert.throws(() => toggle(), /changed file/)
  assert.throws(() => toggle(false), /changed file/)
  assert.equal(read(file), original)
  assert.equal(listBackups().length, 1)
})
test('changing reply guidance independently after enabling relinquishes ownership', () => {
  toggle()
  for (const on of [false, true]) {
    const { cfg, raw } = load()
    replies(cfg, raw, 'opencode', on).commit()
  }
  toggle(false)
  assert.ok(read(doc().instructions[0]))
})
