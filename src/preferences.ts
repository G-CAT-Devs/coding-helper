import { basename, dirname, join, resolve } from 'node:path'
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { save, type Config, type Id } from './config.js'
import { documentValue, edit, hash, home, read, Transaction } from './storage.js'
import { guidance, managedFile, profile, fileMatches } from './managed.js'
import { paths, detect } from './tools.js'
import { supportedOpenCode } from './opencode-persian.js'

function guide(id: Id) {
  switch (id) {
    case 'claude':
      return join(dirname(paths(id)), 'rules', 'gcat-persian.md')
    case 'crush':
      return join(dirname(paths(id)), 'CRUSH.md')
    case 'droid':
      return join(homedir(), '.factory', 'AGENTS.md')
    default:
      return join(home(), 'opencode-persian.md')
  }
}
const directory = () => join(home(), 'gcat-persian')
const assets = ['package.json', 'index.js', 'tui.js']
export const preferenceFiles = () => [
  ...['claude', 'crush', 'droid', 'opencode'].map((id) => guide(id as Id)),
  ...assets.map((name) => join(directory(), name)),
]
function alterList(tx: Transaction, path: string, key: string, change: (items: any[]) => void) {
  const raw = tx.get(path)
  const arr = documentValue(path, raw)[key] ?? []
  if (!Array.isArray(arr)) throw Error('Invalid ' + key + ' in ' + path)
  const next = arr.slice()
  change(next)
  let updated = raw
  // Only append, replace or remove a single item. Avoid reformatting other plugins.
  if (next.length > arr.length) updated = edit(path, raw, [key, arr.length], next.at(-1))
  else if (next.length < arr.length)
    updated = edit(path, raw, [key, arr.findIndex((x, i) => x !== next[i])], undefined)
  else {
    const i = next.findIndex((x, i) => hash(x) !== hash(arr[i]))
    if (i >= 0) updated = edit(path, raw, [key, i], next[i])
  }
  if (updated !== raw) {
    tx.put(path, updated)
    tx.fields.push('OpenCode ' + key)
  }
}

export function replies(cfg: Config, raw: string | null, id: Id, on: boolean) {
  const c = structuredClone(cfg),
    tx = new Transaction()
  if (c.rtl?.engine === 'gcat' && id === 'opencode' && !on) c.rtl.addedReplies = false
  changeReplies(tx, c, id, on)
  return save(tx, c, raw)
}
function changeReplies(tx: Transaction, c: Config, id: Id, on: boolean) {
  const active = c.replies?.includes(id) ?? false
  if (on === active) return
  c.replies = on ? [...(c.replies ?? []), id] : c.replies!.filter((t) => t !== id)
  if (id === 'codex') {
    if (!c.pickers?.codex) throw Error('Configure the G-CAT Codex profile first.')
    profile(tx, c)
  } else {
    const path = guide(id),
      name = id + ' Persian replies'
    if (id === 'opencode') {
      alterList(tx, paths(id), 'instructions', (items) => {
        const pos = items.indexOf(path)
        if (pos >= 0 !== active || items.lastIndexOf(path) !== pos)
          throw Error('Review existing OpenCode instructions.')
        if (on) items.push(path)
        else items.splice(pos, 1)
      })
    }
    if (id === 'crush' || id === 'droid') {
      const previous = tx.get(path)
      const marker = '<!-- gcat-helper:fa -->'
      const block = '\n' + marker + '\n' + guidance + '\n<!-- /gcat-helper:fa -->\n'
      const old = c.files?.[name]
      if (on) {
        if (previous?.includes(marker)) throw Error('Review existing instructions in ' + path)
        if (
          id === 'crush' &&
          documentValue(paths(id), tx.get(paths(id))).options?.global_context_paths !== undefined
        )
          throw Error('Custom Crush global context paths. Review ' + paths(id))
        const value = (previous ?? '') + block
        ;(c.files ??= {})[name] = {
          path,
          expected: hash(block),
          original: previous === null ? null : '',
        }
        tx.put(path, value)
      } else {
        if (old?.path !== path || old.expected !== hash(block) || previous?.split(block).length !== 2)
          throw Error('Instructions changed externally. Review ' + path)
        const value = previous!.replace(block, '')
        tx.put(path, !value && old.original === null ? null : value)
        delete c.files![name]
      }
      tx.fields.push(name)
    } else managedFile(tx, c, name, path, on ? guidance + '\n' : null)
  }
}
export const pluginName = 'opencode-rtl@1.0.0'
export function rtl(cfg: Config, raw: string | null, on: boolean, local?: string) {
  if (cfg.rtl?.engine === 'gcat') {
    if (!on) return persianMode(cfg, raw, false)
    throw Error('Disable G-CAT Persian first.')
  }
  const tx = new Transaction(),
    c = structuredClone(cfg),
    path = paths('opencode')
  if (!on && !c.rtl) return tx
  let pkg = pluginName
  if (on) {
    const version = detect('opencode')
    const obj = documentValue(path, tx.get(path))
    if (
      !(
        version.startsWith('2.') ||
        ((!version || version === 'installed') && obj.providers && !obj.provider)
      )
    )
      throw Error('OpenCode 2.x required. Check the installed version.')
    if (local) {
      pkg = resolve(local)
      const metadata = documentValue(join(pkg, 'package.json'), read(join(pkg, 'package.json')))
      if (
        metadata.name !== 'opencode-rtl-fa' ||
        ['index.js', 'tui.js', 'dist/index.js', 'dist/server.js', 'dist/tui.js'].some(
          (f) => !read(join(pkg, f)),
        )
      )
        throw Error('Select a built opencode-rtl-fa directory.')
    }
  }
  alterList(tx, path, 'plugins', (items) => {
    const old = c.rtl
    const index = old ? items.findIndex((item) => hash(item) === old.expected) : -1
    if (old && (old.path !== path || index < 0))
      throw Error('RTL plugin changed externally. Review ' + path)
    if (!on) {
      items.splice(index, 1)
      delete c.rtl
      return
    }
    if (
      items.some(
        (x, i) =>
          i !== index &&
          (/(^|[\\/])opencode-rtl(-fa)?(@|[\\/]|$)/i.test(typeof x === 'string' ? x : x?.package) ||
            x?.package === pkg),
      )
    )
      throw Error('Existing RTL plugin found. Keep only one enabled.')
    const plugin = {
      package: pkg,
      options: {
        language: 'auto',
        systemGuidance: false,
        includeLanguageHint: false,
        isolateUserMessages: 'off',
        isolateAssistantText: 'auto',
        isolateToolOutput: 'off',
        digitMode: 'preserve',
        directionEnv: false,
        alignRtlParagraphs: false,
        debug: false,
        ...(local ? { avoidLeadingEnglish: false, anchorAllLines: false } : {}),
      },
    }
    items[index < 0 ? items.length : index] = plugin
    c.rtl = { path, expected: hash(plugin) }
  })
  return save(tx, c, raw)
}

function bundle() {
  // The local directory loader on Windows needs a root entry. No server hooks.
  return [
    JSON.stringify({ name: 'gcat-persian', type: 'module', private: true }) + '\n',
    "export default { id: 'gcat.persian', async setup() {} }\n",
    readFileSync(new URL('./persian-tui.js', import.meta.url), 'utf8'),
  ]
}
const conflict = 'Existing RTL plugin found. Keep only one enabled.'
const changed = 'OpenCode Persian configuration changed externally. Review the plugin and instructions.'
function isRTL(entry: any) {
  const target = typeof entry === 'string' ? entry : entry?.package
  return (
    typeof target === 'string' &&
    /(?:^|[\\/])(?:opencode-rtl(?:-fa)?|gcat-persian)(?:@|[\\/.]|$)/i.test(target)
  )
}
function pluginConflict(path: string, items: any[], cfg: Config) {
  if (!Array.isArray(items)) return changed
  const old = cfg.rtl
  const matches = items.filter((item) => hash(item) === old?.expected)
  if (old && (old.path !== path || matches.length !== 1)) return changed
  if (items.some((x) => hash(x) !== old?.expected && isRTL(x))) return conflict
  // User-wide plugins and per-project registrations can stack in OpenCode 2.
  const dirs = new Set([dirname(path)])
  for (const name of ['opencode.json', 'opencode.jsonc']) {
    const other = join(dirname(path), name)
    if (other === path || !existsSync(other)) continue
    const plugins = documentValue(other, read(other)).plugins
    if (Array.isArray(plugins) && plugins.some(isRTL)) return conflict
  }
  let dir = process.cwd()
  for (;;) {
    dirs.add(join(dir, '.opencode'))
    for (const base of [dir, join(dir, '.opencode')]) {
      for (const name of ['opencode.json', 'opencode.jsonc']) {
        const file = join(base, name)
        if (file === path || !existsSync(file)) continue
        const plugins = documentValue(file, read(file)).plugins
        if (Array.isArray(plugins) && plugins.some(isRTL)) return conflict
      }
    }
    if (existsSync(join(dir, '.git')) || dirname(dir) === dir) break
    dir = dirname(dir)
  }
  for (const base of dirs) {
    const folder = join(base, 'plugins')
    if (existsSync(folder) && readdirSync(folder).some(isRTL)) return conflict
  }
}
function checkGuide(c: Config, doc: any) {
  if (!c.replies?.includes('opencode')) return
  const f = guide('opencode')
  if (
    !fileMatches(c, 'opencode Persian replies', f) ||
    !Array.isArray(doc.instructions) ||
    doc.instructions.filter((x: unknown) => x === f).length !== 1
  )
    throw Error(changed)
}
export function persianMode(cfg: Config, raw: string | null, on: boolean) {
  const c = structuredClone(cfg),
    tx = new Transaction(),
    path = paths('opencode')
  const active = c.rtl?.engine === 'gcat'
  if (!on && !active) return tx
  if (on && detect('opencode', true) !== supportedOpenCode)
    throw Error(
      'Persian mode requires OpenCode ' +
        supportedOpenCode +
        '. Check PATH or update with the original installer.',
    )
  const dir = directory()
  if (
    existsSync(dir) &&
    (!lstatSync(dir).isDirectory() || readdirSync(dir).some((x) => !assets.includes(x)))
  )
    throw Error('Review unmanaged files in ' + dir)
  const doc = documentValue(path, tx.get(path))
  if (on) {
    const error = pluginConflict(path, doc.plugins ?? [], c)
    if (error) throw Error(error)
    checkGuide(c, doc)
    const files = bundle()
    assets.forEach((name, i) => {
      const path = join(dir, name),
        key = 'Persian ' + name
      if (active && c.files?.[key]?.path === path && tx.get(path) === null) delete c.files[key]
      managedFile(tx, c, key, path, files[i])
    })
  }
  const addedReplies = c.rtl?.addedReplies || !c.replies?.includes('opencode')
  alterList(tx, path, 'plugins', (items) => {
    const old = c.rtl
    const i = old ? items.findIndex((x) => hash(x) === old.expected) : -1
    if (
      old &&
      (old.path !== path || i < 0 || items.filter((x) => hash(x) === old.expected).length !== 1)
    )
      throw Error(changed)
    if (!on) {
      items.splice(i, 1)
      delete c.rtl
    } else {
      const entry = { package: dir }
      items[i < 0 ? items.length : i] = entry
      c.rtl = { path, expected: hash(entry), engine: 'gcat', addedReplies }
    }
  })
  if (on || cfg.rtl?.addedReplies) changeReplies(tx, c, 'opencode', on)
  if (!on) for (const name of assets) managedFile(tx, c, 'Persian ' + name, join(dir, name), null)
  return save(tx, c, raw)
}
export function persianStatus(c: Config, diagnose = false) {
  const installed = detect('opencode', true)
  const active = c.rtl?.engine === 'gcat'
  const path = paths('opencode'),
    doc = documentValue(path, read(path))
  const problems: string[] = []
  if (installed !== supportedOpenCode)
    problems.push(
      'Persian mode requires OpenCode ' +
        supportedOpenCode +
        '. Check PATH or update with the original installer.',
    )
  const error = pluginConflict(path, doc.plugins ?? [], c)
  if (error) problems.push(error)
  if (active) {
    const files = bundle()
    assets.forEach((name, i) => {
      const file = join(directory(), name)
      if (!fileMatches(c, 'Persian ' + name, file))
        problems.push((read(file) === null ? 'Missing ' : 'Changed ') + basename(file))
      else if (read(file) !== files[i]) problems.push('Update available. Enable again.')
    })
    try {
      checkGuide(c, doc)
    } catch {
      problems.push(changed)
    }
  }
  return {
    state: problems.length ? 'needs attention' : active ? 'configured' : c.rtl ? 'legacy' : 'off',
    installed: installed || 'not installed',
    supported: supportedOpenCode,
    persianReplies: !!c.replies?.includes('opencode'),
    problems,
    ...(diagnose
      ? {
          configuration: path,
          plugin: directory(),
          next: active
            ? 'Restart opencode and run /gcat-rtl. Use /gcat-rtl off for temporary recovery.'
            : 'gcat-helper persian enable opencode --yes',
        }
      : {}),
  }
}
