import { dirname, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { save, type Config, type Id } from './config.js'
import { documentValue, edit, hash, home, read, Transaction } from './storage.js'
import { guidance, managedFile, profile } from './managed.js'
import { paths, detect } from './tools.js'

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
export const preferenceFiles = () =>
  ['claude', 'crush', 'droid', 'opencode'].map((id) => guide(id as Id))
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
  const active = c.replies?.includes(id) ?? false
  if (on === active) return tx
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
  return save(tx, c, raw)
}
export const pluginName = 'opencode-rtl@1.0.0'
export function rtl(cfg: Config, raw: string | null, on: boolean, local?: string) {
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
