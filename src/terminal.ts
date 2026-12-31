import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import {
  existsSync,
  unlinkSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  accessSync,
  constants,
  realpathSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, dirname, isAbsolute, delimiter, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import spawn from 'cross-spawn'
import { at, edit, hash, home, json, read, type Key } from './storage.js'
import { safeEnv, detect } from './tools.js'
import { persianMode, persianStatus } from './preferences.js'
import { supportedOpenCode as version } from './opencode-persian.js'
import { load } from './config.js'
import { backup } from './service.js'

export const fontHash = 'b4a6c3e4faab8773f4ff761d56451646409f29abedd68f05d38c2df667d3c582'
const family = 'DejaVu Sans Mono'
const font = fileURLToPath(new URL('../assets/DejaVuSansMono.ttf', import.meta.url))
const digest = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex')
const local = () => process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
const privateBin = () => join(local(), 'G-CAT', 'OpenCode')
const win = process.platform === 'win32'
export function host(env: NodeJS.ProcessEnv = process.env, windows = win) {
  if (
    env.WSL_DISTRO_NAME ||
    env.WSL_INTEROP ||
    env.SSH_CONNECTION ||
    env.SSH_TTY ||
    env.SSH_CLIENT ||
    env.VSCODE_AGENT_FOLDER ||
    env.REMOTE_CONTAINERS ||
    env.CODESPACES ||
    env.TMUX
  )
    return 'remote'
  if (!windows) return 'unix'
  if (env.TERM_PROGRAM === 'vscode') return 'vscode'
  return env.WT_SESSION ? 'wt' : 'legacy'
}
type Target = { file: string; key: Key; before?: string; faces: string[]; after: string }
export function target(file: string, raw: string | null, guid?: string): Target | undefined {
  const doc = json(raw, file)
  let key: Key = ['terminal.integrated.fontFamily'],
    inherited = doc['editor.fontFamily'] || 'Consolas'
  if (guid !== undefined) {
    if (!/^\{[a-f0-9-]{36}\}$/i.test(guid) || !Array.isArray(doc.profiles?.list)) return
    const matches = doc.profiles.list.filter((p: any) => p?.guid?.toLowerCase() === guid.toLowerCase())
    if (matches.length !== 1 || matches[0].fontFace) return
    key = ['profiles', 'list', doc.profiles.list.indexOf(matches[0]), 'font', 'face']
    inherited = doc.profiles.defaults?.font?.face || 'Cascadia Mono'
  }
  const before = at(doc, key) as string | undefined
  if (typeof (before ?? inherited) !== 'string' || before === null) return
  const faces = (before || inherited).split(',').map((x: string) => x.trim().replace(/^['"]|['"]$/g, ''))
  if (!faces.length || faces.some((f: string) => !f || f.length > 90 || /[\\/:;\r\n]/.test(f))) return
  const after = faces.includes(family)
    ? before || inherited
    : [
        ...(before || inherited).split(',').filter((f: string) => f.trim() !== 'monospace'),
        family,
        ...(guid ? [] : ['monospace']),
      ].join(', ')
  return { file, key, before, faces, after }
}
function profile() {
  try {
    const e = process.env
    if (host() === 'vscode' && e.APPDATA && !e.VSCODE_PORTABLE) {
      const dir = join(e.APPDATA, 'Code', 'User')
      if (
        !existsSync(dir) ||
        existsSync(join(dir, 'profiles')) ||
        existsSync(join(e.APPDATA, 'Code - Insiders')) ||
        existsSync(join(process.cwd(), '.vscode', 'settings.json'))
      )
        return
      const f = join(dir, 'settings.json')
      return target(f, read(f))
    }
    if (host() === 'wt' && e.WT_PROFILE_ID) {
      const paths = ['Microsoft.WindowsTerminal', 'Microsoft.WindowsTerminalPreview'].map((n) =>
        join(local(), 'Packages', n + '_8wekyb3d8bbwe', 'LocalState', 'settings.json'),
      )
      paths.push(join(local(), 'Microsoft', 'Windows Terminal', 'settings.json'))
      const options = paths
        .filter((p) => existsSync(p))
        .map((f) => target(f, read(f), e.WT_PROFILE_ID))
        .filter(Boolean)
      if (options.length === 1) return options[0]
    }
  } catch {
    /* Invalid or ambiguous JSONC is never an automatic target. */
  }
}
type Probe = {
  cp?: string
  console?: string
  wtFallback?: boolean
  font?: boolean
  blocked?: boolean
  support?: string
  keyboard?: { signature: string; present: boolean; fa: boolean }
}
function bridge(operation: string, input: unknown): any {
  if (!win || !['wt', 'vscode'].includes(host()))
    throw Error('Use a local Windows Terminal or VS Code session.')
  const script = readFileSync(new URL('../assets/windows.ps1', import.meta.url), 'utf8')
  try {
    const out = execFileSync(
      join(process.env.SystemRoot!, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      [
        '-NoProfile',
        '-NonInteractive',
        '-EncodedCommand',
        Buffer.from(script, 'utf16le').toString('base64'),
      ],
      {
        timeout: 15000,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...safeEnv(),
          GCAT_OPERATION: operation,
          GCAT_INPUT: JSON.stringify(input),
          GCAT_FONT: font,
        },
      },
    )
    return JSON.parse(Buffer.from(out.toString().trim(), 'base64').toString())
  } catch {
    throw Error(
      'Windows ' + operation + ' failed. Check policy and permissions, then rerun doctor persian.',
    )
  }
}
export const windows = { run: bridge }
const codes = Array.from('سلامپچژگکی۱۲۳ﻼﻻﭘﭼﮊﮔﮐﯽﺳﻡ', (c) => c.codePointAt(0))
function inspect(t?: Target): Probe {
  try {
    return windows.run('probe', { faces: t?.faces || [], codes })
  } catch {
    return {}
  }
}
function consolePage() {
  if (!win || !process.stdout.isTTY || !['vscode', 'wt'].includes(host())) return
  try {
    return execFileSync(join(process.env.SystemRoot!, 'System32', 'chcp.com'), [], {
      timeout: 750,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .match(/[0-9]+/)?.[0]
  } catch {
    return
  }
}
export function displayRisk() {
  const cp = consolePage()
  const locale = process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG
  return host() === 'legacy' || (cp && cp !== '65001') || (!win && locale && !/utf-?8/i.test(locale))
}
export function fingerprint(generation = 3) {
  const t = profile()
  return hash([
    generation,
    host(),
    process.platform,
    process.env.TERM_PROGRAM_VERSION,
    consolePage(),
    process.env.WT_PROFILE_ID,
    t?.file,
    t?.faces,
    process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG,
  ])
}
const cache = () => join(home(), 'display.json')
export function calibrated() {
  try {
    const saved = json(read(cache()), cache())
    const value = saved[fingerprint()]
    if (value === 'compat' || value === 'native' || value === 'pending') return value
    if (value === undefined && Object.keys(saved).length && saved[fingerprint(2)] === 'pending')
      return 'pending'
  } catch {
    return undefined
  }
}
function write(file: string, value: string | null) {
  if (file === cache() || dirname(file) === join(home(), 'repairs'))
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  if (value === null) throw Error('Invalid update')
  const tmp = file + '.' + randomUUID()
  writeFileSync(tmp, value, { flag: 'wx', mode: 0o600 })
  renameSync(tmp, file)
}
export function remember(mode: 'native' | 'compat' | 'pending' | 'unchecked') {
  const f = cache(),
    m = json(read(f), f)
  m[fingerprint()] = mode
  write(f, JSON.stringify(m))
}
type Action = 'utf8' | 'font' | 'profile' | 'keyboard' | 'install' | 'upgrade' | 'path' | 'plugin'
type Check = {
  id: string
  status: 'pass' | 'warning' | 'failed' | 'unknown' | 'skipped'
  message: string
  repairable: boolean
  restartRequired: boolean
  evidence: 'detected' | 'user-confirmed' | 'unverified'
}
type Options = { opencode?: boolean; issue?: string; keyboard?: boolean }
function npmPrefix() {
  try {
    const r = spawn.sync('npm', ['prefix', '-g'], {
      env: safeEnv(),
      timeout: 5000,
      encoding: 'utf8',
      windowsHide: true,
    })
    if (r.status !== 0) return
    const dir = r.stdout.trim()
    if (!isAbsolute(dir)) return
    const diff = relative(homedir(), realpathSync(dir))
    if (!diff || diff.startsWith('..') || isAbsolute(diff)) return
    accessSync(dir, constants.W_OK)
    if (
      process.env.PATH?.split(delimiter).some((p) => p && resolve(p).toLowerCase() === dir.toLowerCase())
    )
      return dir
  } catch {}
}
export function diagnosis(opts: Options = {}, t = profile(), p = inspect(t), kind = host()) {
  const checks: Check[] = [],
    actions: Action[] = []
  const localWin = kind === 'wt' || kind === 'vscode'
  const add = (id: string, status: Check['status'], message: string, a?: Action) => {
    checks.push({
      id,
      status,
      message,
      repairable: !!a,
      restartRequired: !!a && ['font', 'profile', 'path', 'plugin'].includes(a),
      evidence: status === 'unknown' ? 'unverified' : 'detected',
    })
    if (a) actions.push(a)
  }
  add(
    'terminal',
    localWin ? 'pass' : 'warning',
    localWin
      ? kind
      : kind === 'remote'
        ? 'Check fonts on the local host. Use a UTF-8 locale on the remote host.'
        : kind === 'legacy'
          ? 'Open Windows Terminal or VS Code.'
          : 'Check locale charmap for UTF-8. Select a Persian-capable font in Terminal settings.',
  )
  if (kind === 'unix' || kind === 'remote') {
    const locale = process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG || ''
    add(
      'locale',
      /utf-?8/i.test(locale) ? 'pass' : 'warning',
      /utf-?8/i.test(locale)
        ? 'UTF-8 locale selected'
        : 'Use locale -a to choose an installed UTF-8 locale, then restart the shell.',
    )
  }
  const badCP = p.cp && /^[1-9]\d*,[1-9]\d*$/.test(p.cp) && p.cp !== '65001,65001'
  add(
    'encoding',
    badCP ? 'warning' : p.cp === '65001,65001' ? 'pass' : 'unknown',
    p.cp
      ? 'Console input/output ' + p.cp + ' (not a visual test)'
      : 'Check UTF-8 in the shell that launched the helper.',
    localWin && badCP && ['loss', 'garbled'].includes(opts.issue || '') ? 'utf8' : undefined,
  )
  if (localWin && ['garbled', 'loss'].includes(opts.issue || ''))
    add(
      'shell',
      'warning',
      'PowerShell fallback: chcp 65001; [Console]::InputEncoding = [Console]::OutputEncoding = $OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
    )
  const need = localWin && ['boxes', 'loss'].includes(opts.issue || '') && !p.support
  const canFont = p.font === false && !p.blocked
  add(
    'font',
    p.support ? 'pass' : need ? 'warning' : 'unknown',
    p.support
      ? 'Glyph sample covered by ' + p.support
      : p.font
        ? 'DejaVu Sans Mono available'
        : 'Fallback coverage unverified. Check the sample.',
    need && canFont ? 'font' : undefined,
  )
  add(
    'profile',
    t ? 'pass' : 'unknown',
    t
      ? 'Target ' +
          (kind === 'wt'
            ? 'active Windows Terminal profile'
            : 'VS Code default User (all integrated terminals)')
      : 'Select a Persian font manually if the profile is ambiguous.',
    need &&
      t &&
      (kind !== 'wt' || p.wtFallback === true) &&
      !t.faces.includes(family) &&
      (p.font || canFont)
      ? 'profile'
      : undefined,
  )
  add(
    'keyboard',
    p.keyboard?.present ? 'pass' : p.keyboard ? 'warning' : 'unknown',
    p.keyboard?.present
      ? 'Switch with Win + Space'
      : 'Try typing or enable Persian in keyboard settings.',
    localWin && p.keyboard && !p.keyboard.present && opts.keyboard ? 'keyboard' : undefined,
  )
  if (need && kind === 'wt' && !p.wtFallback)
    add(
      'fallback',
      'warning',
      'Cannot verify Windows Terminal font fallback. Select DejaVu Sans Mono in the active profile manually.',
    )
  const saved = calibrated()
  add(
    'display',
    opts.issue ? 'warning' : saved === 'native' || saved === 'compat' ? 'pass' : 'unknown',
    opts.issue
      ? 'Reported ' + opts.issue
      : saved === 'native' || saved === 'compat'
        ? 'Last confirmed ' + saved
        : 'Run lang calibrate and check the sample.',
  )
  if (saved === 'native' || saved === 'compat' || opts.issue) checks.at(-1)!.evidence = 'user-confirmed'
  let prefix: string | undefined
  if (opts.opencode) {
    const s = persianStatus(load().cfg)
    const missing = s.installed === 'not installed',
      upgrade = /^2\.[0-6]\./.test(s.installed)
    const ok = s.installed === version
    const conflict = s.problems.filter(
      (x) =>
        !x.startsWith('Persian mode requires') &&
        !x.startsWith('Update available') &&
        !/^Missing /.test(x),
    )
    if (localWin && !conflict.length && (missing || upgrade)) prefix = npmPrefix()
    if (missing && localWin && !prefix && !existsSync(privateBin())) prefix = privateBin()
    const installable = !!prefix && !conflict.length && (!upgrade || isNpm(prefix!))
    add(
      'opencode',
      ok ? 'pass' : 'failed',
      'OpenCode ' +
        s.installed +
        ' / supported ' +
        version +
        (ok ? '' : installable ? '' : ' - use the original installer and check PATH.'),
      installable ? (missing ? 'install' : 'upgrade') : undefined,
    )
    if (installable && prefix === privateBin())
      add('path', 'warning', 'Restart shell for user PATH changes.', 'path')
    const ready = s.state === 'configured' && s.persianReplies
    add(
      'plugin',
      ready ? 'pass' : conflict.length ? 'failed' : 'warning',
      conflict.join(' ') || s.state + ' / replies ' + (s.persianReplies ? 'on' : 'off'),
      !ready && !conflict.length && (ok || installable) ? 'plugin' : undefined,
    )
  }
  const pending = interrupted()
  if (pending) {
    add(
      'interrupted',
      'failed',
      'Review interrupted repair ' +
        pending +
        '. Inspect the last action manually. Undo completed steps with doctor persian --undo ' +
        pending,
    )
    actions.length = 0
    checks.forEach((c) => (c.repairable = false))
  }
  return { checks, actions, prefix, kind, t, p, opts }
}
function isNpm(dir: string) {
  try {
    return (
      JSON.parse(read(join(dir, 'node_modules/@opencode/cli/package.json'))!).version ===
        detect('opencode', true) && existsSync(join(dir, 'opencode.cmd'))
    )
  } catch {
    return false
  }
}
export const labels: Record<Action, string> = {
  utf8: 'Use UTF-8 in this console session',
  font: 'Install bundled DejaVu Sans Mono for this user',
  profile: 'Add font fallback to terminal settings (restart)',
  keyboard: 'Add Persian Standard to user languages (Win + Space)',
  install: 'Install @opencode/cli@' + version + ' via npm (network)',
  upgrade: 'Upgrade npm OpenCode to ' + version + ' (network, separate from config restore)',
  path: 'Append private OpenCode directory to user PATH (restart)',
  plugin: 'Enable bundled OpenCode RTL and Persian reply guidance',
}
export type Plan = ReturnType<typeof diagnosis>
export function report(d: Plan) {
  return {
    terminal: d.kind,
    checks: d.checks,
    repairs: d.actions.map((a) => labels[a]),
    restartRequired: d.checks.some((x) => x.restartRequired),
  }
}

type Step = {
  action: Action
  old?: string
  expected?: string
  added?: boolean
  absent?: boolean
  backup?: string
  where?: string
}
const marker = () => join(home(), 'repairs', 'pending')
function interrupted() {
  const id = read(marker())
  if (id !== null && !/^[a-f0-9-]{36}$/.test(id)) throw Error('Review invalid repair marker.')
  return id
}
function record(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw Error('Invalid repair ID')
  return join(home(), 'repairs', id + '.json')
}
export function patch(t: Target, old: string | undefined, next: string | undefined) {
  const raw = read(t.file)
  if (at(json(raw, t.file), t.key) !== old)
    throw Error('Font setting changed. Check your terminal profile.')
  const updated = edit(t.file, raw, t.key, next)
  if (read(t.file) !== raw) throw Error('Settings changed during repair.')
  write(t.file, updated)
}
function install(dir: string, v: string) {
  const r = spawn.sync(
    'npm',
    ['install', '-g', '--prefix', dir, '--no-audit', '--no-fund', '@opencode/cli@' + v],
    { env: safeEnv(), cwd: homedir(), timeout: 180000, windowsHide: true, stdio: 'ignore' },
  )
  if (r.status !== 0)
    throw Error(
      'OpenCode install failed. Check npm and PATH. Inspect partial installation before retrying.',
    )
}
function bin(dir: string) {
  return join(dir, 'node_modules/@opencode/cli/bin/opencode.exe')
}
function resolution(dir: string, expected: string = version) {
  // where.exe can replace Persian path components with question marks.
  const paths = [
    process.cwd(),
    ...(process.env.PATH || '').split(delimiter).map((p) => p.replace(/^"|"$/g, '')),
  ]
  const first = paths
    .filter(isAbsolute)
    .find((p) =>
      ['.ps1', '.com', '.exe', '.bat', '.cmd'].some((ext) => existsSync(join(p, 'opencode' + ext))),
    )
  if (
    !first ||
    resolve(first).toLowerCase() !== resolve(dir).toLowerCase() ||
    ['.exe', '.com', '.bat'].some((ext) => existsSync(join(dir, 'opencode' + ext))) ||
    !isNpm(dir) ||
    detect('opencode', true) !== expected
  )
    throw Error('Check OpenCode command precedence on PATH.')
}
function reverse(s: Step) {
  switch (s.action) {
    case 'plugin':
      if (s.backup) backup(s.backup).commit()
      break
    case 'profile': {
      const t = profile()
      if (!t || hash([t.file, t.key]) !== s.where || t.before !== s.expected)
        throw Error('Profile changed')
      patch(t, s.expected, s.old)
      break
    }
    case 'font':
      windows.run('font', { undo: true, hash: fontHash })
      break
    case 'keyboard':
      windows.run('keyboard', { undo: true, before: s.expected, added: s.added })
      break
    case 'path':
      windows.run('path', { undo: true, absent: s.absent })
      process.env.PATH = process.env.PATH?.split(delimiter)
        .filter((p) => p !== privateBin())
        .join(delimiter)
      break
    case 'utf8':
      {
        const current = inspect()
        if (
          current.console &&
          current.console !== '0' &&
          hash(current.console) === s.where &&
          current.cp === '65001,65001'
        )
          windows.run('utf8', { before: '65001,65001', after: s.old })
      }
      break
    case 'install':
    case 'upgrade': {
      const dir = s.where === hash(privateBin()) ? privateBin() : npmPrefix()
      if (
        !win ||
        !dir ||
        hash(dir) !== s.where ||
        digest(bin(dir)) !== s.expected ||
        JSON.parse(read(join(dir, 'node_modules/@opencode/cli/package.json'))!).version !== version
      )
        throw Error('Installation changed')
      if (s.action === 'upgrade') {
        if (!s.old || !/^2\.[0-6]\.\d+$/.test(s.old)) throw Error('Unknown version')
        install(dir, s.old)
      } else if (
        spawn.sync(
          'npm',
          ['uninstall', '-g', '--prefix', dir, '--ignore-scripts', '--no-audit', '@opencode/cli'],
          { env: safeEnv(), cwd: homedir(), timeout: 60000, stdio: 'ignore' },
        ).status !== 0
      )
        throw Error('Check npm uninstall')
      detect('opencode', true)
      break
    }
    default:
      throw Error('Invalid action')
  }
}
export function undo(id: string, dry = false, interactive = false) {
  const file = record(id)
  const steps: Step[] = JSON.parse(read(file) || 'null')
  if (!Array.isArray(steps)) throw Error('Repair not found')
  const actions = steps.map((s) => s.action).reverse()
  if (!dry) {
    if (!interactive && actions.some((a) => ['keyboard', 'upgrade', 'path'].includes(a)))
      throw Error('Run undo interactively for keyboard, upgrades or PATH.')
    while (steps.length) {
      const item = steps.at(-1)!
      try {
        reverse(item)
      } catch {
        throw Error('Undo stopped at ' + item.action + '. Check for external changes. Repair ' + id)
      }
      steps.pop()
      write(file, JSON.stringify(steps))
    }
  }
  if (!dry && interrupted() === id) unlinkSync(marker())
  return { id, actions, dryRun: dry }
}
export function repair(d: Plan, interactive = false) {
  if (!d.actions.length) return { id: '', ...report(d) }
  if (d.prefix && d.prefix !== privateBin() && npmPrefix() !== d.prefix)
    throw Error('npm prefix changed. Review setup again.')
  if (!interactive && d.actions.some((a) => ['keyboard', 'upgrade', 'path'].includes(a)))
    throw Error('Run doctor persian --fix interactively for keyboard, upgrades or PATH.')
  if (
    d.actions.some((a) => a !== 'plugin') &&
    (!win || !['wt', 'vscode'].includes(host()) || host() !== d.kind)
  )
    throw Error('Local Windows terminal required')
  if (d.actions.includes('upgrade') && d.prefix) resolution(d.prefix, detect('opencode', true))
  const id = randomUUID(),
    steps: Step[] = []
  const log = () => write(record(id), JSON.stringify(steps))
  log()
  writeFileSync(marker(), id, { flag: 'wx', mode: 0o600 })
  let current = ''
  try {
    for (const action of d.actions) {
      current = action
      const step: Step = { action }
      switch (action) {
        case 'font':
          if (digest(font) !== fontHash) throw Error('Bundled font checksum failed')
          windows.run(action, { hash: fontHash })
          break
        case 'profile': {
          const t = profile()
          if (!t || hash(t) !== hash(d.t)) throw Error('Review terminal settings again')
          step.where = hash([t.file, t.key])
          step.old = t.before
          step.expected = t.after
          patch(t, t.before, t.after)
          break
        }
        case 'keyboard': {
          const k = d.p.keyboard!
          const r = windows.run(action, { before: k.signature })
          step.added = !k.fa
          step.expected = r.state.signature
          if (!r.state.present) throw Error('Check Windows input settings')
          break
        }
        case 'utf8':
          step.old = d.p.cp
          step.where = hash(d.p.console || '')
          windows.run(action, { before: step.old, after: '65001,65001' })
          break
        case 'install':
        case 'upgrade': {
          const dir = d.prefix!
          const old = detect('opencode', true)
          if (
            action === 'install'
              ? old ||
                existsSync(join(dir, 'node_modules/@opencode/cli')) ||
                ['opencode', 'opencode2'].some((n) =>
                  ['', '.cmd', '.exe', '.ps1'].some((ext) => existsSync(join(dir, n + ext))),
                )
              : !isNpm(dir) || !/^2\.[0-6]\.\d+$/.test(old)
          )
            throw Error('OpenCode installation changed or occupied')
          step.old = old
          step.where = hash(dir)
          install(dir, version)
          step.expected = digest(bin(dir))
          break
        }
        case 'path':
          step.absent = windows.run('path', {}).absent
          process.env.PATH += delimiter + privateBin()
          break
        case 'plugin': {
          if (d.prefix) resolution(d.prefix)
          const { cfg, raw } = load()
          step.backup = persianMode(cfg, raw, true).commit().backup
          break
        }
      }
      steps.push(step)
      log()
    }
    unlinkSync(marker())
    const next = diagnosis(d.opts)
    if (d.actions.includes('plugin') && next.checks.find((c) => c.id === 'plugin')?.status !== 'pass')
      throw Error('OpenCode verification failed')
    if (d.actions.includes('utf8') && next.p.cp !== '65001,65001')
      throw Error('Console did not retain UTF-8. Run chcp 65001 in the parent shell.')
    if (d.actions.includes('font') && !next.p.font) throw Error('Windows font verification failed')
    if (d.actions.includes('profile') && next.t?.before !== d.t?.after)
      throw Error('Font preference verification failed')
    return {
      id,
      ...report(next),
      restartRequired: report(d).restartRequired,
      applied: report(d).repairs,
    }
  } catch (e) {
    try {
      undo(id, false, true)
    } catch {
      throw Error('Partial repair. Review doctor persian --undo ' + id)
    }
    throw Error(
      'Repair stopped at ' + current + '. ' + (e instanceof Error ? e.message : 'Check permissions.'),
    )
  }
}
