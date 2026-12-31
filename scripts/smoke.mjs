import { frames } from './stream-fixtures.mjs'
// Run via npm run smoke. The only network dependency is the public npm registry.
import { mkdtempSync, readFileSync, rmSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import spawn from 'cross-spawn'

const root = mkdtempSync(join(tmpdir(), 'gcat artifact '))
const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'))
const candidate = resolve('g-cat-coding-helper-' + version + '.tgz')
const npm = (...args) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    encoding: 'utf8',
    timeout: 150000,
  })
const server = createServer((req, res) => {
  if (req.method === 'POST') {
    assert.equal(req.headers.authorization, 'Bearer fixture-only')
    const tool = {
      '/v1/messages': 'claude',
      '/v1/responses': 'codex',
      '/v1/chat/completions': 'opencode',
    }[req.url]
    assert.ok(tool)
    res.setHeader('content-type', 'text/event-stream')
    res.end(frames(tool))
    return
  }
  assert.equal(req.method, 'GET')
  assert.equal(req.url, '/v1/models')
  assert.equal(req.headers.authorization, 'Bearer fixture-only')
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({ data: [{ id: 'one' }, { id: 'two' }] }))
})
try {
  const packed = JSON.parse(npm('pack', '--json', '--ignore-scripts'))[0]
  assert.equal(resolve(packed.filename), candidate)
  for (const { path } of packed.files) {
    assert.match(
      path,
      /^(?:assets\/(?:LICENSE|windows\.ps1|DejaVuSansMono\.ttf)|bin\/gcat-helper\.mjs|dist\/[\w-]+\.js|marketplace\/.+\.(?:md|json)|package\.json|README(?:\.fa)?\.md|LICENSE|CHANGELOG\.md)$/,
    )
    assert.doesNotMatch(readFileSync(path, 'utf8'), /sk-[a-zA-Z0-9_-]{18,}/)
  }
  console.log(version, packed.files.length, 'files', packed.integrity)
  const fixtures = {
    '1.2.0-rc.2':
      'QAmQaaEyu0IKYzCHhljLrFqdNDt/2j/2vQdGeNRxRcERgV327fTX2HmRK8APhSQA/tiB52ReutrQsNfP/3Unlw==',
    '1.2.0-rc.1':
      'uQhdMeGPDep5NMRs2nGkRgC7RqaqEvP7lkWQ+F0I72jGgbTIohgwWqDuNcT0LL79kndeWUNX2ykDicZ/lWjf2Q==',
    '1.1.0': 'Tw0wlFHY60jZVNr/+37vWcCkensBPmt8/e6DDYQM/+VJ2drYkHMkM7F+T0ilpnlsMMbdRYPubRhbMKbQ1nNkkQ==',
    '1.0.3': 'UNnSvgDqh/SUBELzk+sFxtC4JewztU28Dfjp60Jc2cWDLR2VrCQfmNdzAgdS93pUWyBwuB5VqjBNgzdQJIgm6w==',
    '1.0.0': 'p30w72I9BNIbfv/zVKf4NTOtBDLsb9aT8wpcadR4pSE8/jCTUkTB+2p1DsNaUadJ3zlVMZ+vGfaaSi4EpAZ+qA==',
    '1.0.2': '9K2R4TL8roSzgfslWHdlvCqhM2ARP6D5eI+TkErpb7p/drJjR6DVCDVTK3VQ7+9MvNSEuRDlI/+S9wRyXNdhBA==',
  }
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  for (const upgrade of ['', ...Object.keys(fixtures)]) {
    const prefix = mkdtempSync(join(root, 'install '))
    const home = join(prefix, 'test user')
    const bin = join(prefix, 'node_modules', '.bin')
    const env = { ...process.env }
    for (const k in env)
      if (/^(path|GCAT_.*|NODE_OPTIONS|OPENCODE_.*|CLAUDE_CONFIG_DIR|CRUSH_GLOBAL_CONFIG)$/i.test(k))
        delete env[k]
    Object.assign(env, {
      PATH: dirname(process.execPath),
      HOME: home,
      USERPROFILE: home,
      GCAT_HELPER_HOME: join(home, 'helper'),
      CODEX_HOME: join(home, 'codex'),
      XDG_CONFIG_HOME: join(home, 'config'),
      GCAT_API_KEY: 'fixture-only',
    })
    const install = (file) =>
      npm(
        'install',
        '--prefix',
        prefix,
        '--no-save',
        '--prefer-offline',
        '--ignore-scripts',
        '--no-fund',
        '--no-audit',
        file,
      )
    async function cli(command, ...args) {
      const child = spawn(join(bin, command), args, { env, cwd: prefix })
      let output = ''
      for (const stream of [child.stdout, child.stderr])
        stream.on('data', (data) => {
          output += data
        })
      const [code] = await once(child, 'close')
      assert.ok(!output.includes('fixture-only'))
      assert.equal(code, 0, output)
      return output.trim()
    }
    const run = async (...args) => JSON.parse(await cli('gcat-helper', ...args, '--json'))
    if (!upgrade || ['1.1.0', '1.2.0-rc.1', '1.2.0-rc.2'].includes(upgrade)) {
      const oc = join(home, 'opencode mock')
      const meta = join(oc, 'node_modules', '@opencode', 'cli')
      mkdirSync(meta, { recursive: true })
      writeFileSync(join(meta, 'package.json'), '{"version":"2.7.0"}')
      writeFileSync(join(oc, process.platform === 'win32' ? 'opencode.cmd' : 'opencode'), '', {
        mode: 0o700,
      })
      env.PATH = oc + (process.platform === 'win32' ? ';' : ':') + env.PATH
    }
    const setup = () =>
      run('configure', 'codex', 'opencode', 'claude', 'crush', 'droid', '--base-url', url)
    const config = join(home, 'helper', 'config.json')
    const snapshot = () =>
      [
        config,
        join(home, 'codex', 'config.toml'),
        join(home, 'codex', 'gcat.config.toml'),
        join(home, 'helper', 'codex-models.json'),
        join(home, '.claude', 'settings.json'),
        join(home, 'config', 'opencode', 'opencode.json'),
        join(home, 'config', 'crush', 'crush.json'),
        join(home, '.factory', 'settings.json'),
      ].map((file) =>
        existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex') : null,
      )
    let previous
    if (upgrade) {
      previous = join(
        root,
        npm(
          'pack',
          name + '@' + upgrade,
          '--silent',
          '--ignore-scripts',
          '--pack-destination',
          root,
        ).trim(),
      )
      assert.equal(
        createHash('sha512').update(readFileSync(previous)).digest('base64'),
        fixtures[upgrade],
      )
      install(previous)
      assert.equal(await cli('gchelper', '--version'), upgrade)
      if (['1.1.0', '1.2.0-rc.1', '1.2.0-rc.2'].includes(upgrade)) {
        await run('auth', '--base-url', url)
        await run('rtl', 'enable', 'opencode', '--yes')
      } else await setup()
    }
    const oldFiles = snapshot()
    install(candidate)
    assert.equal(await run('lang', 'show'), 'fa')
    assert.deepEqual(snapshot(), oldFiles)
    if (!upgrade)
      assert.ok((await run('doctor', 'persian', '--dry-run')).checks.some((c) => c.id === 'font'))
    assert.match(await cli('gcat-helper', '--help'), /Usage:/)
    assert.equal(await cli('gchelper', '--version'), version)
    if (!upgrade || ['1.1.0', '1.2.0-rc.1', '1.2.0-rc.2'].includes(upgrade)) {
      const enable = () => run('persian', 'enable', 'opencode', '--yes')
      const first = await enable()
      assert.ok(first.backup)
      assert.deepEqual((await enable()).files, [])
      const info = await run('persian', 'doctor', 'opencode')
      assert.equal(info.state, 'configured')
      const main = join(info.plugin, 'tui.js')
      assert.equal((await import(pathToFileURL(main))).default.id, 'gcat.persian.cli')
      await run('backup', 'restore', first.backup, '--yes')
      assert.equal(existsSync(main), false)
      assert.deepEqual(snapshot(), oldFiles)
    }
    if (!upgrade) await run('auth', '--base-url', url)
    assert.equal((await run('status')).endpoint, url + '/v1')
    const verifications = []
    for (const tool of ['codex', 'opencode', 'claude', 'crush', 'droid']) {
      for (const model of tool === 'codex' ? ['one', 'two'] : ['one']) {
        const verified = await run(
          'models',
          'verify',
          '--tool',
          tool,
          '--model',
          model,
          '--allow-billable',
        )
        assert.equal(verified.verified, true)
        assert.ok(verified.backup)
        verifications.push(verified.backup)
      }
    }
    const first = await setup()
    assert.ok(first.backup)
    assert.equal((await run('models', '--offline')).models.length, 2)
    const before = readFileSync(config, 'utf8')
    assert.ok(!before.includes('fixture-only'))
    const ir2 = await run('status', '--plan', 'ir2', '--clear-base-url')
    assert.equal(ir2.endpoint, 'https://ir2.api.gcat.ir/v1')
    assert.equal(readFileSync(config, 'utf8'), before)
    const configured = snapshot()
    install(candidate)
    assert.equal(await run('lang', 'show'), 'fa')
    assert.deepEqual(snapshot(), configured)
    assert.deepEqual((await setup()).files, [])
    const change = await run('configure', 'codex', '--model', 'two')
    assert.ok(change.backup)
    assert.match(readFileSync(join(home, 'codex', 'gcat.config.toml'), 'utf8'), /model = "two"/)
    await run('backup', 'restore', change.backup, '--yes')
    assert.equal(readFileSync(config, 'utf8'), before)
    assert.match(readFileSync(join(home, 'codex', 'gcat.config.toml'), 'utf8'), /model = "one"/)
    await run('backup', 'restore', first.backup, '--yes')
    assert.ok(!existsSync(join(home, 'codex', 'gcat.config.toml')))
    if (upgrade) {
      // Old helpers cannot understand the new profile and ownership records.
      // Restore each transaction in reverse, then compare all files by digest.
      for (const backup of verifications.reverse()) await run('backup', 'restore', backup, '--yes')
      assert.deepEqual(snapshot(), oldFiles)
      install(previous)
      assert.equal((await run('status')).model, 'one')
      assert.equal(await cli('gchelper', '--version'), upgrade)
    } else {
      assert.deepEqual((await run('status')).tools, [])
    }
    console.log(
      upgrade
        ? 'v' + upgrade + ' upgrade, repeat and downgrade passed'
        : 'fresh install, repeat and restore passed',
    )
  }
} finally {
  server.close()
  rmSync(root, { recursive: true, force: true })
}
