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
import { Transaction, restore } from './storage.js'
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
) {
  const next = structuredClone(c)
  if (envKey() && tools.includes('claude') && operation !== 'sync') next.embedded = []
  const tx = new Transaction()
  if (tools.length && ['configure', 'both'].includes(operation) && !key(next))
    throw Error('API key required. Open Account or set GCAT_API_KEY.')
  for (const id of tools) {
    if (operation !== 'sync') configure(tx, next, id, operation === 'remove')
    if (operation === 'sync' || operation === 'both') sync(tx, next, id, only)
  }
  return save(tx, next, raw)
}
export function backup(id: string) {
  return restore(id, allowed())
}
export function summary(c: Config) {
  return {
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
    path: paths(id),
    credential: c.embedded.includes(id) && !envKey() ? 'Saved in tool' : credentials[id],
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
export function revoke(c: Config) {
  c.apiKey = ''
  c.embedded = []
  delete c.cache
}
