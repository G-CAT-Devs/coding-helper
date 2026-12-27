import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load, key, check, base, rankModels, masked, clean } from '../dist/config.js'
import { Transaction, configPath, read, edit } from '../dist/storage.js'
import { mkdtempSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after } from 'node:test'
import { plan } from '../dist/service.js'
const h = mkdtempSync(join(tmpdir(), 'gcat-test-'))
process.env.GCAT_HELPER_HOME = h
delete process.env.GCAT_API_KEY
delete process.env.GCAT_KEY
after(() => rmSync(h, { recursive: true, force: true }))
const c = load().cfg
test('endpoint selection keeps overrides explicit', () => {
  assert.equal(base(c), 'https://ai.gcat.ir')
  assert.equal(base({ ...c, plan: 'api' }), 'https://api.gcat.ir')
  assert.equal(base({ ...c, baseUrlOverride: 'https://example.org/v1/' }), 'https://example.org')
  assert.throws(() => base({ ...c, baseUrlOverride: 'http://example.org' }))
})
test('masking, model priority and fallback', () => {
  assert.deepEqual(rankModels(['x:free', 'b', 'gcat-1', 'b']), ['gcat-1', 'b', 'x:free'])
  assert.equal(masked(c), 'Not set')
  assert.ok(!clean('Error sk-1234').includes('1234'))
})
test('catalogue and protocol checks distinguish real payloads from error pages', async () => {
  const cfg = { ...c, apiKey: 'private' }
  const call =
    (response, status = 200) =>
    async (url, params) => {
      assert.equal(params.headers.Authorization, 'Bearer private')
      assert.equal(params.redirect, 'manual')
      return new Response(JSON.stringify(response), { status })
    }
  for (const status of [401, 403, 429, 500])
    assert.equal((await check(cfg, undefined, call({}, status))).status, status)
  assert.equal((await check(cfg, undefined, call({ data: [] }))).ok, false)
  assert.equal(
    (
      await check(
        cfg,
        undefined,
        call({ data: [{ id: 'foo' }, { id: 'gcat-x' }, { id: 'sk-private' }] }),
      )
    ).ok,
    true,
  )
  assert.deepEqual(cfg.cache.models, ['gcat-x', 'foo'])
  assert.equal((await check(cfg, 'codex', call({ choices: [{}] }))).ok, false)
  assert.equal((await check(cfg, 'codex', call({ output: [{}] }))).ok, false)
  assert.equal((await check(cfg, 'claude', call({ content: [{ type: 'text', text: 'ok' }] }))).ok, true)
  assert.equal(
    (await check(cfg, 'opencode', call({ choices: [{ message: { content: 'ok' } }] }))).ok,
    true,
  )
})
test('environment key does not replace a saved key', () => {
  const cfg = { ...c, apiKey: 'stored' }
  process.env.GCAT_API_KEY = 'temporary'
  assert.equal(key(cfg), 'temporary')
  plan(cfg, null).commit()
  assert.equal(load().cfg.apiKey, 'stored')
  assert.ok(!read(configPath()).includes('temporary'))
  delete process.env.GCAT_API_KEY
})
test('invalid config is not silently discarded', () => {
  writeFileSync(configPath(), '{bad')
  assert.throws(load, /Invalid JSON/)
})
test('changed files invalidate a pending transaction', () => {
  const tx = new Transaction()
  const file = join(h, 'concurrent')
  tx.put(file, 'new')
  writeFileSync(file, 'theirs')
  assert.throws(() => tx.commit(false, true), /changed/)
  assert.equal(read(file), 'theirs')
})
test('a late write failure rolls back earlier files', () => {
  const tx = new Transaction()
  const file = join(h, 'first')
  writeFileSync(file, 'old')
  tx.put(file, 'changed')
  tx.put(join(file, 'invalid'), 'cannot be written', null)
  assert.throws(() => tx.commit())
  assert.equal(read(file), 'old')
})
test('malformed TOML is never rewritten', () => {
  assert.throws(() => edit('config.toml', '[invalid', ['model'], 'gcat'))
})
