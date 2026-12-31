import { frames } from '../scripts/stream-fixtures.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
test('CLI validates credentials and probes the selected protocol against a local gateway', async (t) => {
  const h = mkdtempSync(join(tmpdir(), 'helper gateway '))
  const urls = []
  const server = createServer((req, res) => {
    urls.push(req.url)
    res.setHeader('content-type', 'application/json')
    if (req.headers.authorization !== 'Bearer temporary-only') {
      res.writeHead(401)
      res.end('{}')
      return
    }
    if (req.url.endsWith('/v1/chat/completions')) {
      res.setHeader('content-type', 'text/event-stream')
      res.end(frames('opencode'))
      return
    }
    if (req.url === '/v1/responses') {
      let body = ''
      req.on('data', (chunk) => (body += chunk))
      req.on('end', () => {
        assert.equal(JSON.parse(body).stream, true)
        assert.equal(req.headers.accept, 'text/event-stream')
        res.setHeader('content-type', 'text/event-stream')
        res.write('event: response.completed\r\ndata: {"type":"response.comp')
        res.end(
          'leted","response":{"status":"completed","id":"r","output":[{"type":"message","content":[{"type":"output_text","text":"ok"}]}]}}\r\n\r\n',
        )
      })
      return
    }
    res.end(
      JSON.stringify({
        data: [
          { id: 'sample' },
          { id: 'gcat-test', context_length: 8192 },
          { id: 'denied', available: false },
        ],
      }),
    )
  })
  t.after(() => {
    server.close()
    rmSync(h, { recursive: true, force: true })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const env = {
    ...process.env,
    PATH: h,
    CODEX_HOME: join(h, 'codex home'),
    XDG_CONFIG_HOME: join(h, 'xdg'),
    OPENCODE_CONFIG: '',
    OPENCODE_CONFIG_DIR: '',
    CLAUDE_CONFIG_DIR: join(h, 'claude'),
    CRUSH_GLOBAL_CONFIG: join(h, 'crush'),
    HOME: h,
    USERPROFILE: h,
    GCAT_HELPER_HOME: h,
    GCAT_API_KEY: 'temporary-only',
    GCAT_KEY: '',
  }
  const cli = async (...args) => {
    const child = spawn(process.execPath, ['bin/gcat-helper.mjs', ...args, '--json'], { env })
    child.stdin.end(args.includes('--key-stdin') ? 'temporary-only\n' : '')
    let output = ''
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (chunk) => {
        output += chunk
      })
    const [code] = await once(child, 'close')
    assert.ok(!output.includes('temporary-only'))
    return { code, data: JSON.parse(output) }
  }
  const url = 'http://127.0.0.1:' + server.address().port
  assert.equal((await cli('auth', '--base-url', url)).code, 0)
  const saved = readFileSync(join(h, 'config.json'), 'utf8')
  for (const flag of ['--model', '--small-model']) {
    const bad = await cli('auth', '--base-url', url, flag, 'denied')
    assert.equal(bad.code, 1)
    assert.match(bad.data.error, /Model unavailable/)
    assert.equal(readFileSync(join(h, 'config.json'), 'utf8'), saved)
  }
  assert.ok(!saved.includes('temporary-only'))
  assert.equal(JSON.parse(saved).model, 'gcat-test')
  assert.deepEqual((await cli('models', '--search', 'gcat')).data, ['gcat-test'])
  assert.equal((await cli('doctor', '--tool', 'codex', '--probe')).code, 1)
  assert.equal((await cli('configure', 'codex', '--model', 'denied')).code, 1)
  assert.equal((await cli('configure', 'crush', '--small-model', 'unknown')).code, 1)
  assert.equal((await cli('models', '--details')).data[0].context_length, 8192)
  assert.equal((await cli('models', '--plan', 'api')).code, 0)
  assert.ok(urls.every((u) => u === '/v1/models'))
  assert.equal((await cli('doctor', '--tool', 'codex', '--probe', '--allow-billable')).data.ok, true)
  assert.equal(urls.at(-1), '/v1/responses')
  env.GCAT_API_KEY = 'other'
  assert.equal((await cli('models')).code, 1)
  assert.equal(readFileSync(join(h, 'config.json'), 'utf8'), saved)
  const file = join(h, 'opencode.key')
  const configure = (...flags) => cli('configure', 'opencode', ...flags)
  assert.match((await configure('--save-in-opencode')).data.error, /Environment keys/)
  assert.equal(existsSync(file), false)
  env.GCAT_API_KEY = ''
  assert.equal((await cli('auth', '--key-stdin')).code, 0)
  assert.match((await configure()).data.error, /No verification/)
  const args = ['models', 'verify', '--tool', 'opencode', '--model', 'gcat-test']
  const count = urls.length
  for (const command of [args, ['doctor', '--probe']]) {
    const wrong = await cli(...command, '--plan', 'api', '--allow-billable')
    assert.equal(wrong.code, 1)
    assert.match(wrong.data.error, /Custom endpoint active.*--clear-base-url/)
  }
  assert.equal((await cli('doctor', '--probe', '--dry-run')).data.endpoint, url)
  assert.equal((await cli(...args)).code, 1)
  assert.equal((await cli(...args, '--dry-run', '--allow-billable')).code, 0)
  assert.equal(urls.length, count)
  assert.equal((await cli(...args, '--allow-billable')).data.verified, true)
  assert.equal((await configure()).code, 0)
  assert.equal(
    (await cli('models', '--offline', '--tool', 'opencode')).data.models[0].compatibility,
    'verified',
  )
  assert.equal((await cli('models', 'sync')).code, 0)
  // With an existing, unverified client, aggregate sync must still refresh the
  // other pickers. Explicit sync and launch keep failing closed for that client.
  const config = join(h, 'config.json')
  const before = JSON.parse(readFileSync(config, 'utf8'))
  before.tools.push('droid')
  writeFileSync(config, JSON.stringify(before))
  const sync = await cli('models', 'sync')
  assert.equal(sync.code, 0)
  assert.match(sync.data.fields.join(' '), /Skipped droid.*gcat-test/)
  assert.equal(existsSync(join(h, '.factory', 'settings.json')), false)
  assert.equal((await cli('models', 'sync', '--tool', 'droid')).code, 1)
  assert.equal((await cli('launch', 'droid', '--refresh-models')).code, 1)
  assert.equal((await configure('--save-in-opencode', '--dry-run')).code, 0)
  assert.equal(existsSync(file), false)
  assert.equal((await configure('--save-in-opencode')).code, 0)
  assert.equal(readFileSync(file, 'utf8'), 'temporary-only')
  assert.deepEqual((await configure()).data.files, [])
  assert.equal((await configure('--no-save-in-opencode')).code, 0)
  assert.equal(existsSync(file), false)
  assert.equal((await configure('--save-in-opencode')).code, 0)
  assert.equal((await cli('auth', 'revoke')).code, 0)
  assert.equal(existsSync(file), false)
  const destination = url + '/other'
  const prepare = [...args, '--base-url', destination, '--allow-billable']
  const prior = urls.length
  assert.equal((await cli(...prepare)).code, 1)
  assert.equal(urls.length, prior)
  assert.equal((await cli(...prepare, '--key-stdin')).data.verified, true)
  assert.equal((await cli('status')).data.endpoint, url + '/v1')
  assert.ok(!readFileSync(join(h, 'config.json'), 'utf8').includes('temporary-only'))
  assert.equal(
    (await cli('models', '--offline', '--base-url', destination, '--key-stdin', '--tool', 'opencode'))
      .data.models[0].compatibility,
    'verified',
  )
})
