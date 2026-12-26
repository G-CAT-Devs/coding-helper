import { readFileSync } from 'node:fs'
import { configPath, read, hash, json, Transaction, type Key } from './storage.js'
export const version: string = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
).version
export const ids = ['claude', 'codex', 'opencode', 'crush', 'droid'] as const
export type Id = (typeof ids)[number]
export function toolId(s: string): Id {
  if (s === 'factory-droid') return 'droid'
  if (!ids.includes(s as Id)) throw Error('Unknown tool: ' + s)
  return s as Id
}
export type Server =
  | { type: 'remote'; url: string; headers?: Record<string, string> }
  | { type: 'local'; command: string; args: string[]; env?: Record<string, string> }
export type Owner = { file: string; path: Key; old?: unknown; expected: string }
export type Config = {
  schema: number
  lang: 'en' | 'fa'
  render: 'native' | 'compat'
  plan: 'api' | 'current'
  baseUrlOverride: string
  apiKey: string
  model: string
  smallModel: string
  tools: Id[]
  overrides: Partial<Record<Id, string>>
  favorites: string[]
  recent: string[]
  mcpServers: Record<string, Server>
  disabled: string[]
  serverOverrides: Partial<Record<Id, Record<string, boolean>>>
  managed: Record<string, Owner>
  embedded: Id[]
  cache?: { base: string; models: string[]; date: string }
}
export const envKey = () => process.env.GCAT_API_KEY || process.env.GCAT_KEY || ''
export const key = (c: Config) => envKey() || c.apiKey
export const masked = (c: Config) =>
  key(c) ? '•••••••• (' + (envKey() ? 'environment' : 'saved') + ')' : 'Not set'
export function clean(s: string, secret = '') {
  return (secret ? s.replaceAll(secret, '[hidden]') : s)
    .replace(/sk-[a-zA-Z0-9._-]+/g, '[hidden]')
    .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '')
}
export function load() {
  const raw = read(configPath())
  const old = json(raw, configPath())
  const cfg: Config = {
    lang: 'en',
    render: 'native',
    plan: 'current',
    apiKey: '',
    baseUrlOverride: '',
    model: '',
    smallModel: '',
    tools: [],
    overrides: {},
    favorites: [],
    recent: [],
    mcpServers: {},
    disabled: [],
    serverOverrides: {},
    managed: {},
    embedded: [],
    ...old,
    schema: 1,
  }
  if (
    old.schema > 1 ||
    !['current', 'api'].includes(cfg.plan) ||
    ![cfg.tools, cfg.disabled, cfg.favorites, cfg.recent, cfg.embedded].every(Array.isArray) ||
    !cfg.mcpServers ||
    !cfg.managed ||
    typeof cfg.apiKey !== 'string'
  )
    throw Error('Invalid or newer helper configuration')
  cfg.tools = cfg.tools.map(toolId)
  for (const name of Object.keys(cfg.mcpServers)) serverName(name)
  return { cfg, raw }
}
export function save(tx: Transaction, c: Config, raw: string | null) {
  tx.put(configPath(), JSON.stringify(c, null, 2) + '\n', raw)
  return tx
}
export function serverName(s: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(s) || Object.hasOwn(Object.prototype, s) || s === 'prototype')
    throw Error('Use letters, numbers, underscores or dashes in server names')
  return s
}
export function enabled(c: Config, name: string, id?: Id) {
  return (id && c.serverOverrides[id]?.[name]) ?? !c.disabled.includes(name)
}
export function setEnabled(c: Config, name: string, on: boolean, id?: Id) {
  serverName(name)
  if (id) {
    const overrides = (c.serverOverrides[id] ??= {})
    overrides[name] = on
    return
  }
  for (const tool of ids) delete c.serverOverrides[tool]?.[name]
  c.disabled = c.disabled.filter((n) => n !== name)
  if (!on) c.disabled.push(name)
}
export function base(c: Config) {
  const u = new URL(
    c.baseUrlOverride || (c.plan === 'api' ? 'https://api.gcat.ir' : 'https://ai.gcat.ir'),
  )
  if (
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !(
      u.protocol === 'https:' ||
      (u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname))
    )
  )
    throw Error('Use HTTPS or local HTTP without credentials or query parameters')
  return u.href.replace(/\/+$/, '').replace(/\/v1$/, '')
}
export const defaults = ['gcat-1-chiron', 'gcat-1-hera', 'gcat-1-clio']
export function validModel(s: string) {
  if (typeof s !== 'string' || !/^[\w][\w./:@+-]{0,255}$/.test(s))
    throw Error('Invalid model identifier')
  return s
}
export function rankModels(models: string[]) {
  const score = (m: string) => (m.startsWith('gcat-') ? 0 : m.includes(':free') ? 2 : 1)
  return [...new Set(models)].sort((a, b) => score(a) - score(b))
}
export function choose(c: Config, m: string, id?: Id) {
  validModel(m)
  if (id) c.overrides[id] = m
  else c.model = m
  c.recent = [m, ...c.recent.filter((x) => x !== m)].slice(0, 8)
}
export const modelFor = (c: Config, id: Id) => c.overrides[id] || c.model || defaults[0]
export function catalogue(c: Config) {
  return c.cache?.base === base(c) ? c.cache.models : defaults
}
export type Result = { ok: boolean; status: number; message: string }
export async function check(c: Config, id?: Id, fetcher = fetch): Promise<Result> {
  const host = base(c)
  if (!key(c)) return { ok: false, status: 0, message: 'API key required' }
  const route = !id
    ? 'models'
    : id === 'codex'
      ? 'responses'
      : id === 'claude'
        ? 'messages'
        : 'chat/completions'
  const model = id ? modelFor(c, id) : ''
  const payload =
    route === 'responses'
      ? { model, input: 'ping', max_output_tokens: 16, store: false }
      : { model, messages: [{ role: 'user', content: 'ping' }], max_tokens: 1 }
  try {
    const response = await fetcher(host + '/v1/' + route, {
      redirect: 'manual',
      signal: AbortSignal.timeout(id ? 60000 : 10000),
      headers: {
        Authorization: 'Bearer ' + key(c),
        'Content-Type': 'application/json',
        ...(id === 'claude' ? { 'anthropic-version': '2023-06-01' } : {}),
      },
      ...(id ? { method: 'POST', body: JSON.stringify(payload) } : {}),
    })
    const status = response.status
    if (!response.ok)
      return {
        ok: false,
        status,
        message:
          route +
          ' HTTP ' +
          status +
          ' · ' +
          (status === 401
            ? id
              ? 'Inference rejected. Check model access and gateway key synchronization.'
              : 'Key rejected'
            : status === 403
              ? 'Access denied'
              : status === 429
                ? 'Rate or credit limit'
                : status === 404
                  ? 'Route or model unavailable'
                  : status < 400
                    ? 'Redirect refused'
                    : 'Service error'),
      }
    const data = (await response.json()) as any
    if (id) {
      const ok = !!(route === 'responses'
        ? Array.isArray(data.output) && data.output.length > 0 && data.status !== 'failed' && !data.error
        : route === 'messages'
          ? data.content?.length
          : data.choices?.length)
      return { status, ok, message: route + ' · ' + model + (ok ? ' verified' : ' unexpected response') }
    }
    if (!Array.isArray(data?.data)) throw Error()
    const models = rankModels(
      data.data
        .map((x: any) => x?.id)
        .filter(
          (m: unknown) =>
            typeof m === 'string' &&
            /^[\w][\w./:@+-]{0,255}$/.test(m) &&
            !m.includes(key(c)) &&
            !m.startsWith('sk-'),
        ),
    )
    if (!models.length) return { ok: false, status, message: 'No models returned' }
    if (c.cache?.base !== host || hash(c.cache.models) !== hash(models))
      c.cache = { base: host, models, date: new Date().toISOString() }
    return { ok: true, status, message: models.length + ' models available' }
  } catch (e) {
    return {
      ok: false,
      status: 0,
      message:
        e instanceof SyntaxError
          ? 'Invalid JSON response'
          : e instanceof Error && e.name === 'TimeoutError'
            ? 'Connection timed out'
            : 'Network or catalogue error',
    }
  }
}
