import { preferenceFiles } from './preferences.js'
import { missing, requireVerified } from './compatibility.js'
import { rememberCatalogue, activeCache } from './config.js'
import { profilePath } from './managed.js'
import {
  requireModels,
  base,
  check,
  ids,
  key,
  masked,
  modelFor,
  envKey,
  save,
  type Config,
  type Id,
} from './config.js'
import { Transaction, restore, hash } from './storage.js'
import {
  allowed,
  configure,
  credentials,
  detect,
  discovered,
  labels,
  paths,
  status,
  sync,
} from './tools.js'

export function plan(
  c: Config,
  raw: string | null,
  tools: Id[] = [],
  operation: 'configure' | 'remove' | 'sync' | 'both' = 'configure',
  only?: string,
  verified = false,
) {
  const next = structuredClone(c)
  if (envKey() && operation !== 'sync') next.embedded = next.embedded.filter((t) => !tools.includes(t))
  const tx = new Transaction()
  if (tools.length && ['configure', 'both'].includes(operation) && !key(next))
    throw Error('API key required. Open Account or set GCAT_API_KEY.')
  if (verified) rememberCatalogue(next)
  for (const id of tools) {
    if (verified && (operation === 'configure' || operation === 'both')) {
      const models = requireVerified(next, id)
      if (!next.pickers?.[id] && next.tools.includes(id) && ['codex', 'droid', 'crush'].includes(id)) {
        configure(tx, next, id, true)
      }
      ;(next.pickers ??= {})[id] = models
    }
    if (operation !== 'sync') configure(tx, next, id, operation === 'remove')
    if (operation === 'sync' || operation === 'both') sync(tx, next, id, only)
  }
  if (next.openCodeKeyHash && next.openCodeKeyHash !== hash(next.apiKey))
    throw Error(
      'Include OpenCode in setup or change the saved key through Account to refresh its key file.',
    )
  return save(tx, next, raw)
}
export function verifiedPlan(
  c: Config,
  raw: string | null,
  tools: Id[],
  operation: 'configure' | 'both' = 'configure',
) {
  return plan(c, raw, tools, operation, undefined, true)
}
export function backup(id: string) {
  return restore(id, [...allowed(), ...preferenceFiles()])
}
export function summary(c: Config) {
  return {
    catalogueDate: activeCache(c)?.date,
    unverified: c.tools.filter((id) => missing(c, id).length),
    plan: c.plan,
    endpoint: base(c) + '/v1',
    key: masked(c),
    model: c.model || 'auto',
    smallModel: c.smallModel,
    tools: c.tools,
    overrides: c.overrides,
    mcp: Object.keys(c.mcpServers),
  }
}
export function inspect(c: Config, id: Id, refresh = false) {
  return {
    id,
    name: labels[id],
    version: detect(id, refresh) || 'Not installed',
    configuration: status(c, id),
    model: modelFor(c, id),
    path: id === 'codex' && c.pickers?.codex ? profilePath() : paths(id),
    credential:
      c.embedded.includes(id) && !envKey()
        ? id === 'opencode'
          ? 'Private helper key file'
          : 'Saved in tool'
        : id === 'opencode' && !process.env.GCAT_API_KEY
          ? 'Set GCAT_API_KEY or use gcat-helper launch opencode'
          : credentials[id],
  }
}
export async function doctor(c: Config, probe?: Id) {
  const result = await check(c)
  const tools = ids.map((id) => inspect(c, id, true))
  if (result.ok) {
    if (probe && !c.overrides[probe] && !c.model) throw Error('Select a listed probe model with --model')
    requireModels(c, probe ? [probe] : c.tools, !probe)
  }
  const inference = result.ok && probe ? await check(c, probe) : undefined
  const ok =
    result.ok &&
    (!probe || !!inference?.ok) &&
    tools.every(
      (t) =>
        !c.tools.includes(t.id) || (t.configuration === 'Configured' && t.version !== 'Not installed'),
    )
  return {
    ok,
    node: process.version,
    ...summary(c),
    gateway: result.message,
    inference: inference?.message || 'Not tested',
    inferenceOk: inference?.ok,
    details: tools,
  }
}
export function inventory(c: Config) {
  const found = ids.map((id) => {
    try {
      return { id, servers: discovered(id) }
    } catch {
      return { id, servers: [], error: 'Check configuration' }
    }
  })
  return {
    registry: Object.keys(c.mcpServers).map((name) => ({
      name,
      type: c.mcpServers[name].type,
      enabled: !c.disabled.includes(name),
    })),
    found,
  }
}
export function revoke(c: Config, raw: string | null) {
  const targets = c.tools.filter((id) => id === 'claude' || (id === 'opencode' && c.openCodeKeyHash))
  c.apiKey = ''
  c.embedded = []
  delete c.cache
  delete c.catalogues
  delete c.proofs
  return plan(c, raw, targets, 'remove')
}
