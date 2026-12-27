import { test, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  statSync,
  chmodSync,
  existsSync,
  mkdirSync,
  rmSync,
  readdirSync,
} from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { parse } from 'smol-toml'
import { ids, load, choose } from '../dist/config.js'
import { configPath, read, listBackups, documentValue } from '../dist/storage.js'
import { plan, backup } from '../dist/service.js'
import { paths, status, discovered, install, safeEnv } from '../dist/tools.js'
const root = mkdtempSync(join(tmpdir(), 'gcat-test-'))
after(() => rmSync(root, { recursive: true, force: true }))
let h, c
beforeEach(() => {
  h = mkdtempSync(join(root, 'fixture-'))
  for (const k of [
    'XDG_CONFIG_HOME',
    'CODEX_HOME',
    'CLAUDE_CONFIG_DIR',
    'OPENCODE_CONFIG',
    'OPENCODE_CONFIG_DIR',
    'CRUSH_GLOBAL_CONFIG',
    'GCAT_KEY',
  ])
    delete process.env[k]
  Object.assign(process.env, {
    HOME: h,
    USERPROFILE: h,
    GCAT_HELPER_HOME: join(h, 'helper'),
    LOCALAPPDATA: h,
    APPDATA: h,
    GCAT_API_KEY: 'ephemeral-secret',
  })
  assert.equal(homedir(), h)
  process.env.PATH = h
  c = load().cfg
  choose(c, 'gcat-1-chiron')
})
const put = (path, text) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}
const doc = (id) => documentValue(paths(id), read(paths(id)))
const cli = (...args) =>
  spawnSync(process.execPath, ['bin/gcat-helper.mjs', ...args], { encoding: 'utf8', timeout: 15000 })
test('dry runs for all adapters and initialization leave home unchanged', () => {
  assert.equal(plan(c, null, ids).commit(true).files.length, 6)
  for (const args of [
    ['--yes'],
    ['auth', '--plan', 'api'],
    ['install', 'codex'],
    ['mcp', 'add', 'x', '--command', 'abc'],
    ['plugins', 'register', 'gcat'],
    ['configure', 'claude'],
  ]) {
    const result = cli(...args, '--dry-run', '--json')
    assert.equal(result.status, 0, result.stderr)
    assert.equal(JSON.parse(result.stdout).dryRun, true)
  }
  assert.deepEqual(readdirSync(h), [])
})
test('five adapters, masked credentials, idempotency and undo', () => {
  const first = plan(c, null, ids).commit()
  const current = load()
  assert.deepEqual(current.cfg.tools, ids)
  for (const id of ids) {
    assert.ok(!read(paths(id)).includes('ephemeral-secret'))
    assert.equal(status(current.cfg, id), 'Configured', id)
  }
  assert.ok(!read(configPath()).includes('ephemeral-secret'))
  assert.equal(doc('claude').env.ANTHROPIC_BASE_URL, 'https://ai.gcat.ir')
  assert.equal(doc('opencode').providers.gcat.settings.baseURL, 'https://ai.gcat.ir/v1')
  assert.equal(doc('codex').model_providers.gcat.wire_api, 'responses')
  assert.equal(doc('droid').customModels.length, 1)
  assert.equal(doc('crush').providers.gcat.api_key, '$GCAT_API_KEY')
  assert.deepEqual(plan(current.cfg, current.raw, ids).commit().files, [])
  assert.equal(listBackups().length, 1)
  backup(first.backup).commit()
  for (const id of ids) assert.equal(read(paths(id)), null)
  assert.equal(read(configPath()), null)
})
test('TOML root overrides and JSONC unrelated settings survive removal', () => {
  put(paths('codex'), '# top\nmodel = "old"\n[other]\nvalue = 7\n')
  put(paths('claude'), '{"env":{"OTHER":"ok"}}')
  put(paths('opencode'), '{"provider":{"local":{}}, // preserve this\n "model":"local/foo"}')
  const tx = plan(c, null, ids)
  assert.throws(() => tx.commit(), /review/)
  tx.commit(false, true)
  assert.equal(doc('codex').model, 'gcat-1-chiron')
  assert.equal(doc('codex').other.value, 7)
  assert.ok(doc('opencode').provider.gcat)
  const current = load()
  plan(current.cfg, current.raw, ids, 'remove').commit()
  assert.equal(doc('codex').model, 'old')
  assert.equal(doc('codex').model_provider, undefined)
  assert.equal(doc('claude').env.OTHER, 'ok')
  assert.ok(read(paths('opencode')).includes('// preserve this'))
  assert.equal(doc('opencode').model, 'local/foo')
})
test('external changes require explicit conflict resolution', () => {
  plan(c, null, ['claude']).commit()
  const current = load()
  put(paths('claude'), '{"env":{"ANTHROPIC_MODEL":"custom"}}')
  assert.equal(status(current.cfg, 'claude'), 'Changed externally')
  assert.throws(() => plan(current.cfg, current.raw, ['claude'], 'remove').commit(), /review/)
  assert.equal(doc('claude').env.ANTHROPIC_MODEL, 'custom')
})
test('MCP registration, sync, disable and preservation on every adapter', () => {
  c.mcpServers = {
    stdio: { type: 'local', command: 'test', args: ['a b'], env: { NAME: 'value' } },
    remote: { type: 'remote', url: 'https://example.org', headers: { X: 'data' } },
  }
  put(paths('claude', true), '{"mcpServers":{"other":{"command":"abc"}}}')
  plan(c, null, ids, 'both').commit()
  for (const id of ids) assert.ok(discovered(id).includes('remote'), id)
  assert.deepEqual(doc('codex').mcp_servers.stdio.args, ['a b'])
  assert.equal(doc('codex').mcp_servers.stdio.env.NAME, 'value')
  const current = load()
  current.cfg.disabled = ['stdio', 'remote']
  plan(current.cfg, current.raw, ids, 'sync').commit()
  for (const id of ids) assert.deepEqual(discovered(id), id === 'claude' ? ['other'] : [], id)
})
test('migration removes legacy tokens without reinstating them on disconnect', () => {
  c.tools = ['claude', 'opencode']
  put(
    paths('claude'),
    JSON.stringify({
      env: {
        ANTHROPIC_AUTH_TOKEN: 'old-token',
        ANTHROPIC_BASE_URL: 'https://ai.gcat.ir',
        CUSTOM: 'keep',
      },
    }),
  )
  put(
    paths('opencode'),
    JSON.stringify({ provider: { gcat: { options: { apiKey: 'old-token' } } }, model: 'gcat/old' }),
  )
  const tx = plan(c, null, c.tools)
  assert.throws(() => tx.commit(), /review/)
  tx.commit(false, true)
  assert.ok(!read(configPath()).includes('old-token'))
  const current = load()
  plan(current.cfg, current.raw, c.tools, 'remove').commit()
  assert.deepEqual(doc('claude').env, { CUSTOM: 'keep' })
  assert.equal(doc('opencode').provider.gcat, undefined)
})
test('per-tool MCP enablement persists through a global sync', () => {
  c.mcpServers.example = { type: 'remote', url: 'https://example.org' }
  plan(c, null, ['claude', 'codex'], 'both').commit()
  const disabled = cli('mcp', 'disable', 'example', '--tool', 'claude')
  assert.equal(disabled.status, 0, disabled.stderr)
  assert.equal(cli('mcp', 'sync').status, 0)
  assert.deepEqual(discovered('claude'), [])
  assert.deepEqual(discovered('codex'), ['example'])
})
test('help, version, status and invalid flags', () => {
  assert.match(cli('--help').stdout, /Usage:/)
  assert.match(cli('-v').stdout, /1\.0/)
  assert.ok(!cli('status', '--json').stdout.includes('ephemeral-secret'))
  assert.notEqual(cli('configure', 'codex', '--wire-api', 'chat').status, 0)
})

test('provider-level JSONC, TOML and comments survive repeat configure and disconnect', () => {
  put(
    paths('codex'),
    '[model_providers.gcat]\n# retain tuning\nrequest_max_retries = 2\n[other]\nactive = true\n',
  )
  put(
    paths('opencode'),
    '{"providers":{"gcat":{"settings":{"timeout":7000}, "models":{"custom":{"name":"keep"}}}}}',
  )
  c.plan = 'api'
  const tools = ['codex', 'opencode', 'claude', 'crush', 'droid']
  const report = plan(c, null, tools).commit()
  const current = load()
  assert.deepEqual(plan(current.cfg, current.raw, tools).commit().files, [])
  for (const id of tools) assert.equal(status(current.cfg, id), 'Configured')
  const base = 'https://api.gcat.ir'
  assert.equal(doc('claude').env.ANTHROPIC_BASE_URL, base)
  assert.equal(doc('codex').model_providers.gcat.base_url, base + '/v1')
  assert.equal(doc('opencode').providers.gcat.settings.baseURL, base + '/v1')
  assert.equal(doc('crush').providers.gcat.base_url, base + '/v1')
  assert.equal(doc('droid').customModels[0].baseUrl, base + '/v1')
  assert.equal(doc('droid').customModels[0].apiKey, '$' + '{GCAT_API_KEY}')
  if (process.platform !== 'win32')
    for (const file of [...report.files, join(h, 'helper', 'backups', report.backup + '.json')])
      assert.equal(statSync(file).mode & 0o777, 0o600)
  plan(current.cfg, current.raw, tools, 'remove').commit()
  assert.ok(read(paths('codex')).includes('# retain tuning'))
  assert.equal(doc('codex').model_providers.gcat.request_max_retries, 2)
  assert.equal(doc('codex').model_providers.gcat.env_key, undefined)
  assert.deepEqual(doc('opencode').providers.gcat, {
    settings: { timeout: 7000 },
    models: { custom: { name: 'keep' } },
  })
})
test('absolute platform paths, spaces and explicit config files are honored', () => {
  const dir = join(h, 'my documents & settings')
  Object.assign(process.env, { CLAUDE_CONFIG_DIR: dir, CODEX_HOME: dir, XDG_CONFIG_HOME: dir })
  assert.equal(paths('claude'), join(dir, 'settings.json'))
  assert.equal(paths('codex'), join(dir, 'config.toml'))
  assert.equal(paths('crush'), join(dir, 'crush', 'crush.json'))
  assert.equal(paths('opencode'), join(dir, 'opencode', 'opencode.json'))
  assert.equal(paths('droid'), join(h, '.factory', 'settings.json'))
  process.env.OPENCODE_CONFIG = join(dir, 'my settings.jsonc')
  assert.equal(paths('opencode'), process.env.OPENCODE_CONFIG)
  c.baseUrlOverride = 'https://example.net/gateway/v1/'
  plan(c, null, ids).commit()
  assert.equal(doc('claude').env.ANTHROPIC_BASE_URL, 'https://example.net/gateway')
  assert.equal(doc('codex').model_providers.gcat.base_url, 'https://example.net/gateway/v1')
})
test('install skips an existing client without invoking it or npm', () => {
  put(join(h, process.platform === 'win32' ? 'codex.cmd' : 'codex'), '')
  if (process.platform !== 'win32') chmodSync(join(h, 'codex'), 0o700)
  install('codex')
  install('codex')
  assert.equal(safeEnv().GCAT_API_KEY, undefined)
})
test('unmanaged credentials never enter the helper ownership registry', () => {
  put(paths('claude'), '{"env":{"ANTHROPIC_AUTH_TOKEN":"unrelated-secret"}}')
  assert.throws(() => plan(c, null, ['claude']).commit(false, true), /Existing credential/)
  assert.equal(read(configPath()), null)
  assert.equal(doc('claude').env.ANTHROPIC_AUTH_TOKEN, 'unrelated-secret')
})

test('provider changes refuse to forward custom credentials or headers', () => {
  put(paths('claude'), '{"env":{"ANTHROPIC_API_KEY":"other-key"}}')
  put(paths('codex'), '[model_providers.gcat]\nhttp_headers = {Authorization="other-key"}\n')
  for (const id of ['claude', 'codex']) {
    assert.throws(() => plan(c, null, [id]).commit(false, true), /conflicting credentials/)
    assert.equal(read(configPath()), null)
    assert.ok(read(paths(id)).includes('other-key'))
  }
})
