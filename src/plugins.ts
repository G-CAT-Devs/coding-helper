import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { existsSync, cpSync, readFileSync } from 'node:fs'
import spawn from 'cross-spawn'
import { home } from './storage.js'
import { safeEnv, run } from './tools.js'
import { version } from './config.js'

const source = fileURLToPath(new URL('../marketplace/', import.meta.url))
const market = 'gcat-coding-plugins'
export const bundled: { name: string; description: string }[] = JSON.parse(
  readFileSync(join(source, '.claude-plugin', 'marketplace.json'), 'utf8'),
).plugins
export function claudeJson(args: string[]) {
  const r = spawn.sync('claude', ['plugin', ...args, '--json'], {
    encoding: 'utf8',
    timeout: 15000,
    maxBuffer: 16000000,
    env: safeEnv(),
  })
  if (r.status !== 0) throw Error('Claude plugin command unavailable. Install or update Claude Code.')
  return JSON.parse(r.stdout)
}
export type Plugin = { id: string; description: string; state: string }
export function plugins() {
  const data = claudeJson(['list', '--available'])
  const results = new Map<string, Plugin>()
  for (const b of bundled) {
    const id = b.name + '@' + market
    results.set(id, { id, description: b.description, state: 'Bundled' })
  }
  for (const p of [...data.available, ...data.installed]) {
    const id = p.id || p.pluginId || p.name + '@' + p.marketplace
    if (!/^[\w.-]+@[\w.-]+$/.test(id)) continue
    results.set(id, {
      id,
      description: p.description || results.get(id)?.description || '',
      state: p.enabled === undefined ? 'Available' : p.enabled ? 'Enabled' : 'Disabled',
    })
  }
  return [...results.values()]
}
export const actions = ['install', 'enable', 'disable', 'update', 'uninstall']
export function changePlugin(action: string, id: string, dry = false) {
  if (action === 'register') {
    if (!['official', 'gcat'].includes(id)) throw Error('Choose official or gcat')
    const local = id === 'gcat'
    const dir = join(home(), 'marketplaces', version)
    const name = local ? market : 'claude-plugins-official'
    if (!dry) {
      const existing = claudeJson(['marketplace', 'list']).find((x: any) => x.name === name)
      if (existing) {
        if (local && existing.installLocation !== dir)
          throw Error(
            'Review the existing G-CAT marketplace location with claude plugin marketplace list before replacing it.',
          )
        return 'Already registered'
      }
      if (local && !existsSync(dir)) cpSync(source, dir, { recursive: true })
      run('claude', ['plugin', 'marketplace', 'add', local ? dir : 'anthropics/claude-plugins-official'])
    }
    return 'Register ' + name
  }
  if (!actions.includes(action) || !/^[a-zA-Z0-9_][\w.-]*@[\w.-]+$/.test(id))
    throw Error('Expected plugin@marketplace')
  if (!dry) {
    if (action === 'install' && id.endsWith('@' + market)) changePlugin('register', 'gcat')
    run('claude', ['plugin', action, id])
  }
  return action + ' ' + id
}
