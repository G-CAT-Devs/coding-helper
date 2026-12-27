import { test } from 'node:test'
import assert from 'node:assert/strict'
import { check, requireModels, endpointOptions, base } from '../dist/config.js'

delete process.env.GCAT_API_KEY
delete process.env.GCAT_KEY
const config = () => ({
  model: 'public-id',
  overrides: {},
  apiKey: 'private-token',
  plan: 'api',
  baseUrlOverride: '',
})
test('canonical discovery respects ID, availability and context metadata without guessing aliases', async () => {
  const c = config()
  const result = await check(c, undefined, async (url, init) => {
    assert.equal(url, 'https://api.gcat.ir/v1/models')
    assert.equal(init.headers.Authorization, 'Bearer private-token')
    assert.equal(init.redirect, 'manual')
    return Response.json({
      data: [
        { id: 'public-id', alias: 'other', context_length: 16384 },
        { id: 'disabled', available: false },
        { id: 'private-token' },
        { alias: 'display' },
        { id: 'org/name:latest', context_length: -1 },
      ],
    })
  })
  assert.ok(result.ok)
  assert.deepEqual(c.cache.models, ['public-id', 'org/name:latest'])
  assert.deepEqual({ ...c.cache.context }, { 'public-id': 16384 })
  requireModels(c, ['codex'])
  c.overrides.codex = 'other'
  assert.throws(() => requireModels(c, ['codex']), /unavailable/)
  endpointOptions(c, { baseUrl: 'https://example.com/prefix/v1/' })
  endpointOptions(c, { plan: 'current' })
  assert.equal(base(c), 'https://example.com/prefix')
  assert.throws(() => requireModels(c, ['claude']))
  endpointOptions(c, { clearBaseUrl: true })
  assert.equal(base(c), 'https://ai.gcat.ir')
  for (const baseUrl of [
    'http://example.org',
    'https://user:pass@example.org',
    'https://example.org/?key=x',
    'https://example.org/$(cmd)',
    'https://example.org/private-token',
  ])
    assert.throws(() => endpointOptions(c, { baseUrl }))
})
test('gateway denials and malformed responses cannot leak bodies or switch routes', async () => {
  for (const [status, code, message] of [
    [401, 'invalid_api_key', /Authentication/],
    [401, 'token_expired', /expired/],
    [402, 'payment_required', /Payment/],
    [403, 'forbidden', /denied/],
    [404, 'model_not_found', /Model/],
    [429, 'rate_limit_exceeded', /Rate limited/],
    [429, 'insufficient_quota', /exhausted/],
    [200, 'quota_exceeded', /exhausted/],
    [307, '', /Redirect/],
    [500, '', /rejected/],
  ]) {
    let count = 0
    const c = config()
    const r = await check(c, undefined, async () => {
      count++
      return Response.json({ error: { code, message: 'private-token' } }, { status })
    })
    assert.equal(count, 1)
    assert.equal(r.status, status)
    assert.equal(r.ok, false)
    assert.match(r.message, message)
    assert.doesNotMatch(r.message, /private-token/)
    assert.equal(c.cache, undefined)
  }
  for (const body of [
    'invalid private-token',
    '{}',
    '{"data":false}',
    '{"data":[]}',
    '{"data":[{"id":"bad id"}]}',
  ]) {
    const r = await check(config(), undefined, async () => new Response(body))
    assert.equal(r.ok, false)
    assert.equal(r.status, 200)
    assert.doesNotMatch(r.message, /private-token/)
  }
})
test('Messages and Chat use distinct paths and reject misleading payload shapes', async () => {
  for (const id of ['claude', 'opencode', 'crush', 'droid']) {
    const claude = id === 'claude'
    const r = await check(config(), id, async (url, init) => {
      assert.equal(url, 'https://api.gcat.ir/v1/' + (claude ? 'messages' : 'chat/completions'))
      assert.equal(init.headers['anthropic-version'], claude ? '2023-06-01' : undefined)
      assert.equal(init.method, 'POST')
      assert.equal(JSON.parse(init.body).model, 'public-id')
      return Response.json(
        claude
          ? { content: [{ type: 'text', text: 'ok' }] }
          : { choices: [{ message: { content: 'ok' } }] },
      )
    })
    assert.ok(r.ok)
    assert.equal(
      (await check(config(), id, async () => Response.json({ content: 'error', choices: 'error' }))).ok,
      false,
    )
  }
})
test('Codex rejects truncated, failed, incomplete, malformed and Chat streams', async () => {
  for (const item of [
    { type: 'response.completed', response: { status: 'completed', id: 'r', output: [{}] } },
    { type: 'response.created' },
    { type: 'response.failed' },
    { type: 'error', code: 'rate_limit_exceeded' },
    { type: 'response.incomplete' },
    { type: 'response.completed', response: { status: 'failed', output: [{}] } },
    { choices: [{}] },
    'invalid',
    '[DONE]',
  ]) {
    const r = await check(
      config(),
      'codex',
      async () =>
        new Response('data: ' + (typeof item === 'string' ? item : JSON.stringify(item)) + '\n\n', {
          headers: { 'content-type': 'text/event-stream' },
        }),
    )
    assert.equal(r.ok, false)
  }
})
