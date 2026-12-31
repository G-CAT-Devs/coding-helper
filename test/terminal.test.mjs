import { test, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  readFileSync,
  writeFileSync,
  unlinkSync,
  existsSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import {
  host,
  diagnosis,
  target,
  report,
  remember,
  calibrated,
  patch,
  fontHash,
  repair,
  undo,
  windows,
} from '../dist/terminal.js'
import { json, read } from '../dist/storage.js'
import { load } from '../dist/config.js'
import { persianStatus } from '../dist/preferences.js'
const root = mkdtempSync(join(tmpdir(), 'gcat doctor '))
after(() => rmSync(root, { recursive: true, force: true }))
let home
beforeEach(() => {
  home = mkdtempSync(join(root, 'پژوهش '))
  for (const name of [
    'OPENCODE_CONFIG',
    'OPENCODE_CONFIG_DIR',
    'WT_PROFILE_ID',
    'TERM_PROGRAM',
    'WT_SESSION',
    'WSL_INTEROP',
    'WSL_DISTRO_NAME',
    'SSH_CONNECTION',
    'SSH_TTY',
    'SSH_CLIENT',
    'TMUX',
    'VSCODE_AGENT_FOLDER',
    'CODESPACES',
    'VSCODE_PORTABLE',
    'REMOTE_CONTAINERS',
  ])
    delete process.env[name]
  Object.assign(process.env, {
    HOME: home,
    USERPROFILE: home,
    PATH: home,
    APPDATA: home,
    LOCALAPPDATA: home,
    XDG_CONFIG_HOME: join(home, 'config'),
    GCAT_HELPER_HOME: join(home, 'helper'),
    GCAT_API_KEY: 'fixture-secret',
  })
})
const profile = () =>
  target(join(home, 'settings.json'), '{"terminal.integrated.fontFamily":"Fira Code, monospace"}')
test('font matches upstream checksum', () => {
  assert.equal(
    createHash('sha256')
      .update(readFileSync(new URL('../assets/DejaVuSansMono.ttf', import.meta.url)))
      .digest('hex'),
    fontHash,
  )
})
test('remote and nested terminals prefer the local renderer owner', () => {
  assert.equal(host({ WT_SESSION: 'y', TERM_PROGRAM: 'vscode' }, true), 'vscode')
  for (const key of ['SSH_CONNECTION', 'SSH_TTY', 'WSL_DISTRO_NAME', 'TMUX', 'VSCODE_AGENT_FOLDER']) {
    assert.equal(host({ WT_SESSION: 'y', [key]: 'x' }, true), 'remote')
  }
  assert.equal(host({}, false), 'unix')
  for (const kind of ['unix', 'remote', 'legacy'])
    assert.deepEqual(
      diagnosis(
        { issue: 'loss', keyboard: true },
        profile(),
        { font: false, cp: '437,437', keyboard: { present: false } },
        kind,
      ).actions,
      [],
    )
})
test('code pages and glyph support are hints until a symptom is reported', () => {
  const p = { wtFallback: true, font: false, cp: '437,437', keyboard: { present: false } }
  const check = (issue, extra = {}) => diagnosis({ issue }, profile(), { ...p, ...extra }, 'wt').actions
  assert.deepEqual(check(), [])
  assert.deepEqual(check('order'), [])
  assert.deepEqual(check('garbled'), ['utf8'])
  assert.deepEqual(check('loss'), ['utf8', 'font', 'profile'])
  assert.deepEqual(check('boxes', { font: true }), ['profile'])
  assert.deepEqual(check('boxes', { support: 'Tahoma' }), [])
  assert.deepEqual(check('loss', { cp: '65001,65001', support: 'Tahoma' }), [])
  assert.deepEqual(diagnosis({ keyboard: true }, profile(), p, 'wt').actions, ['keyboard'])
})
test('Windows Terminal changes one known profile and rejects ambiguity', () => {
  const guid = '{12345678-1234-1234-1234-123456789abc}',
    file = join(home, 'settings.json')
  const raw = JSON.stringify({
    profiles: { defaults: { font: { face: 'Custom' } }, list: [{}, { guid, font: { size: 12 } }] },
  })
  writeFileSync(file, raw)
  const t = target(file, raw, guid)
  assert.equal(t.after, 'Custom, DejaVu Sans Mono')
  assert.equal(
    target(file, JSON.stringify({ profiles: { list: [{ guid }, { guid }] } }), guid),
    undefined,
  )
  assert.equal(target(file, raw, 'invalid'), undefined)
  assert.throws(() => target(file, '{', guid))
  patch(t, undefined, t.after)
  const doc = json(read(file), file)
  assert.equal(doc.profiles.list[1].font.size, 12)
  assert.deepEqual(doc.profiles.list[0], {})
  assert.equal(doc.profiles.defaults.font.face, 'Custom')
})
test('VS Code preserves JSONC comments and rejects external changes', () => {
  const t = profile()
  writeFileSync(
    t.file,
    '{ // keep\n"terminal.integrated.fontFamily":"Fira Code, monospace","editor.fontSize":14,}',
  )
  patch(t, t.before, t.after)
  assert.match(read(t.file), /\/\/ keep/)
  assert.equal(t.after, 'Fira Code, DejaVu Sans Mono, monospace')
  patch(t, t.after, t.before)
  assert.throws(() => patch(t, t.after, t.before), /changed/)
})
test('calibration is separate from account and scoped to terminal', () => {
  remember('native')
  assert.equal(calibrated(), 'native')
  process.env.TERM_PROGRAM_VERSION = 'changed'
  assert.equal(calibrated(), undefined)
  assert.equal(load().raw, null)
})
test('doctor CLI output is local, dry, and redacted even with a gateway key', () => {
  const cli = (...args) =>
    spawnSync(process.execPath, ['bin/gcat-helper.mjs', 'doctor', 'persian', '--json', ...args], {
      encoding: 'utf8',
    })
  const r = cli('--dry-run', '--symptom', 'loss')
  assert.equal(r.status, 0, r.stderr)
  assert.ok(JSON.parse(r.stdout).checks.length)
  assert.doesNotMatch(r.stdout, /fixture-secret/)
  assert.notEqual(cli('--probe', '--allow-billable').status, 0)
  assert.notEqual(cli('--fix').status, 0)
  assert.equal(existsSync(join(home, 'helper')), false)
})
test('repair missing owned assets only and refuse to restore over external edits', () => {
  const meta = join(home, 'node_modules/@opencode/cli')
  mkdirSync(meta, { recursive: true })
  writeFileSync(join(meta, 'package.json'), '{"version":"2.7.0"}')
  writeFileSync(join(home, process.platform === 'win32' ? 'opencode.cmd' : 'opencode'), '', {
    mode: 0o700,
  })
  const check = () => diagnosis({ opencode: true })
  const first = repair(check())
  assert.ok(first.restartRequired)
  assert.equal(repair(check()).id, '')
  const f = join(persianStatus(load().cfg, true).plugin, 'tui.js')
  unlinkSync(f)
  assert.deepEqual(check().actions, ['plugin'])
  const second = repair(check())
  assert.ok(existsSync(f))
  assert.ok(undo(second.id, true).actions.includes('plugin'))
  writeFileSync(f, 'external')
  assert.equal(report(check()).checks.at(-1).status, 'failed')
  assert.deepEqual(check().actions, [])
  assert.throws(() => undo(second.id), /stopped/)
  assert.throws(() => undo('../bad'), /Invalid/)
  assert.equal(read(f), 'external')
})
test(
  'simulated Windows installation and exact undo preserve unrelated VS Code edits',
  { skip: process.platform !== 'win32' },
  (t) => {
    process.env.TERM_PROGRAM = 'vscode'
    const dir = join(home, 'Code/User'),
      file = join(dir, 'settings.json')
    mkdirSync(dir, { recursive: true })
    writeFileSync(file, '{"editor.fontSize":13}')
    let font = false
    t.mock.method(windows, 'run', (op, arg) => {
      if (op === 'probe') return { font, cp: '65001,65001' }
      assert.equal(op, 'font')
      font = !arg.undo
    })
    const result = repair(diagnosis({ issue: 'boxes' }), true)
    assert.ok(font)
    writeFileSync(file, read(file).replace('13', '15'))
    undo(result.id, false, true)
    assert.equal(font, false)
    assert.deepEqual(json(read(file), file), { 'editor.fontSize': 15 })
    const d = diagnosis({ issue: 'boxes' })
    writeFileSync(file, '{"editor.fontFamily":"other"}')
    assert.throws(() => repair(d, true), /stopped/)
    assert.equal(font, false)
  },
)

test('interrupted repair blocks new changes until completed steps are reviewed', () => {
  const folder = join(home, 'helper', 'repairs')
  mkdirSync(folder, { recursive: true })
  const id = '00000000-1111-2222-3333-444444444444'
  writeFileSync(join(folder, 'pending'), id)
  writeFileSync(join(folder, id + '.json'), '[]')
  const d = diagnosis({ issue: 'boxes' }, profile(), { font: false }, 'vscode')
  assert.deepEqual(d.actions, [])
  assert.equal(d.checks.at(-1).id, 'interrupted')
  undo(id, true)
  assert.ok(existsSync(join(folder, 'pending')))
  undo(id)
  assert.ok(!existsSync(join(folder, 'pending')))
})

test(
  'missing OpenCode uses the pinned user prefix and undoes owned installation',
  { skip: process.platform !== 'win32' },
  async (t) => {
    const spawn = (await import('cross-spawn')).default
    const prefix = join(home, 'npm')
    mkdirSync(prefix)
    process.env.PATH = prefix
    process.env.TERM_PROGRAM = 'vscode'
    const meta = join(prefix, 'node_modules/@opencode/cli')
    const shim = join(prefix, 'opencode.cmd')
    t.mock.method(windows, 'run', (op) => {
      assert.equal(op, 'probe')
      return { cp: '65001,65001' }
    })
    const calls = []
    t.mock.method(spawn, 'sync', (name, args, options) => {
      assert.equal(name, 'npm')
      assert.equal(options.env.GCAT_API_KEY, undefined)
      if (args[0] === 'prefix') return { status: 0, stdout: prefix }
      assert.equal(args[args.indexOf('--prefix') + 1], prefix)
      calls.push(args[0])
      if (args[0] === 'install') {
        assert.equal(args.at(-1), '@opencode/cli@2.7.0')
        mkdirSync(join(meta, 'bin'), { recursive: true })
        writeFileSync(join(meta, 'package.json'), '{"version":"2.7.0"}')
        writeFileSync(join(meta, 'bin/opencode.exe'), 'fixture')
        writeFileSync(shim, '@echo off')
      } else {
        assert.equal(args[0], 'uninstall')
        unlinkSync(shim)
        rmSync(meta, { recursive: true })
      }
      return { status: 0 }
    })
    const d = diagnosis({ opencode: true })
    assert.deepEqual(d.actions, ['install', 'plugin'])
    const result = repair(d, true)
    assert.equal(persianStatus(load().cfg).state, 'configured')
    assert.deepEqual(diagnosis({ opencode: true }).actions, [])
    undo(result.id, false, true)
    assert.deepEqual(calls, ['install', 'uninstall'])
    assert.equal(existsSync(shim), false)
  },
)
