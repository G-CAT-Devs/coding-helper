import {
  existsSync,
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  lstatSync,
} from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { homedir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { parse, modify, applyEdits, type ParseError } from 'jsonc-parser'
import { parse as parseToml, stringify } from 'smol-toml'
import { isDeepStrictEqual } from 'node:util'

export const home = () => resolve(process.env.GCAT_HELPER_HOME || join(homedir(), '.gcat-helper'))
export const configPath = () => join(home(), 'config.json')
export const hash = (x: unknown) =>
  createHash('sha256')
    .update(
      JSON.stringify([typeof x, x], (_k, v) =>
        v && typeof v === 'object' && !Array.isArray(v)
          ? Object.fromEntries(
              Object.keys(v)
                .sort()
                .map((k) => [k, v[k]]),
            )
          : v,
      ),
    )
    .digest('hex')
export function read(file: string): string | null {
  if (!existsSync(file)) return null
  if (!lstatSync(file).isFile()) throw Error('Expected regular file at ' + file)
  return readFileSync(file, 'utf8')
}
export function json(raw: string | null, file: string) {
  const errors: ParseError[] = []
  const value = parse(raw === null ? '{}' : raw.replace(/^\uFEFF/, ''), errors, {
    allowTrailingComma: true,
  })
  if (errors.length || !value || Array.isArray(value) || typeof value !== 'object')
    throw Error('Invalid JSON in ' + file + '. Repair the file before editing.')
  return value
}
function atomic(file: string, raw: string | null) {
  if (raw === null) {
    if (existsSync(file)) unlinkSync(file)
    return
  }
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const tmp = file + '.gcat-' + randomUUID()
  try {
    writeFileSync(tmp, raw, { mode: 0o600, flag: 'wx' })
    renameSync(tmp, file)
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp)
  }
}
type Change = { file: string; before: string | null; after: string | null }
type Snapshot = { file: string; before: string | null; expected: string }
const backups = () => join(home(), 'backups')
export const listBackups = () =>
  existsSync(backups())
    ? readdirSync(backups())
        .filter((n) => /^[\dT.Z-]+-[a-f0-9-]+\.json$/.test(n))
        .map((n) => n.slice(0, -5))
        .sort()
        .reverse()
    : []
export class Transaction {
  changes = new Map<string, Change>()
  conflicts: string[] = []
  fields: string[] = []
  get(file: string) {
    return this.changes.has(file) ? this.changes.get(file)!.after : read(file)
  }
  put(file: string, after: string | null, before = read(file)) {
    const original = this.changes.get(file)
    this.changes.set(file, { file, before: original ? original.before : before, after })
  }
  commit(dry = false, force = false) {
    const edits = [...this.changes.values()].filter((x) => x.before !== x.after)
    const report = {
      dryRun: dry,
      files: edits.map((x) => x.file),
      fields: this.fields,
      conflicts: this.conflicts,
      backup: '',
    }
    if (dry) return report
    if (this.conflicts.length && !force)
      throw Error(
        'Changes need review. Use --dry-run then --force to approve: ' + this.conflicts.join(', '),
      )
    if (!edits.length) return report
    const verify = (x: Change) => {
      if (read(x.file) !== x.before) throw Error('File changed during preview. Retry: ' + x.file)
    }
    edits.forEach(verify)
    report.backup = new Date().toISOString().replaceAll(':', '-') + '-' + randomUUID()
    atomic(
      join(backups(), report.backup + '.json'),
      JSON.stringify(edits.map(({ file, before, after }) => ({ file, before, expected: hash(after) }))),
    )
    const done: Change[] = []
    try {
      for (const x of edits) {
        verify(x)
        atomic(x.file, x.after)
        done.push(x)
      }
    } catch (err) {
      const failed: string[] = []
      for (const x of done.reverse())
        try {
          if (read(x.file) !== x.after) throw Error()
          atomic(x.file, x.before)
        } catch {
          failed.push(x.file)
        }
      if (failed.length)
        throw Error('Rollback incomplete. Restore ' + report.backup + ' for ' + failed.join(', '))
      throw err
    }
    return report
  }
}
export function restore(id: string, allowed: string[]) {
  if (!listBackups().includes(id)) throw Error('Unknown backup ID')
  const tx = new Transaction()
  let entries: Snapshot[]
  try {
    entries = JSON.parse(read(join(backups(), id + '.json'))!)
  } catch {
    throw Error('Invalid backup JSON')
  }
  if (
    !Array.isArray(entries) ||
    entries.some(
      (x) =>
        !x ||
        typeof x.file !== 'string' ||
        (x.before !== null && typeof x.before !== 'string') ||
        typeof x.expected !== 'string',
    )
  )
    throw Error('Invalid backup entries')
  for (const { file, before, expected } of entries) {
    if (!allowed.includes(file)) throw Error('Unexpected restore path: ' + file)
    const current = read(file)
    if (hash(current) !== expected) tx.conflicts.push(file)
    tx.put(file, before, current)
  }
  return tx
}
export type Key = (string | number)[]
export function documentValue(file: string, raw: string | null) {
  if (!file.endsWith('.toml')) return json(raw, file)
  try {
    return parseToml(raw || '')
  } catch {
    throw Error('Invalid TOML in ' + file)
  }
}
export function at(obj: any, path: Key) {
  for (const k of path) {
    if (!obj || !Object.hasOwn(obj, k)) return undefined
    obj = obj[k]
  }
  return obj
}

// Edit root assignments, provider fields or named tables. Parse the result again
// and reject any rewrite that would change a neighboring table or assignment.
function tomlEdit(raw: string, path: Key, value: any) {
  const tree = parseToml(raw) as any
  const lines = raw.split(/\r?\n/),
    eol = raw.includes('\r\n') ? '\r\n' : '\n'
  const headers = lines.map((l, i) => (l.trimStart().startsWith('[') ? i : -1)).filter((i) => i >= 0)
  const name = path.join('.')
  if (path.length === 1 || path.length === 3) {
    const table = path.slice(0, -1).join('.')
    const start = table ? headers.find((i) => lines[i].split('#')[0].trim() === '[' + table + ']') : -1
    if (start === undefined) throw Error('Cannot safely edit inline TOML table ' + table)
    const field = String(path.at(-1))
    const end = headers.find((i) => i > start) ?? lines.length
    const n = lines.findIndex(
      (l, i) => i > start && i < end && new RegExp('^\\s*' + field + '\\s*=').test(l),
    )
    const line = stringify({ [field]: value ?? '' }).trim()
    if (n >= 0) {
      const comment = lines[n].match(/(\s+#[^\r\n]*)$/)?.[1] || ''
      lines.splice(n, 1, ...(value === undefined ? [] : [line + comment]))
    } else if (value !== undefined) lines.splice(end, 0, line)
  } else {
    const start = headers.find((i) => lines[i].split('#')[0].trim() === '[' + name + ']')
    if (start !== undefined) {
      const end =
        headers.find((i) => i > start && !lines[i].trimStart().startsWith('[' + name + '.')) ??
        lines.length
      lines.splice(start, end - start)
    }
    if (value !== undefined)
      lines.push(
        '',
        '[' + name + ']',
        ...stringify(value)
          .trim()
          .split('\n')
          .map((l) => (l.startsWith('[') ? '[' + name + '.' + l.slice(1) : l)),
        '',
      )
  }
  let parent = tree
  for (const key of path.slice(0, -1)) parent = parent[key] ??= {}
  if (value === undefined) delete parent[path.at(-1)!]
  else parent[path.at(-1)!] = value
  const next = lines.join(eol)
  const check = parseToml(next) as any
  if (path.length === 2 && !Object.keys(parent).length && !check[path[0]]) delete tree[path[0]]
  if (!isDeepStrictEqual(structuredClone(tree), structuredClone(check)))
    throw Error('Cannot safely edit TOML field ' + name)
  return next
}
export function edit(file: string, raw: string | null, path: Key, value: unknown) {
  if (file.endsWith('.toml')) return tomlEdit(raw || '', path, value)
  const text = raw ?? '{}\n'
  const next = applyEdits(
    text,
    modify(text, path, value, {
      formattingOptions: { tabSize: 2, insertSpaces: true, eol: text.includes('\r\n') ? '\r\n' : '\n' },
    }),
  )
  json(next, file)
  return next
}
