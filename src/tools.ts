import { catalogPath, profilePath, profile, fileMatches, rowsMatch, updateRows } from './managed.js'
import spawn from 'cross-spawn'
import { join, resolve, delimiter, dirname, isAbsolute, sep } from 'node:path'
import { homedir } from 'node:os'
import { existsSync, statSync, readFileSync, accessSync, constants } from 'node:fs'
import {
  base,
  ids,
  key,
  envKey,
  modelFor,
  validModel,
  serverName,
  enabled,
  type Config,
  type Id,
  type Server,
} from './config.js'
import {
  Transaction,
  at,
  edit,
  read,
  hash,
  documentValue,
  configPath,
  home,
  type Key,
} from './storage.js'

export const labels = {
  claude: 'Claude Code',
  codex: 'Codex',
  opencode: 'OpenCode',
  crush: 'Crush',
  droid: 'Factory Droid',
}
export const packages = {
  claude: '@anthropic-ai/claude-code',
  codex: '@openai/codex',
  opencode: '@opencode/cli',
  crush: '@charmland/crush',
  droid: '@factory/cli',
}
export const credentials = {
  claude: 'ANTHROPIC_AUTH_TOKEN',
  codex: 'GCAT_API_KEY',
  opencode: 'GCAT_API_KEY',
  crush: 'GCAT_API_KEY',
  droid: 'GCAT_API_KEY',
}
export function paths(id: Id, mcp = false) {
  const h = homedir(),
    xdg = process.env.XDG_CONFIG_HOME || join(h, '.config')
  switch (id) {
    case 'claude':
      return resolve(
        process.env.CLAUDE_CONFIG_DIR || join(h, mcp ? '' : '.claude'),
        mcp ? '.claude.json' : 'settings.json',
      )
    case 'codex':
      return resolve(process.env.CODEX_HOME || join(h, '.codex'), 'config.toml')
    case 'droid':
      return join(h, '.factory', mcp ? 'mcp.json' : 'settings.json')
    case 'crush':
      return resolve(process.env.CRUSH_GLOBAL_CONFIG || join(xdg, 'crush'), 'crush.json')
    case 'opencode': {
      const dir = process.env.OPENCODE_CONFIG_DIR || join(xdg, 'opencode')
      return resolve(
        process.env.OPENCODE_CONFIG ||
          ['opencode.jsonc', 'opencode.json'].map((n) => join(dir, n)).find((p) => existsSync(p)) ||
          join(dir, 'opencode.json'),
      )
    }
  }
}
export const openCodeKeyPath = () => join(home(), 'opencode.key')
export const allowed = () => [
  configPath(),
  openCodeKeyPath(),
  profilePath(),
  catalogPath(),
  ...ids.flatMap((id) => [paths(id), paths(id, true)]),
]
function openCodeReference() {
  const file = openCodeKeyPath().split(sep).join('/')
  if (/[{}\\\r\n]/.test(file))
    throw Error('Use a simpler helper directory or launch OpenCode with GCAT_API_KEY.')
  return '{file:' + file + '}'
}
function syncOpenCodeKey(tx: Transaction, c: Config, remove: boolean) {
  const save = !remove && c.embedded.includes('opencode') && !envKey()
  if (!save && !c.openCodeKeyHash) return
  const file = openCodeKeyPath()
  const current = tx.get(file)
  if (current !== null && hash(current) !== c.openCodeKeyHash)
    throw Error('Unmanaged or changed OpenCode key file. Move it aside before retrying: ' + file)
  const next = save ? c.apiKey : null
  if (next !== current) {
    tx.put(file, next, current)
    tx.fields.push('OpenCode private key file ' + (save ? '(set)' : '(remove)'))
  }
  if (save) c.openCodeKeyHash = hash(next)
  else delete c.openCodeKeyHash
}
export function safeEnv() {
  const env = { ...process.env }
  for (const name of [
    'GCAT_API_KEY',
    'GCAT_KEY',
    'ANTHROPIC_AUTH_TOKEN',
    'ANTHROPIC_API_KEY',
    'OPENAI_API_KEY',
  ])
    delete env[name]
  return env
}
export function run(cmd: string, args: string[], env = safeEnv()) {
  const r = spawn.sync(cmd, args, {
    stdio: process.argv.includes('--json') ? ['inherit', 2, 2] : 'inherit',
    env,
  })
  if (r.status !== 0) throw Error(cmd + ' failed. Check installation and permissions.')
}
export function install(id: Id, update = false) {
  const installed = detect(id, true)
  if (installed && !update) return
  if (installed === 'installed' || (id === 'opencode' && installed.startsWith('1.')))
    throw Error('Use the original installer to update ' + labels[id] + ' or check PATH.')
  run('npm', ['install', '-g', packages[id] + (update ? '@latest' : '')])
  versions.delete(id)
}
export function launch(c: Config, id: Id) {
  if (!key(c)) throw Error('API key required')
  const state = status(c, id)
  if (state !== 'Configured')
    throw Error('Refresh ' + labels[id] + ' configuration before launch: ' + state)
  // A shared OpenCode server may have started before the launcher supplied the key.
  const [major, minor] = id === 'opencode' ? detect(id).split('.').map(Number) : []
  const privateServer = major === 2 && minor >= 6
  run(
    id,
    id === 'codex' && c.pickers?.codex ? ['--profile', 'gcat'] : privateServer ? ['--standalone'] : [],
    { ...safeEnv(), [credentials[id]]: key(c) },
  )
}
const versions = new Map<Id, string>()
export function detect(id: Id, refresh = false) {
  if (!refresh && versions.has(id)) return versions.get(id)!
  // Avoid starting vendor programs just to draw a menu. Some initialize
  // services or write cache files even during a version check.
  let v = ''
  const extensions = process.platform === 'win32' ? ['.exe', '.cmd', '.bat'] : ['']
  outer: for (const dir of (process.env.PATH || '').split(delimiter).filter(isAbsolute)) {
    for (const suffix of extensions) {
      const file = join(dir, id + suffix)
      try {
        accessSync(file, constants.X_OK)
        if (!statSync(file).isFile()) continue
      } catch {
        continue
      }
      v = 'installed'
      for (const modules of [join(dir, 'node_modules'), join(dirname(dir), 'lib', 'node_modules')]) {
        for (const pkg of id === 'opencode' ? [packages[id], 'opencode-ai'] : [packages[id]]) {
          try {
            const metadata = JSON.parse(readFileSync(join(modules, pkg, 'package.json'), 'utf8'))
            if (/^\d+\.\d+\.\d+/.test(metadata.version)) {
              v = metadata.version
              break outer
            }
          } catch {
            /* Standalone executable */
          }
        }
      }
      break outer
    }
  }
  versions.set(id, v)
  return v
}
function modern(obj: any) {
  const v = detect('opencode')
  return v && v !== 'installed' ? parseInt(v) >= 2 : !!obj.providers || !obj.provider
}
type Field = [Key, unknown]
function fields(id: Id, c: Config, obj: any): Field[] {
  const m = validModel(modelFor(c, id)),
    small = c.smallModel && validModel(c.smallModel)
  const picker = c.pickers?.[id]
  const names = picker ?? [...new Set([m, small].filter(Boolean))]
  const models = Object.fromEntries(names.map((name) => [name, { name }]))
  const endpoint = base(c),
    url = endpoint + '/v1'
  const secret = c.embedded.includes(id) && !envKey() ? c.apiKey : undefined
  switch (id) {
    case 'claude':
      return [
        [['env', 'ANTHROPIC_BASE_URL'], endpoint],
        [['env', 'ANTHROPIC_MODEL'], m],
        [['env', 'ANTHROPIC_AUTH_TOKEN'], secret],
        [['env', 'ANTHROPIC_SMALL_FAST_MODEL'], small || undefined],
      ]
    case 'codex':
      return [
        [['model'], m],
        [['model_provider'], 'gcat'],
        [
          ['model_providers', 'gcat'],
          { name: 'G-CAT', base_url: url, env_key: 'GCAT_API_KEY', wire_api: 'responses' },
        ],
      ]
    case 'opencode': {
      const v2 = modern(obj)
      const ref = secret ? openCodeReference() : undefined
      return [
        [
          [v2 ? 'providers' : 'provider', 'gcat'],
          v2
            ? {
                name: 'G-CAT',
                package: '@opencode/ai/providers/openai-compatible',
                env: ['GCAT_API_KEY'],
                settings: { baseURL: url, ...(ref ? { apiKey: ref } : {}) },
                models,
              }
            : {
                name: 'G-CAT',
                npm: '@ai-sdk/openai-compatible',
                options: { baseURL: url, apiKey: ref ?? '{env:GCAT_API_KEY}' },
                models,
              },
        ],
        [['model'], 'gcat/' + m],
        [['small_model'], small ? 'gcat/' + small : undefined],
      ]
    }
    case 'crush':
      return [
        ...(picker
          ? ([
              [['providers', 'gcat', 'name'], 'G-CAT'],
              [['providers', 'gcat', 'type'], 'completions'],
              [['providers', 'gcat', 'base_url'], url],
              [['providers', 'gcat', 'api_key'], '$GCAT_API_KEY'],
            ] as Field[])
          : ([
              [
                ['providers', 'gcat'],
                {
                  name: 'G-CAT',
                  type: 'completions',
                  base_url: url,
                  api_key: '$GCAT_API_KEY',
                  models: names.map((id) => ({ id, name: id })),
                },
              ],
            ] as Field[])),
        [['models', 'large'], { provider: 'gcat', model: m }],
        [['models', 'small'], small ? { provider: 'gcat', model: small } : undefined],
      ]
    case 'droid': {
      if (picker) return []
      const arr = obj.customModels ?? []
      if (!Array.isArray(arr)) throw Error('Invalid Factory customModels')
      const pos = arr.findIndex((x: any) => x.displayName === 'G-CAT (managed)')
      return [
        [
          ['customModels', pos < 0 ? arr.length : pos],
          {
            displayName: 'G-CAT (managed)',
            model: m,
            baseUrl: url,
            apiKey: '$' + '{GCAT_API_KEY}',
            provider: 'generic-chat-completion-api',
          },
        ],
      ]
    }
  }
}
function update(
  tx: Transaction,
  c: Config,
  id: Id,
  file: string,
  group: string,
  desired: Field[],
  remove = false,
) {
  let raw = tx.get(file)
  const start = raw
  const prefix = id + '/' + group + '/'
  const seen = new Set<string>()
  function set(path: Key, value: unknown, drop = false) {
    const tag = prefix + JSON.stringify(path)
    seen.add(tag)
    const owner = c.managed[tag]
    if (owner && owner.file !== file) throw Error('Configuration path changed. Check ' + owner.file)
    const current = at(documentValue(file, raw), path)
    const changed = hash(current) !== hash(value)
    // Keep ownership of existing providers at field level, including nested JSONC
    // settings. Respect the whole-table snapshots already written by v1.0.0.
    if (
      !drop &&
      !owner &&
      group === 'tool' &&
      current !== undefined &&
      value &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      if (!current || typeof current !== 'object' || Array.isArray(current))
        throw Error('Invalid provider section in ' + file)
      if (id === 'droid')
        throw Error('A custom model already uses G-CAT (managed). Rename it in ' + file)
      for (const [k, v] of Object.entries(value)) set([...path, k], v)
      return
    }
    if (
      !owner &&
      current !== undefined &&
      (path.at(-1) === 'ANTHROPIC_AUTH_TOKEN' ||
        (/^(apiKey|api_key)$/.test(String(path.at(-1))) && changed))
    )
      throw Error('Existing credential in ' + file + '. Back it up and remove it before setup.')
    if (owner && current && typeof current === 'object' && owner.expected !== hash(current) && changed)
      throw Error(
        'Provider or server edited externally in ' + file + '. Reconcile changes before retrying.',
      )
    if (drop && !owner) return
    if (
      !owner &&
      !drop &&
      value === undefined &&
      !(id === 'claude' && path[1] === 'ANTHROPIC_AUTH_TOKEN')
    )
      return
    if (!owner && !drop && value === undefined && current === undefined) return
    if (owner ? owner.expected !== hash(current) && changed : current !== undefined && changed)
      tx.conflicts.push(labels[id] + ' ' + path.join('.'))
    if (changed) {
      raw = edit(file, raw, path, value)
      tx.fields.push(labels[id] + ' ' + path.join('.') + (value === undefined ? ' (remove)' : ' (set)'))
    }
    if (drop) delete c.managed[tag]
    else c.managed[tag] = { file, path, old: owner ? owner.old : current, expected: hash(value) }
  }
  if (!remove)
    for (const [path, value] of desired) {
      const prev = c.managed[prefix + JSON.stringify(path)]
      if (prev && value === undefined && path[1] !== 'ANTHROPIC_AUTH_TOKEN') set(path, prev.old, true)
      else set(path, value)
    }
  for (const [tag, o] of Object.entries(c.managed))
    if (tag.startsWith(prefix) && !seen.has(tag)) {
      if (JSON.stringify(o.path) !== tag.slice(prefix.length)) throw Error('Invalid managed field')
      set(o.path, o.old, true)
    }
  if (raw !== start) tx.put(file, raw, start)
}
export function configure(tx: Transaction, c: Config, id: Id, remove = false) {
  const picker = c.pickers?.[id]
  const list = picker && ['crush', 'claude', 'droid'].includes(id)
  if (!remove && picker && (id === 'codex' || id === 'claude')) {
    const version = detect(id)
    if (/^\d+\./.test(version)) {
      const [major, minor, patch] = version.split('.').map(Number)
      if (id === 'codex' && major === 0 && minor < 134)
        throw Error('Update Codex to 0.134.0 or later for profile files.')
      if (id === 'claude' && (major < 2 || (major === 2 && (minor < 1 || (minor === 1 && patch < 242)))))
        throw Error('Update Claude Code to 2.1.242 or later for modelPicker.')
    }
  }
  if (id === 'codex' && picker) {
    profile(tx, c, remove)
    if (remove) {
      delete c.pickers!.codex
      c.replies = c.replies?.filter((t) => t !== id)
      c.tools = c.tools.filter((t) => t !== id)
    } else if (!c.tools.includes(id)) c.tools.push(id)
    return
  }
  const file = paths(id)
  const original = tx.get(file)
  // Older helper releases appended a marker block after arbitrary tables.
  if (id === 'codex' && original?.includes('# >>> gcat-helper')) {
    const stripped = original.replace(/^# >>> gcat-helper[^\n]*\n[\s\S]*?^# <<< gcat-helper\r?\n?/gm, '')
    if (stripped === original) throw Error('Incomplete legacy block in ' + file)
    tx.conflicts.push('Migrate legacy Codex block')
    tx.put(file, stripped, original)
  }
  const obj = documentValue(file, tx.get(file))
  if (!remove) {
    // Changing only the URL could forward existing credentials to a different service.
    const provider = obj.model_providers?.gcat
    if (
      (id === 'claude' && obj.env?.ANTHROPIC_API_KEY) ||
      (id === 'codex' &&
        (provider?.experimental_bearer_token || provider?.http_headers || provider?.env_http_headers)) ||
      (id === 'opencode' &&
        ((picker && obj.providers?.gcat?.discovery) ||
          obj.providers?.gcat?.headers ||
          obj.providers?.gcat?.settings?.headers ||
          obj.provider?.gcat?.options?.headers ||
          (obj.providers?.gcat?.settings?.apiKey !== undefined &&
            (!c.openCodeKeyHash || obj.providers.gcat.settings.apiKey !== openCodeReference())))) ||
      (id === 'crush' && obj.providers?.gcat?.extra_headers)
    )
      throw Error('Review conflicting credentials or headers in ' + file + ' before changing providers.')
  }
  if (id === 'droid' && !picker) {
    // Reordering a custom model array must never remove a different entry.
    const old = Object.entries(c.managed).find(([tag]) => tag.startsWith('droid/tool/'))
    if (old) {
      const [tag, o] = old
      const index =
        obj.customModels?.findIndex((item: any) => item.displayName === 'G-CAT (managed)') ?? -1
      if (index < 0) {
        delete c.managed[tag]
      } else if (o.path[1] !== index) {
        delete c.managed[tag]
        o.path = ['customModels', index]
        c.managed['droid/tool/' + JSON.stringify(o.path)] = o
      }
    }
  }
  const legacy =
    !picker && c.tools.includes(id) && !Object.keys(c.managed).some((k) => k.startsWith(id + '/tool/'))
  if (legacy && id === 'opencode' && obj.provider?.gcat && modern(obj)) {
    tx.conflicts.push('Migrate legacy OpenCode provider')
    tx.put(file, edit(file, tx.get(file), ['provider', 'gcat'], undefined))
  }
  // The old release embedded tokens directly. Keep the original in the
  // private rollback snapshot, never as the value to restore on disconnect.
  if (legacy && id !== 'codex') {
    const keys: Key[] =
      id === 'claude' && /https:\/\/(ai|api)\.gcat\.ir\/?$/.test(obj.env?.ANTHROPIC_BASE_URL || '')
        ? [
            'ANTHROPIC_AUTH_TOKEN',
            'ANTHROPIC_BASE_URL',
            'ANTHROPIC_MODEL',
            'ANTHROPIC_SMALL_FAST_MODEL',
          ].map((k) => ['env', k])
        : id === 'opencode'
          ? [
              ...(!modern(obj) && obj.provider?.gcat ? [['provider', 'gcat']] : []),
              ...['model', 'small_model'].filter((k) => obj[k]?.startsWith('gcat/')).map((k) => [k]),
            ]
          : []
    if (keys.length)
      tx.conflicts.push((remove ? 'Remove' : 'Migrate') + ' legacy ' + labels[id] + ' settings')
    for (const path of keys)
      if (at(obj, path) !== undefined) tx.put(file, edit(file, tx.get(file), path, undefined))
  }
  if (id === 'opencode') syncOpenCodeKey(tx, c, remove)
  if (list && remove) updateRows(tx, c, id, file, true)
  update(tx, c, id, file, 'tool', remove ? [] : fields(id, c, obj), remove)
  if (list && !remove) updateRows(tx, c, id, file, false)
  if (remove) {
    if (c.pickers) delete c.pickers[id]
    c.tools = c.tools.filter((t) => t !== id)
    c.embedded = c.embedded.filter((t) => t !== id)
  } else if (!c.tools.includes(id)) c.tools.push(id)
}
export function status(c: Config, id: Id) {
  try {
    if (!c.tools.includes(id)) return 'Not configured'
    if (id === 'codex' && c.pickers?.codex)
      return fileMatches(c, 'codex profile', profilePath()) &&
        fileMatches(c, 'codex catalogue', catalogPath())
        ? 'Configured'
        : 'Changed externally'
    const file = paths(id),
      obj = documentValue(file, read(file))
    const tracked = Object.entries(c.managed).filter(([k]) => k.startsWith(id + '/tool/'))
    if (c.rows?.[id] && !rowsMatch(c, id, obj)) return 'Changed externally'
    if (!tracked.length && !c.rows?.[id]) return 'Legacy · review'
    if (tracked.some(([, o]) => o.file !== file || hash(at(obj, o.path)) !== o.expected))
      return 'Changed externally'
    if (id === 'opencode' && c.embedded.includes(id)) {
      if (hash(read(openCodeKeyPath())) !== c.openCodeKeyHash) return 'Changed externally'
      if (hash(key(c)) !== c.openCodeKeyHash) return 'Refresh needed'
    }
    function matches(p: Key, v: unknown): boolean {
      if (v && typeof v === 'object' && !Array.isArray(v))
        return Object.entries(v).every(([k, child]) => matches([...p, k], child))
      return (v === undefined && p[1] !== 'ANTHROPIC_AUTH_TOKEN') || hash(at(obj, p)) === hash(v)
    }
    return fields(id, c, obj).every(([p, v]) => matches(p, v)) ? 'Configured' : 'Refresh needed'
  } catch {
    return 'Check file'
  }
}
export function validateServer(s: Server) {
  if (s.type !== 'remote' && s.type !== 'local') throw Error('Unknown MCP transport')
  if (s.type === 'remote') {
    const u = new URL(s.url)
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password)
      throw Error('Expected HTTP(S) MCP URL without credentials')
  } else if (!s.command?.trim() || !Array.isArray(s.args) || s.args.some((x) => typeof x !== 'string'))
    throw Error('Expected MCP command and an array of arguments')
  const dict = s.type === 'remote' ? s.headers : s.env
  if (
    dict &&
    (typeof dict !== 'object' ||
      Array.isArray(dict) ||
      Object.values(dict).some((x) => typeof x !== 'string'))
  )
    throw Error('Expected string values')
  return s
}
const root = (id: Id, obj: any) =>
  id === 'codex'
    ? ['mcp_servers']
    : id === 'opencode' && modern(obj)
      ? ['mcp', 'servers']
      : id === 'crush' || id === 'opencode'
        ? ['mcp']
        : ['mcpServers']
export function discovered(id: Id) {
  const file = paths(id, true),
    obj = documentValue(file, read(file))
  return Object.keys(at(obj, root(id, obj)) || {})
}
export function sync(tx: Transaction, c: Config, id: Id, only?: string) {
  const file = paths(id, true),
    obj = documentValue(file, tx.get(file))
  const prefix = root(id, obj)
  const names = new Set([
    ...Object.keys(c.mcpServers),
    ...Object.keys(c.managed)
      .filter((k) => k.startsWith(id + '/mcp:'))
      .map((k) => k.split('/')[1].slice(4)),
  ])
  for (const name of names) {
    if (only && only !== name) continue
    serverName(name)
    const s = c.mcpServers[name]
    const group = 'mcp:' + name
    if (!s || !enabled(c, name, id)) {
      update(tx, c, id, file, group, [], true)
      continue
    }
    validateServer(s)
    const remote = s.type === 'remote'
    const basic = remote
      ? {
          url: s.url,
          ...(s.headers ? { [id === 'codex' ? 'http_headers' : 'headers']: s.headers } : {}),
        }
      : { command: s.command, args: s.args, ...(s.env ? { env: s.env } : {}) }
    let spec: unknown = basic
    if (id === 'opencode')
      spec = {
        ...(remote
          ? basic
          : { command: [s.command, ...s.args], ...(s.env ? { environment: s.env } : {}) }),
        type: s.type,
        ...(modern(obj) ? { disabled: false } : { enabled: true }),
      }
    else if (id !== 'codex')
      spec = { ...basic, ...(remote ? { type: 'http' } : id === 'claude' ? {} : { type: 'stdio' }) }
    update(tx, c, id, file, group, [[[...prefix, name], spec]])
  }
}
