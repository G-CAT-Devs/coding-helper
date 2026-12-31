import { readFileSync } from 'node:fs'
import { configPath, read, hash, json, Transaction, type Key } from './storage.js'
export const version: string = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
).version
export const ids = ['claude', 'codex', 'opencode', 'crush', 'droid'] as const
export type Id = (typeof ids)[number]
export const gateways = {
  current: 'https://ai.gcat.ir',
  api: 'https://api.gcat.ir',
  ir2: 'https://ir2.api.gcat.ir',
} as const
export type Gateway = keyof typeof gateways
export const gatewayIds = Object.keys(gateways) as Gateway[]
export function toolId(s: string): Id {
  if (s === 'factory-droid') return 'droid'
  if (!ids.includes(s as Id)) throw Error('Unknown tool: ' + s)
  return s as Id
}
export type Server =
  | { type: 'remote'; url: string; headers?: Record<string, string> }
  | { type: 'local'; command: string; args: string[]; env?: Record<string, string> }
export type Owner = { file: string; path: Key; old?: unknown; expected: string }
export type Cache = {
  base: string
  models: string[]
  date: string
  context?: Record<string, number>
  scope?: string
}
export type Config = {
  languageDefaultsVersion: number
  schema: number
  lang: 'en' | 'fa'
  render: 'native' | 'compat'
  plan: Gateway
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
  openCodeKeyHash?: string
  cache?: Cache
  catalogues?: Record<string, Cache>
  proofs?: Record<string, string>
  pickers?: Partial<Record<Id, string[]>>
  rows?: Partial<Record<Id, Record<string, string>>>
  files?: Record<string, { path: string; expected: string; original?: string | null }>
  rtl?: { path: string; expected: string; engine?: 'gcat'; addedReplies?: boolean }
  replies?: Id[]
}
export const envKey = () => process.env.GCAT_API_KEY || process.env.GCAT_KEY || ''
export const key = (c: Config) => envKey() || c.apiKey
export function setSavedKeyAccess(c: Config, id: 'claude' | 'opencode', save: boolean) {
  if (save && envKey()) throw Error('Environment keys cannot be persisted')
  if (save && !c.embedded.includes(id)) c.embedded.push(id)
  if (!save) c.embedded = c.embedded.filter((t) => t !== id)
}
export const masked = (c: Config) =>
  key(c) ? '•••••••• (' + (envKey() ? 'environment' : 'saved') + ')' : 'Not set'
export function clean(s: string, secret = '') {
  return (secret ? s.replaceAll(secret, '[hidden]') : s)
    .replace(/\bsk-[a-zA-Z0-9._-]+/gi, '[hidden]')
    .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '')
}
export function load() {
  const raw = read(configPath())
  const old = json(raw, configPath())
  const cfg: Config = {
    lang: 'fa',
    render: 'compat',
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
    languageDefaultsVersion: 1,
    schema: 1,
  }
  if (
    old.schema > 1 ||
    (old.languageDefaultsVersion !== undefined && old.languageDefaultsVersion !== 1) ||
    !['en', 'fa'].includes(cfg.lang) ||
    !['native', 'compat'].includes(cfg.render) ||
    [cfg.catalogues, cfg.proofs, cfg.pickers, cfg.rows, cfg.files].some(
      (v) => v !== undefined && (!v || typeof v !== 'object' || Array.isArray(v)),
    ) ||
    (cfg.replies !== undefined &&
      (!Array.isArray(cfg.replies) || cfg.replies.some((id) => !ids.includes(id)))) ||
    Object.entries(cfg.pickers ?? {}).some(
      ([id, models]) =>
        !ids.includes(id as Id) ||
        !Array.isArray(models) ||
        !models.length ||
        models.some((m) => validModel(m) !== m),
    ) ||
    !gatewayIds.includes(cfg.plan) ||
    ![cfg.tools, cfg.disabled, cfg.favorites, cfg.recent, cfg.embedded].every(Array.isArray) ||
    ![cfg.mcpServers, cfg.managed, cfg.overrides, cfg.serverOverrides].every(
      (o) => o && typeof o === 'object' && !Array.isArray(o),
    ) ||
    ![cfg.baseUrlOverride, cfg.model, cfg.smallModel].every((v) => typeof v === 'string') ||
    typeof cfg.apiKey !== 'string'
  )
    throw Error('Invalid or newer helper configuration')
  // Migrate in memory. Only a normal save transaction writes the marker.
  if (old.languageDefaultsVersion === undefined) {
    cfg.lang = 'fa'
    cfg.render = 'compat'
  }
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
export function endpointOptions(
  c: Config,
  flags: { plan?: Config['plan']; baseUrl?: string; clearBaseUrl?: boolean },
) {
  if (flags.baseUrl !== undefined && (flags.clearBaseUrl || !flags.baseUrl.trim()))
    throw Error('Specify one URL or use --clear-base-url')
  // A key intended for IR2 must not be sent to a forgotten custom host.
  if (
    flags.plan === 'ir2' &&
    !flags.clearBaseUrl &&
    !flags.baseUrl &&
    c.baseUrlOverride &&
    base(c) !== gateways.ir2
  )
    throw Error('Custom endpoint active. To switch to IR2, use --plan ir2 --clear-base-url.')
  if (flags.plan) c.plan = flags.plan
  if (flags.clearBaseUrl) c.baseUrlOverride = ''
  if (flags.baseUrl) c.baseUrlOverride = flags.baseUrl
  base(c)
}
export function base(c: Config) {
  const u = new URL(c.baseUrlOverride || gateways[c.plan])
  if (
    /[?#$\s\\]/.test(c.baseUrlOverride) ||
    [key(c), c.apiKey].some((k) => k && c.baseUrlOverride.includes(k)) ||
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

// Otherwise unsetting the environment variable would expose the previous
// gateway's saved credential to the new host.
export function checkSavedKey(c: Config, previousBase: string) {
  if (base(c) !== previousBase && envKey() && c.apiKey && c.apiKey !== envKey())
    throw Error('Unset GCAT_API_KEY and GCAT_KEY before switching a saved key to a different gateway.')
}

type ModelOptions = {
  model?: string
  smallModel?: string
  clearSmallModel?: boolean
  clearOverride?: string[]
  toolModel?: string[]
}
export function accountModels(c: Config, flags: ModelOptions) {
  if (flags.model) choose(c, flags.model)
  if (flags.clearSmallModel && flags.smallModel)
    throw Error('Choose --small-model or --clear-small-model')
  if (flags.smallModel) c.smallModel = validModel(flags.smallModel)
  if (flags.clearSmallModel) c.smallModel = ''
  const cleared = new Set(flags.clearOverride?.map(toolId))
  for (const id of cleared) delete c.overrides[id]
  for (const pair of flags.toolModel ?? []) {
    const [name, model, extra] = pair.split('=')
    if (!model || extra !== undefined) throw Error('Use --tool-model <tool>=<id>')
    const id = toolId(name)
    if (cleared.has(id)) throw Error('Cannot both set and clear the override for ' + id)
    choose(c, model, id)
  }
}
export const defaults = ['gcat-1-chiron', 'gcat-1-hera', 'gcat-1-clio']
export function validModel(s: string) {
  if (
    typeof s !== 'string' ||
    /(^|[/:])sk-/i.test(s) ||
    Object.hasOwn(Object.prototype, s) ||
    !/^[\w][\w./:@+-]{0,255}$/.test(s)
  )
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
export const scope = (c: Config) => hash(['gcat catalogue', base(c), key(c)])
export function activeCache(c: Config) {
  if (!key(c)) return
  const id = scope(c)
  const cache = c.cache?.scope === id ? c.cache : c.catalogues?.[id]
  if (cache?.scope === id && cache.base === base(c)) return cache
}
export function catalogue(c: Config) {
  return activeCache(c)?.models ?? defaults
}
export type ModelSlot = 'primary' | 'small' | Id
export function unavailableModels(c: Config, tools: readonly Id[], includeDefaults = false) {
  const models = activeCache(c)?.models ?? []
  const selected: [ModelSlot, string][] = []
  if ((includeDefaults && c.model) || tools.some((id) => !c.overrides[id]))
    selected.push(['primary', c.model || defaults[0]])
  if (
    c.smallModel &&
    (includeDefaults || tools.some((id) => ['claude', 'opencode', 'crush'].includes(id)))
  )
    selected.push(['small', c.smallModel])
  for (const id of new Set(tools)) {
    const override = c.overrides[id]
    if (override) selected.push([id, override])
  }
  return selected.filter(([, model]) => !models.includes(validModel(model)))
}
export function requireModels(c: Config, tools: readonly Id[], includeDefaults = false) {
  const missing = unavailableModels(c, tools, includeDefaults)
  if (!missing.length) return
  const hints = missing.map(([slot, model]) => {
    const fix =
      slot === 'primary'
        ? '--model <id>'
        : slot === 'small'
          ? '--small-model <id> or --clear-small-model'
          : '--tool-model ' + slot + '=<id> or --clear-override ' + slot
    return slot + ' (' + model + ') → ' + fix
  })
  throw Error(
    'Model unavailable at ' +
      base(c) +
      '/v1. List models on that endpoint, then retry auth with ' +
      hints.join(', '),
  )
}
export type Result = { ok: boolean; status: number; message: string }

export function denial(status: number, error: any) {
  // Do not display server text. Gateways can echo request headers and payloads.
  const code = [error?.code, error?.type]
    .filter((v) => typeof v === 'string')
    .join(' ')
    .toLowerCase()
  if (/quota|insufficient_(balance|credits)|credit_balance|billing_hard_limit/.test(code))
    return 'Quota or credit exhausted'
  if (/expired/.test(code)) return 'Credential expired'
  if (/model_not_found|unsupported_model|provider_not_configured/.test(code))
    return 'Model or provider unavailable'
  if (/rate_limit/.test(code)) return 'Rate limited'
  if (status === 401 || /authentication_error|invalid_api_key/.test(code))
    return 'Authentication rejected. Check key and model access.'
  if (status === 402) return 'Payment or credit required'
  if (status === 403 || /permission_error|access_denied/.test(code)) return 'Access denied'
  if (status === 404) return 'Route or model unavailable'
  if (status === 429) return 'Rate or quota limit'
  if (status >= 300 && status < 400) return 'Redirect refused'
  return 'Gateway rejected request'
}

async function streamingResult(response: Response) {
  const invalid = 'Expected a completed Responses event stream'
  if (!response.body || !/^text\/event-stream\b/i.test(response.headers.get('content-type') || ''))
    return invalid
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return invalid
      pending += decoder.decode(value, { stream: true })
      if (pending.length > 1024 * 1024) return invalid
      const events = pending.split(/\r?\n\r?\n/)
      pending = events.pop()!
      for (const event of events) {
        const data = event
          .split(/\r?\n/)
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trimStart())
          .join('\n')
        if (!data) continue
        if (data === '[DONE]') return invalid
        const item = JSON.parse(data)
        const r = item?.response
        if (
          item?.error ||
          r?.error ||
          ['error', 'response.failed', 'response.incomplete'].includes(item?.type)
        )
          return denial(response.status, item?.error || r?.error || item)
        if (item?.type === 'response.completed')
          return r?.status === 'completed' &&
            typeof r.id === 'string' &&
            r.id &&
            Array.isArray(r.output) &&
            r.output.some(
              (part: any) =>
                part?.type === 'message' &&
                Array.isArray(part.content) &&
                part.content.some(
                  (block: any) => block?.type === 'output_text' && typeof block.text === 'string',
                ),
            )
            ? ''
            : invalid
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

function discover(c: Config, host: string, data: any) {
  if (!Array.isArray(data?.data)) return 'Invalid model catalogue'
  const found: string[] = []
  const context: Record<string, number> = Object.create(null)
  for (const item of data.data) {
    // Only the public id is a routable identifier. Never promote provider or display names.
    if (item?.available === false || item?.enabled === false) continue
    let id: string
    try {
      id = validModel(item?.id)
    } catch {
      continue
    }
    if ([key(c), c.apiKey].some((k) => k && id.includes(k))) continue
    found.push(id)
    if (Number.isSafeInteger(item.context_length) && item.context_length > 0)
      context[id] = item.context_length
  }
  const models = rankModels(found)
  if (!models.length) return 'No usable models returned'
  const id = scope(c)
  const old = activeCache(c)
  const date =
    old && hash([old.models, old.context]) === hash([models, context])
      ? old.date
      : new Date().toISOString()
  c.cache = { base: host, models, date, context, scope: id }
  return ''
}
// Saving is explicit. Read-only discovery and cancelled previews never touch disk.
export function rememberCatalogue(c: Config, refresh = false) {
  if (!c.cache || c.cache.scope !== scope(c)) return
  if (refresh) c.cache.date = new Date().toISOString()
  ;(c.catalogues ??= {})[scope(c)] = c.cache
}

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
  const model = id ? validModel(modelFor(c, id)) : ''
  const payload =
    route === 'responses'
      ? { model, input: 'ping', max_output_tokens: 16, store: false, stream: true }
      : { model, messages: [{ role: 'user', content: 'ping' }], max_tokens: 1 }
  let status = 0
  const failure = (reason: string) => ({
    ok: false,
    status,
    message: route + (status ? ' HTTP ' + status : '') + ' · ' + reason,
  })
  try {
    const response = await fetcher(host + '/v1/' + route, {
      redirect: 'manual',
      signal: AbortSignal.timeout(id ? 60000 : 10000),
      headers: {
        Authorization: 'Bearer ' + key(c),
        'Content-Type': 'application/json',
        ...(id === 'claude' ? { 'anthropic-version': '2023-06-01' } : {}),
        ...(id === 'codex' ? { Accept: 'text/event-stream' } : {}),
      },
      ...(id ? { method: 'POST', body: JSON.stringify(payload) } : {}),
    })
    status = response.status
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as any
      return failure(denial(status, data?.error ?? data))
    }
    if (id === 'codex') {
      const problem = await streamingResult(response)
      if (problem) return failure(problem)
    } else {
      const data = (await response.json()) as any
      if (data?.error) return failure(denial(status, data.error))
      if (!id) {
        const problem = discover(c, host, data)
        if (problem) return failure(problem)
        return { ok: true, status, message: c.cache!.models.length + ' models available' }
      }
      const valid =
        id === 'claude'
          ? Array.isArray(data?.content) &&
            data.content.some((part: any) => part?.type === 'text' && typeof part.text === 'string')
          : Array.isArray(data?.choices) &&
            data.choices.some((choice: any) => typeof choice?.message?.content === 'string')
      if (!valid) return failure('Unexpected response')
    }
    return { ok: true, status, message: route + ' · ' + model + ' verified' }
  } catch (e) {
    return failure(
      e instanceof SyntaxError
        ? 'Invalid JSON response'
        : e instanceof Error && ['ENOTFOUND', 'EAI_AGAIN'].includes((e.cause as any)?.code)
          ? 'DNS lookup failed'
          : e instanceof Error && e.name === 'TimeoutError'
            ? 'Connection timed out'
            : 'Network or response error',
    )
  }
}
