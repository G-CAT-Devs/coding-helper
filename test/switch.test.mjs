import { reviewed, protocol } from '../dist/compatibility.js'
import { profilePath, catalogPath } from '../dist/managed.js'
import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { load, ids, base, endpointOptions, check } from '../dist/config.js'
import { read, configPath, listBackups, documentValue } from '../dist/storage.js'
import { plan, backup } from '../dist/service.js'
import { openCodeKeyPath, paths, status } from '../dist/tools.js'
import { start } from '../dist/ui.js'

const root = mkdtempSync(join(tmpdir(), 'gateway migration '))
const ir2 = 'https://ir2.api.gcat.ir'
// Reviewed records for this mock transport only.
const records = ids.flatMap((tool) =>
  ['compatible', 'new-main'].map((model) => ({
    tool,
    protocol: protocol(tool),
    model,
    compatible: true,
    base: ir2,
    evidence: 'mock',
    date: 'test',
  })),
)
reviewed.push(...records)
const oldKey = 'old-test-credential'
const newKey = 'new-test-credential'
after(() => rmSync(root, { recursive: true, force: true }))
beforeEach(() => {
  const h = mkdtempSync(join(root, 'profile '))
  for (const name of [
    'GCAT_API_KEY',
    'GCAT_KEY',
    'OPENCODE_CONFIG',
    'OPENCODE_CONFIG_DIR',
    'CRUSH_GLOBAL_CONFIG',
    'CLAUDE_CONFIG_DIR',
    'CODEX_HOME',
    'XDG_CONFIG_HOME',
  ])
    delete process.env[name]
  Object.assign(process.env, { HOME: h, USERPROFILE: h, PATH: h, GCAT_HELPER_HOME: join(h, 'helper') })
})
const snapshot = () =>
  [configPath(), openCodeKeyPath(), profilePath(), catalogPath(), ...ids.map((id) => paths(id))].map(
    read,
  )
const doc = (id) => {
  const file = id === 'codex' ? profilePath() : paths(id)
  return documentValue(file, read(file))
}
function seed(tools = []) {
  const { cfg: c } = load()
  Object.assign(c, {
    lang: 'en',
    plan: 'api',
    model: 'old-main',
    smallModel: 'old-small',
    overrides: { claude: 'old-claude', codex: 'compatible' },
    apiKey: tools.length ? oldKey : '',
    embedded: tools.includes('opencode') ? ['opencode'] : [],
    cache: {
      base: 'https://api.gcat.ir',
      models: ['old-main', 'old-small', 'old-claude', 'compatible'],
      date: 'old',
    },
  })
  plan(c, null, tools).commit()
}

async function dashboard(t, answers, { entry = 'account', rejected = false, flags = {} } = {}) {
  const views = [],
    requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push([url, options.method || 'GET', options.headers.Authorization, options.redirect])
    if (rejected && requests.length === 1)
      return Response.json({ error: 'Invalid API key ' + newKey }, { status: 401 })
    return Response.json({
      data: [{ id: 'new-main' }, { id: 'compatible' }, { id: 'disabled', enabled: false }],
    })
  })
  await start(entry, flags, async (view) => {
    views.push(view)
    if (view.title === 'Dashboard') return 'exit'
    return answers.length ? answers.shift() : null
  })
  assert.ok(!JSON.stringify(views).includes(newKey))
  assert.ok(!JSON.stringify(views).includes(oldKey))
  assert.deepEqual(answers, [])
  return { views, requests }
}

test('Account switches from a missing key and incompatible defaults, including an inactive override', async (t) => {
  seed()
  const { views, requests } = await dashboard(t, [
    'endpoint',
    'ir2',
    newKey,
    'new-main',
    '!reset',
    '!reset',
    'go',
    'ok',
  ])
  assert.deepEqual(requests, [[ir2 + '/v1/models', 'GET', 'Bearer ' + newKey, 'manual']])
  assert.deepEqual(
    views[1].options.map((x) => x[0]),
    ['current', 'api', 'ir2', 'custom'],
  )
  assert.equal(views[2].input, 'secret')
  assert.match(views[2].body.join(' '), /ir2\.api\.gcat\.ir\/v1/)
  assert.match(views[3].title, /Primary/)
  assert.match(views[4].title, /Lightweight/)
  assert.match(views[5].title, /Claude Code/)
  assert.match(views[5].body.join(' '), /inactive/)
  assert.ok(!views[3].options.some(([id]) => id === 'disabled'))
  assert.match(views[6].body.join(' '), /api\.gcat\.ir\/v1 → https:\/\/ir2\.api\.gcat\.ir\/v1/)
  const c = load().cfg
  assert.equal(c.plan, 'ir2')
  assert.equal(base(c), ir2)
  assert.equal(c.apiKey, newKey)
  assert.equal(c.model, 'new-main')
  assert.equal(c.smallModel, '')
  assert.deepEqual(c.overrides, { codex: 'compatible' })
  assert.deepEqual(c.tools, [])
})

test('destination key rejection, escaping model selection and cancelling review preserve the entire profile', async (t) => {
  seed(ids)
  const before = snapshot(),
    backups = listBackups()
  const rejected = await dashboard(t, ['endpoint', 'ir2', newKey, 'back'], { rejected: true })
  assert.match(rejected.views[3].body.join(' '), /401/)
  assert.deepEqual(snapshot(), before)
  await dashboard(t, ['endpoint', 'ir2', newKey, 'new-main', null])
  assert.deepEqual(snapshot(), before)
  await dashboard(t, ['endpoint', 'ir2', newKey, 'new-main', 'compatible', '!reset', 'back'])
  assert.deepEqual(snapshot(), before)
  assert.deepEqual(listBackups(), backups)
})

test('retry stays on the selected destination after a rejected saved key', async (t) => {
  seed(['opencode'])
  const { requests } = await dashboard(
    t,
    ['endpoint', 'ir2', '', 'go', newKey, 'new-main', '!reset', '!reset', 'go', 'ok'],
    { rejected: true },
  )
  assert.deepEqual(
    requests,
    [oldKey, newKey].map((k) => [ir2 + '/v1/models', 'GET', 'Bearer ' + k, 'manual']),
  )
  assert.equal(base(load().cfg), ir2)
  assert.equal(read(openCodeKeyPath()), newKey)
})

test('the account transaction rotates the OpenCode key, updates five clients, then restores all files', async (t) => {
  seed(ids)
  const before = snapshot()
  const { views } = await dashboard(t, [
    'endpoint',
    'ir2',
    newKey,
    'new-main',
    'compatible',
    'new-main',
    'go',
    'ok',
  ])
  assert.match(views[6].body.join(' '), /OpenCode/)
  const c = load().cfg
  assert.equal(c.smallModel, 'compatible')
  assert.equal(c.overrides.claude, 'new-main')
  assert.equal(c.overrides.codex, 'compatible')
  for (const id of ids) assert.equal(status(c, id), 'Configured')
  assert.equal(doc('claude').env.ANTHROPIC_BASE_URL, ir2)
  assert.equal(doc('codex').model_providers.gcat.base_url, ir2 + '/v1')
  assert.equal(doc('opencode').providers.gcat.settings.baseURL, ir2 + '/v1')
  assert.equal(doc('crush').providers.gcat.base_url, ir2 + '/v1')
  assert.equal(doc('droid').customModels[0].baseUrl, ir2 + '/v1')
  assert.equal(read(openCodeKeyPath()), newKey)
  assert.ok(!read(paths('opencode')).includes(newKey))
  const id = listBackups()[0]
  const repeat = await dashboard(t, ['endpoint', 'ir2', '', 'ok'])
  assert.deepEqual(repeat.requests, [[ir2 + '/v1/models', 'GET', 'Bearer ' + newKey, 'manual']])
  assert.equal(listBackups()[0], id)
  backup(id).commit()
  assert.deepEqual(snapshot(), before)
})

test('first setup offers IR2 with no implicit legacy model and custom URL clearing requires confirmation', async (t) => {
  const result = await dashboard(
    t,
    ['session-en', 'ir2', newKey, 'main', 'new-main', 'codex', 'skip', 'go', 'ok', 'exit'],
    { entry: 'welcome' },
  )
  assert.equal(result.requests.length, 1)
  assert.equal(base(load().cfg), ir2)
  assert.equal(doc('codex').model, 'new-main')
  const { cfg, raw } = load()
  cfg.baseUrlOverride = 'https://custom.example/prefix/v1'
  plan(cfg, raw, ['codex']).commit()
  const cancelled = await dashboard(t, ['endpoint', 'ir2', 'back'])
  assert.equal(cancelled.requests.length, 0)
  assert.equal(base(load().cfg), 'https://custom.example/prefix')
})

test('IR2 keeps each client protocol and normalizes the version prefix exactly once', async () => {
  const { cfg } = load()
  cfg.apiKey = newKey
  endpointOptions(cfg, { plan: 'ir2' })
  for (const tool of ids) {
    const route = tool === 'codex' ? 'responses' : tool === 'claude' ? 'messages' : 'chat/completions'
    let actual
    await check(cfg, tool, async (url, opts) => {
      actual = [url, opts.method, opts.redirect, opts.headers.Authorization]
      return new Response(null, { status: 403 })
    })
    assert.deepEqual(actual, [ir2 + '/v1/' + route, 'POST', 'manual', 'Bearer ' + newKey])
  }
  endpointOptions(cfg, { baseUrl: ir2 + '/v1/' })
  assert.equal(base(cfg), ir2)
})

// Exercise the real parser and stdin with a fetch stub that rejects every
// destination except IR2. The child never contacts a live gateway.
function cli(args, input = '') {
  const script = `
    import { main } from './dist/cli.js'
    import {reviewed} from './dist/compatibility.js'
    reviewed.push(...${JSON.stringify(records)})
    globalThis.fetch = async (url, init) => {
      if (url !== 'https://ir2.api.gcat.ir/v1/models' || init.method || init.redirect !== 'manual')
        throw Error('Unexpected request')
      if (init.headers.Authorization !== 'Bearer new-test-credential')
        return Response.json({error: init.headers.Authorization}, {status:401})
      return Response.json({data:[{id:'new-main'},{id:'compatible'}]})
    }
    await main(process.argv.slice(1))
  `
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', script, '--', ...args, '--json'],
    { encoding: 'utf8', input, timeout: 30000 },
  )
  for (const secret of [oldKey, newKey]) assert.ok(!(stdout + stderr).includes(secret))
  assert.ok(status === 0 || status === 1)
  return { status, result: JSON.parse(status === 0 ? stdout : stderr) }
}

test('CLI lists IR2 without saving, reports all missing choices, and applies explicit corrections', () => {
  seed(ids)
  const before = snapshot()
  const options = ['--plan', 'ir2', '--key-stdin']
  const input = newKey + '\n'
  assert.deepEqual(cli(['models', ...options], input).result, ['new-main', 'compatible'])
  assert.match(cli(['auth', '--plan', 'ir2']).result.error, /401/)
  const failure = cli(['auth', ...options], input)
  assert.equal(failure.status, 1)
  for (const hint of ['--model', '--clear-small-model', '--clear-override claude'])
    assert.ok(failure.result.error.includes(hint))
  assert.deepEqual(snapshot(), before)
  const change = [
    'auth',
    ...options,
    '--model',
    'new-main',
    '--clear-small-model',
    '--clear-override',
    'claude',
    '--tool-model',
    'crush=compatible',
    '--tool-model',
    'droid=compatible',
  ]
  const preview = cli([...change, '--dry-run'], input).result
  assert.equal(preview.endpoint, ir2 + '/v1')
  assert.deepEqual(snapshot(), before)
  const run = cli(change, input)
  assert.equal(run.status, 0)
  assert.deepEqual(load().cfg.overrides, {
    codex: 'compatible',
    crush: 'compatible',
    droid: 'compatible',
  })
  assert.equal(load().cfg.smallModel, '')
  assert.equal(read(openCodeKeyPath()), newKey)
  assert.equal(cli(['status']).result.endpoint, ir2 + '/v1')
  assert.deepEqual(cli(['auth', '--plan', 'ir2']).result.files, [])
  backup(run.result.backup).commit()
  assert.deepEqual(snapshot(), before)
})

test('CLI protects custom destinations and environment credentials on an explicit switch', () => {
  const c = load().cfg
  c.apiKey = oldKey
  c.baseUrlOverride = 'https://private.example/v1'
  c.model = 'compatible'
  plan(c, null).commit()
  const before = snapshot()
  const change = ['auth', '--plan', 'ir2']
  assert.match(cli([...change, '--key-stdin'], newKey).result.error, /--clear-base-url/)
  change.push('--clear-base-url')
  process.env.GCAT_API_KEY = newKey
  assert.match(cli(change).result.error, /Unset GCAT_API_KEY/)
  assert.deepEqual(snapshot(), before)
  delete process.env.GCAT_API_KEY
  assert.equal(cli([...change, '--key-stdin'], newKey).status, 0)
  assert.equal(load().cfg.baseUrlOverride, '')
  assert.equal(load().cfg.model, 'compatible')
  assert.equal(base(load().cfg), ir2)
})

test('unattended auth rejects a missing key and invalid model flags without saving', () => {
  const change = ['auth', '--plan', 'ir2']
  assert.match(cli(change).result.error, /API key required/)
  assert.match(cli([...change, '--small-model', 'x', '--clear-small-model']).result.error, /Choose/)
  assert.match(
    cli([...change, '--tool-model', 'codex=x', '--clear-override', 'codex']).result.error,
    /both/,
  )
  assert.equal(read(configPath()), null)
  assert.deepEqual(listBackups(), [])
})
