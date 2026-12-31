import { test, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { activeCache, check, ids, load, rememberCatalogue, base } from '../dist/config.js'
import { missing, compatibility, verify } from '../dist/compatibility.js'
import { start } from '../dist/ui.js'
import { frames } from '../scripts/stream-fixtures.mjs'
import { plan, verifiedPlan, backup } from '../dist/service.js'
import { documentValue, configPath, read } from '../dist/storage.js'
import { catalogPath, profilePath } from '../dist/managed.js'
import { paths, status } from '../dist/tools.js'
import { replies, rtl, pluginName } from '../dist/preferences.js'
import { searchKey, persian } from '../dist/screen.js'
import { localize } from '../dist/persian.js'

const root = mkdtempSync(join(tmpdir(), 'gcat profiles '))
after(() => rmSync(root, { recursive: true, force: true }))
const put = (file, body) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, body)
}
let home, c
const doc = (file) => documentValue(file, read(file))
const list = async (cfg, models = ['one', 'two', 'vendor/family/model:free', 'pending']) => {
  const r = await check(cfg, undefined, async () =>
    Response.json({ data: models.map((id) => ({ id })) }),
  )
  assert.equal(r.ok, true)
}
beforeEach(async () => {
  home = mkdtempSync(join(root, 'profile '))
  for (const k of [
    'GCAT_API_KEY',
    'GCAT_KEY',
    'OPENCODE_CONFIG',
    'OPENCODE_CONFIG_DIR',
    'CLAUDE_CONFIG_DIR',
    'CODEX_HOME',
    'CRUSH_GLOBAL_CONFIG',
    'XDG_CONFIG_HOME',
  ])
    delete process.env[k]
  Object.assign(process.env, {
    HOME: home,
    USERPROFILE: home,
    GCAT_HELPER_HOME: join(home, 'data'),
    PATH: home,
  })
  c = load().cfg
  c.apiKey = 'test-only-key'
  c.model = 'one'
  await list(c)
})
function stream(body) {
  return new Response(body, { headers: { 'content-type': 'text/event-stream' } })
}
async function prove(tool, model = 'one') {
  await verify(c, tool, model, true, async (url, init) => {
    const payload = JSON.parse(init.body)
    assert.equal(payload.stream, true)
    assert.equal(payload.model, model)
    assert.equal(init.redirect, 'manual')
    assert.ok(url.startsWith(base(c) + '/v1/'))
    assert.ok(!init.body.includes(c.apiKey))
    return stream(frames(tool))
  })
}
test('fresh Persian calibration, safe English escape, normalized search and errors', async () => {
  assert.equal(c.lang, 'fa')
  assert.equal(c.render, 'compat')
  const views = []
  const answers = ['en', 'go', 'ok', 'exit']
  await start('calibrate', {}, async (view) => {
    views.push(view)
    return answers.shift() ?? null
  })
  assert.equal(views[0].selected, 'compat')
  assert.equal(load().cfg.lang, 'en')
  assert.equal(searchKey('كي‌ت ۱۲٣'), searchKey('کیت 123'))
  assert.match(persian('فهرست 2026-12-31'), /2026-12-31/)
  assert.match(persian('اجرای Claude Code'), /Claude Code/)
  assert.match(persian('دستور npm install -g sample'), /npm install -g sample/)
  assert.match(persian('(محیطی)'), /^\(.+\)$/)
  for (const url of ['https://ir2.api.gcat.ir/v1', 'gcat-1/chiron:free', 'C:\\Users\\Example\\src']) {
    assert.ok(persian('مدل ' + url).includes(url))
  }
  assert.match(localize('models HTTP 429 · Rate limited'), /درخواست/)
  assert.match(localize('DNS lookup failed'), /DNS/)
})
test('skipping an unverified new tool never writes client settings or calls inference', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.method, undefined)
    return Response.json({ data: [{ id: 'one' }] })
  })
  const answers = ['api', 'temporary', 'main', 'one', 'claude', 'skip', 'go', 'ok', 'exit']
  await start('welcome', {}, async () => answers.shift() ?? null)
  assert.equal(answers.length, 0)
  assert.deepEqual(load().cfg.tools, [])
  assert.equal(read(paths('claude')), null)
  assert.ok(activeCache(load().cfg))
})
test('cache and individual proofs are isolated across credentials and gateway paths', async () => {
  await prove('crush')
  rememberCatalogue(c)
  assert.equal(compatibility(c, 'crush', 'one'), 'verified')
  assert.equal(compatibility(c, 'opencode', 'one'), 'unverified')
  c.apiKey = 'different'
  assert.equal(activeCache(c), undefined)
  await list(c, ['one'])
  rememberCatalogue(c)
  assert.equal(compatibility(c, 'crush', 'one'), 'unverified')
  c.apiKey = 'test-only-key'
  assert.equal(activeCache(c).models.length, 4)
  c.baseUrlOverride = 'https://ai.gcat.ir/private'
  assert.equal(activeCache(c), undefined)
})
for (const id of ids)
  test(id + ' requires consent, real stream termination and a valid tool call', async () => {
    let count = 0
    const send = async () => {
      count++
      return stream(frames(id))
    }
    await assert.rejects(verify(c, id, 'one', false, send), /credit/)
    await assert.rejects(verify(c, id, 'unknown', true, send), /listed/)
    assert.equal(count, 0)
    for (const body of [
      'data: {}\n\n',
      frames(id).replace('gcat_verify', 'wrong'),
      frames(id).slice(0, -5),
    ]) {
      await assert.rejects(
        verify(c, id, 'one', true, async () => stream(body)),
        /invalid/,
      )
    }
    await assert.rejects(
      verify(c, id, 'one', true, async () =>
        Response.json({ error: { message: c.apiKey, code: 'insufficient_quota' } }, { status: 429 }),
      ),
      /^Error: HTTP 429 · Quota or credit exhausted$/,
    )
    assert.deepEqual(missing(c, id), ['one'])
    await prove(id)
    assert.deepEqual(missing(c, id), [])
  })
test('JSON and stream denials surface the cause without leaking text, retrying or creating proof', async () => {
  for (const [tool, payload, reason] of [
    [
      'codex',
      { type: 'response.failed', response: { error: { code: 'insufficient_quota' } } },
      'Quota or credit exhausted',
    ],
    ['claude', { type: 'error', error: { type: 'rate_limit_error' } }, 'Rate limited'],
    ['crush', { error: { code: 'permission_error' } }, 'Access denied'],
    ['droid', { type: 'error', code: 'invalid_api_key' }, 'Authentication rejected'],
    ['opencode', { error: { code: 'token_expired' } }, 'Credential expired'],
  ]) {
    const data = { ...payload, message: c.apiKey }
    let requests = 0
    for (const response of [
      stream('event: error\ndata: ' + JSON.stringify(data) + '\n\n' + frames(tool)),
      Response.json(data),
    ]) {
      await assert.rejects(
        verify(c, tool, 'one', true, async () => {
          requests++
          return response
        }),
        (e) => {
          assert.ok(e.message.startsWith('HTTP 200 · ' + reason))
          assert.ok(!e.message.includes(c.apiKey))
          return true
        },
      )
    }
    assert.equal(requests, 2)
    assert.equal(compatibility(c, tool, 'one'), 'unverified')
  }
})
test('malformed calls cannot qualify a picker even when the stream terminates', async () => {
  for (const [tool, body] of [
    ['claude', frames('claude').replaceAll('"index":0', '"index":null')],
    ['codex', frames('codex').replace('"call_id":"c"', '"call_id":true')],
    ['opencode', frames('opencode').replace('"id":"tool1"', '"id":42')],
  ]) {
    await assert.rejects(
      verify(c, tool, 'one', true, async () => stream(body)),
      /invalid/,
    )
    assert.equal(compatibility(c, tool, 'one'), 'unverified')
  }
})
test('five verified selectors include every confirmed ID and preserve custom rows across refresh, disconnect and rollback', async () => {
  const untouched = 'model = "user"\n# preserve me\n'
  put(paths('codex'), untouched)
  put(
    paths('claude'),
    JSON.stringify({ modelPicker: { options: [{ model: 'user' }], replaceBuiltInOptions: true } }),
  )
  put(paths('opencode'), '{"providers":{"gcat":{"models":{"user":{"name":"My model"}}}}}')
  put(paths('crush'), '{"providers":{"gcat":{"models":[{"id":"user"}]}}}')
  put(paths('droid'), '{"customModels":[{"model":"user"}]}')
  assert.throws(() => verifiedPlan(c, null, ids), /No verification/)
  for (const id of ids) for (const m of ['one', 'two', 'vendor/family/model:free']) await prove(id, m)
  const initial = verifiedPlan(c, null, ids).commit()
  assert.equal(read(paths('codex')), untouched)
  assert.equal(doc(profilePath()).model_catalog_json, catalogPath())
  assert.deepEqual(
    doc(catalogPath()).models.map((x) => x.slug),
    ['one', 'two', 'vendor/family/model:free'],
  )
  assert.equal(doc(paths('claude')).modelPicker.replaceBuiltInOptions, true)
  assert.deepEqual(
    doc(paths('claude')).modelPicker.options.map((x) => x.model),
    ['user', 'one', 'two', 'vendor/family/model:free'],
  )
  assert.deepEqual(Object.keys(doc(paths('opencode')).providers.gcat.models), [
    'user',
    'one',
    'two',
    'vendor/family/model:free',
  ])
  assert.deepEqual(
    doc(paths('crush')).providers.gcat.models.map((x) => x.id),
    ['user', 'one', 'two', 'vendor/family/model:free'],
  )
  const rows = doc(paths('droid')).customModels
  assert.deepEqual(
    rows.map((x) => x.model),
    ['user', 'one', 'two', 'vendor/family/model:free'],
  )
  assert.match(rows[1].id, /^custom:gcat-/)
  let state = load()
  for (const id of ids) assert.equal(status(state.cfg, id), 'Configured', id)
  assert.deepEqual(verifiedPlan(state.cfg, state.raw, ids).commit().files, [])
  put(paths('droid'), JSON.stringify({ customModels: rows.reverse() }))
  await list(state.cfg, ['one', 'pending'])
  const change = verifiedPlan(state.cfg, state.raw, ids).commit()
  assert.deepEqual(
    doc(paths('droid')).customModels.map((x) => x.model),
    ['one', 'user'],
  )
  assert.deepEqual(Object.keys(doc(paths('opencode')).providers.gcat.models), ['user', 'one'])
  assert.deepEqual(
    doc(paths('crush')).providers.gcat.models.map((x) => x.id),
    ['user', 'one'],
  )
  backup(change.backup).commit()
  state = load()
  const removal = plan(state.cfg, state.raw, ids, 'remove').commit()
  assert.deepEqual(doc(paths('droid')).customModels, [{ model: 'user' }])
  assert.deepEqual(doc(paths('claude')).modelPicker.options, [{ model: 'user' }])
  assert.equal(read(profilePath()), null)
  backup(removal.backup).commit()
  backup(initial.backup).commit(false, true)
  assert.equal(read(configPath()), null)
  assert.equal(read(paths('codex')), untouched)
})
test('external edits block destructive actions even with force', async () => {
  await prove('droid')
  verifiedPlan(c, null, ['droid']).commit()
  const rows = doc(paths('droid')).customModels
  rows[0].baseUrl = 'https://changed.invalid'
  put(paths('droid'), JSON.stringify({ customModels: rows }))
  const state = load()
  assert.throws(
    () => plan(state.cfg, state.raw, ['droid'], 'remove').commit(false, true),
    /changed externally/,
  )
})
test('OpenCode RTL is opt-in, mutually exclusive, reversible and requires a built local package', () => {
  const file = paths('opencode')
  put(file, '{"providers":{},"plugins":["user"]}')
  const toggle = (on, local) => {
    const s = load()
    return rtl(s.cfg, s.raw, on, local).commit()
  }
  toggle(true)
  const plugin = doc(file).plugins[1]
  assert.equal(plugin.package, pluginName)
  assert.equal(plugin.options.isolateUserMessages, 'off')
  assert.equal(plugin.options.systemGuidance, false)
  assert.deepEqual(toggle(true).files, [])
  const dir = join(home, 'local plugin')
  put(join(dir, 'package.json'), '{"name":"opencode-rtl-fa"}')
  assert.throws(() => toggle(true, dir), /built/)
  for (const p of ['index.js', 'tui.js', 'dist/index.js', 'dist/tui.js', 'dist/server.js'])
    put(join(dir, p), '// fixture')
  toggle(true, dir)
  assert.equal(doc(file).plugins.length, 2)
  assert.equal(doc(file).plugins[1].package, dir)
  toggle(false)
  assert.deepEqual(doc(file).plugins, ['user'])
  put(file, '{"providers":{},"plugins":["opencode-rtl-fa"]}')
  assert.throws(() => toggle(true), /Existing RTL/)
})
test('reply preferences are independent, reversible and preserve personal files', async () => {
  const file = paths('opencode')
  put(file, '{"instructions":["user.md"]}')
  const personal = join(home, '.factory', 'AGENTS.md')
  put(personal, 'My guidance\n')
  await prove('codex')
  verifiedPlan(c, null, ['codex']).commit()
  const toggle = (id, on) => {
    const s = load()
    return replies(s.cfg, s.raw, id, on).commit()
  }
  for (const id of ids) {
    toggle(id, true)
    assert.deepEqual(toggle(id, true).files, [])
  }
  assert.match(read(profilePath()), /Iranian Persian/)
  assert.equal(doc(file).instructions.length, 2)
  assert.match(read(personal), /Iranian Persian/)
  put(personal, read(personal) + 'Extra\n')
  for (const id of ids) toggle(id, false)
  assert.equal(read(personal), 'My guidance\nExtra\n')
  assert.deepEqual(doc(file).instructions, ['user.md'])
  assert.equal(read(paths('codex')), null)
  assert.doesNotMatch(read(profilePath()), /Iranian Persian/)
})

test('new helper opens directly in Persian and English recovery stays in memory', async () => {
  const views = []
  await start('welcome', {}, async (v) => {
    views.push(v)
    return views.length === 1 ? 'session-en' : null
  })
  assert.equal(views.length, 2)
  assert.equal(views[0].title, 'اتصال')
  assert.ok(views[0].fa && views[0].compat && views[0].shortcuts)
  assert.equal(views[1].title, 'Connection')
  assert.equal(views[1].fa, false)
  assert.equal(load().raw, null)
})
test('pre-1.2 settings reset once without writing during reads or losing other settings', async () => {
  const { fingerprint, calibrated } = await import('../dist/terminal.js')
  const f = join(home, 'data', 'display.json')
  put(f, JSON.stringify({ [fingerprint(2)]: 'native' }))
  const raw = JSON.stringify({
    lang: 'en',
    render: 'native',
    plan: 'ir2',
    model: 'keep',
    apiKey: 'mock',
  })
  put(configPath(), raw)
  assert.equal(calibrated(), undefined)
  const { cfg } = load()
  assert.equal(cfg.lang, 'fa')
  assert.equal(cfg.render, 'compat')
  assert.equal(read(configPath()), raw)
  const choices = ['language', 'en', 'go', 'ok', 'exit']
  await start('home', {}, async (v) => choices.shift() ?? null)
  assert.equal(choices.length, 0)
  assert.equal(load().cfg.lang, 'en')
  assert.equal(doc(configPath()).languageDefaultsVersion, 1)
  assert.equal(load().cfg.plan, 'ir2')
  assert.equal(load().cfg.model, 'keep')
  assert.equal(load().cfg.apiKey, 'mock')
})
test('RC2 pending status prompts once and doctor screens provide English recovery', async () => {
  const { fingerprint, calibrated } = await import('../dist/terminal.js')
  put(join(home, 'data', 'display.json'), JSON.stringify({ [fingerprint(2)]: 'pending' }))
  const views = []
  await start('home', {}, async (v) => {
    views.push(v)
    return views.length === 1 ? 'compat' : 'exit'
  })
  assert.equal(views[0].sample, true)
  assert.equal(calibrated(), 'compat')
  const answers = ['fix', 'session-en', 'check', 'back', 'exit']
  const screens = []
  await start('home', {}, async (v) => {
    screens.push(v)
    return answers.shift() ?? null
  })
  assert.equal(screens[0].title, 'داشبورد')
  assert.equal(screens[1].title, 'متن را چطور می‌بینید؟')
  assert.equal(screens[2].title, 'What do you see?')
  assert.equal(load().cfg.lang, 'fa')
})
test('CLI language commands, dry run, overrides and native persistence', async () => {
  const { execFileSync } = await import('node:child_process')
  const lang = (...args) =>
    execFileSync(process.execPath, ['bin/gcat-helper.mjs', 'lang', ...args], { encoding: 'utf8' }).trim()
  lang('set', 'en', '--dry-run')
  assert.equal(load().raw, null)
  lang('render', 'native')
  assert.equal(load().cfg.render, 'native')
  lang('set', 'en')
  const answers = ['tools', 'exit']
  await start('home', { lang: 'fa' }, async (v) => {
    assert.ok(v.fa)
    return answers.shift() === 'tools' ? 'exit' : null
  })
  assert.equal(lang('show'), 'en')
  lang('set', 'fa')
  assert.equal(load().cfg.render, 'compat')
  lang('render', 'native')
  lang('reset')
  assert.equal(lang('show'), 'fa')
  assert.equal(load().cfg.render, 'compat')
})
