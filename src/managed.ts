import { dirname, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { stringify } from 'smol-toml'
import { at, documentValue, edit, hash, home, read, type Key, type Transaction } from './storage.js'
import { base, modelFor, validModel, type Config, type Id } from './config.js'

export const profilePath = () =>
  resolve(process.env.CODEX_HOME || join(homedir(), '.codex'), 'gcat.config.toml')
export const catalogPath = () => join(home(), 'codex-models.json')
export const guidance =
  'Prefer natural Iranian Persian for explanations unless the user requests another language. Respect project conventions. Preserve commands, code, identifiers, file paths, URLs and logs verbatim.'

// Whole-file ownership only for dedicated helper files. Never adopt existing files.
export function managedFile(
  tx: Transaction,
  c: Config,
  name: string,
  path: string,
  value: string | null,
) {
  const old = c.files?.[name],
    current = tx.get(path)
  if (old ? old.path !== path || old.expected !== hash(current) : current !== null)
    throw Error('Unmanaged or changed file. Review ' + path)
  if (current !== value) {
    tx.put(path, value)
    tx.fields.push(name + (value === null ? ' (remove)' : ' (set)'))
  }
  if (value === null) {
    if (c.files) delete c.files[name]
  } else (c.files ??= {})[name] = { path, expected: hash(value) }
}
export function fileMatches(c: Config, name: string, path: string) {
  const old = c.files?.[name]
  return old?.path === path && old.expected === hash(read(path))
}
export function profile(tx: Transaction, c: Config, remove = false) {
  const models = c.pickers?.codex
  if (!models) return
  const provider = {
    name: 'G-CAT',
    base_url: base(c) + '/v1',
    env_key: 'GCAT_API_KEY',
    wire_api: 'responses',
  }
  // Codex merges profiles onto the base configuration. A foreign provider
  // could carry headers, a command credential, or a second catalogue URL.
  const path = join(dirname(profilePath()), 'config.toml')
  const inherited = remove ? {} : documentValue(path, tx.get(path))
  if (inherited.model_providers?.gcat) throw Error('Review the existing gcat provider in ' + path)
  const instructions = c.replies?.includes('codex')
    ? [inherited.developer_instructions, guidance].filter(Boolean).join('\n')
    : undefined
  const body = {
    model: modelFor(c, 'codex'),
    model_provider: 'gcat',
    model_catalog_json: catalogPath(),
    ...(instructions ? { developer_instructions: instructions } : {}),
    model_providers: { gcat: provider },
  }
  const catalog = {
    models: models.map((m, i) => ({
      slug: validModel(m),
      display_name: 'G-CAT · ' + m,
      base_instructions: 'Help the user with their coding tasks.',
      supported_reasoning_levels: [],
      shell_type: 'shell_command',
      visibility: 'list',
      supported_in_api: true,
      priority: i,
      support_verbosity: false,
      truncation_policy: { mode: 'tokens', limit: 10000 },
      experimental_supported_tools: [],
    })),
  }
  managedFile(
    tx,
    c,
    'codex catalogue',
    catalogPath(),
    remove ? null : JSON.stringify(catalog, null, 2) + '\n',
  )
  managedFile(tx, c, 'codex profile', profilePath(), remove ? null : stringify(body))
}
export function rowPath(id: Id): Key {
  return id === 'claude'
    ? ['modelPicker', 'options']
    : id === 'crush'
      ? ['providers', 'gcat', 'models']
      : ['customModels']
}
function identity(id: Id, row: any): unknown {
  return id === 'claude' ? row?.model : row?.id
}
function entries(id: Id, c: Config) {
  return (c.pickers?.[id] ?? []).map((model) => {
    validModel(model)
    if (id === 'claude') return { model, label: 'G-CAT · ' + model }
    if (id === 'crush') return { id: model, name: model }
    return {
      id: 'custom:gcat-' + hash(model).slice(0, 20),
      displayName: 'G-CAT · ' + model,
      model,
      baseUrl: base(c) + '/v1',
      apiKey: '${GCAT_API_KEY}',
      provider: 'generic-chat-completion-api',
    }
  })
}
export function rowsMatch(c: Config, id: Id, obj: any) {
  const rows = at(obj, rowPath(id))
  return (
    Array.isArray(rows) &&
    Object.entries(c.rows?.[id] ?? {}).every(
      ([key, digest]) =>
        rows.filter((row) => identity(id, row) === key).length === 1 &&
        rows.some((row) => identity(id, row) === key && hash(row) === digest),
    )
  )
}
// Locate by stable ID on every write. Index-based ownership is unsafe after
// reorder. Edit individual elements to preserve unrelated rows and comments.
export function updateRows(tx: Transaction, c: Config, id: Id, file: string, remove: boolean) {
  const path = rowPath(id)
  let raw = tx.get(file)
  const obj = documentValue(file, raw)
  const rows = at(obj, path) ?? []
  if (!Array.isArray(rows) || (c.rows?.[id] && !rowsMatch(c, id, obj)))
    throw Error('Model list changed externally. Review ' + file)
  const previous = c.rows?.[id] ?? {}
  const desired = remove ? [] : entries(id, c)
  const next: Record<string, string> = Object.create(null)
  const retained = new Set<string>()
  let length = rows.length
  for (let i = rows.length - 1; i >= 0; i--) {
    const key = identity(id, rows[i])
    if (typeof key !== 'string') continue
    const row = desired.find((r) => identity(id, r) === key)
    if (!Object.hasOwn(previous, key)) {
      if (row) {
        if (id === 'droid') throw Error('Custom model ID conflict in ' + file)
        retained.add(key)
      }
      continue
    }
    if (!row) {
      raw = edit(file, raw, [...path, i], undefined)
      length--
      continue
    }
    retained.add(key)
    next[key] = hash(row)
    if (hash(rows[i]) !== next[key]) raw = edit(file, raw, [...path, i], row)
  }
  for (const row of desired) {
    const key = String(identity(id, row))
    if (retained.has(key)) continue
    raw = edit(file, raw, [...path, length++], row)
    next[key] = hash(row)
  }
  if (remove) {
    if (c.rows) delete c.rows[id]
  } else
    (c.rows ??= {})[id] = Object.fromEntries(
      Object.keys(next)
        .sort()
        .map((k) => [k, next[k]]),
    )
  if (raw !== tx.get(file)) {
    tx.put(file, raw)
    tx.fields.push(id + ' · ' + path.join('.') + ' (' + desired.length + ')')
  }
}
