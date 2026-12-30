import { render } from 'ink'
import { Screen, persian, type View, type Choice } from './screen.js'
import {
  load,
  key,
  envKey,
  setSavedKeyAccess,
  ids,
  toolId,
  base,
  choose,
  validModel,
  serverName,
  enabled,
  setEnabled,
  check,
  clean,
  masked,
  catalogue,
  gateways,
  gatewayIds,
  endpointOptions,
  accountModels,
  checkSavedKey,
  unavailableModels,
  requireModels,
  modelFor,
  type Gateway,
  type Id,
} from './config.js'
import {
  install,
  launch,
  packages,
  validateServer,
  labels,
  detect,
  status,
  credentials,
  paths,
  openCodeKeyPath,
} from './tools.js'
import { plan, backup, doctor, inspect, inventory, revoke } from './service.js'
import { listBackups, Transaction } from './storage.js'
import { plugins, changePlugin } from './plugins.js'

const cancel = Symbol('back')
export async function start(
  entry: string,
  flags: Record<string, any>,
  interact?: (view: View) => Promise<string | null>,
) {
  let { cfg: c, raw } = load()
  let original = structuredClone(c)
  const switching = () => base(c) !== base(original)
  if (flags.lang) c.lang = flags.lang
  endpointOptions(c, flags)
  if (entry === 'key' || entry === 'welcome') accountModels(c, flags)
  if (entry === 'key' && flags.saveInClaude) setSavedKeyAccess(c, 'claude', true)
  let app: ReturnType<typeof render> | undefined
  let seq = 0,
    live = '',
    quit = false,
    probed = '',
    verified = ''
  function connection() {
    if (verified !== base(c) + key(c)) return t('Connection untested', 'اتصال بررسی نشده')
    return [live, probed || t('Inference untested', 'تولید متن بررسی نشده')].filter(Boolean).join(' · ')
  }
  const t = (en: string, fa: string) =>
    c.lang === 'fa' ? (c.render === 'compat' ? persian(fa) : fa) : en
  const paint = (v: View, done: (s: string | null) => void) => {
    const element = <Screen key={++seq} view={{ ...v, fa: c.lang === 'fa' }} done={done} />
    if (app) app.rerender(element)
    else app = render(element, { exitOnCtrlC: true })
  }
  function close() {
    if (app) {
      app.clear()
      app.unmount()
      app = undefined
    }
  }
  async function ask(v: View) {
    if (interact) {
      const answer = await interact(v)
      if (answer === null) throw cancel
      return answer
    }
    return new Promise<string>((resolve, reject) => {
      paint(v, (result) => (result === null ? reject(cancel) : resolve(result)))
    })
  }
  const selections = new Map<string, string>()
  async function menu(
    title: string,
    options: Choice[],
    body: string[] = [],
    search = false,
    initial?: string,
  ) {
    // Confirmation screens must always start on Cancel, including after a retry.
    const remember = options[0]?.[0] !== 'back'
    const selected = remember ? (initial ?? selections.get(title)) : undefined
    const result = await ask({ title, options, body, search, selected })
    if (remember) selections.set(title, result)
    return result
  }
  const input = (title: string, body: string[] = [], secret = false, initial = '') =>
    ask({ title, input: secret ? 'secret' : 'text', body, initial })
  const notice = async (title: string, body: string[], error = false) => {
    await ask({ title, body, error, options: [['ok', t('Continue', 'ادامه')]] })
  }
  async function confirm(title: string, body: string[], label = t('Confirm', 'تأیید')) {
    if (
      (await menu(
        title,
        [
          ['back', t('Cancel', 'لغو')],
          ['go', label],
        ],
        body,
      )) !== 'go'
    )
      throw cancel
  }
  async function busy<T>(title: string, fn: () => T | Promise<T>) {
    if (interact) return fn()
    paint({ title, busy: true }, () => {})
    await new Promise((resolve) => setTimeout(resolve, 55))
    return fn()
  }
  async function external(fn: () => void) {
    if (flags.dryRun) {
      await notice('Dry run', ['No command executed'])
      return
    }
    close()
    fn()
  }
  function reload() {
    const current = load()
    raw = current.raw
    c = current.cfg
    original = structuredClone(c)
    if (flags.lang) c.lang = flags.lang
  }
  function accountPreview() {
    const changes = [
      base(original) + '/v1 → ' + base(c) + '/v1',
      masked(c) + (c.apiKey !== original.apiKey ? t(' · new key', ' · کلید جدید') : ''),
      t('Primary', 'اصلی') + ' · ' + c.model,
      t('Lightweight', 'سبک') + ' · ' + (c.smallModel || '—'),
    ]
    for (const id of ids)
      if (original.overrides[id] !== c.overrides[id])
        changes.push(labels[id] + ' · ' + (c.overrides[id] || t('Use primary', 'مدل اصلی')))
    return changes
  }
  async function apply(tx: Transaction, title = t('Review changes', 'بررسی تغییرات'), account = false) {
    const r = tx.commit(true)
    const body = [
      ...(account ? accountPreview() : []),
      ...(r.fields.length && title.indexOf('Restore') !== 0
        ? [
            ...(account ? [] : [base(c)]),
            ...ids
              .filter((id) => r.fields.some((x) => x.startsWith(labels[id] + ' ')))
              .map(
                (id) =>
                  labels[id] +
                  ' · ' +
                  modelFor(c, id) +
                  ' · ' +
                  (c.embedded.includes(id) && !envKey() ? 'Saved key' : credentials[id]),
              ),
          ]
        : []),
      ...r.files,
      ...r.fields,
      ...r.conflicts.map((x) => '⚠ Replace existing value · ' + x),
    ]
    if (!r.files.length) {
      await notice(title, [t('Already up to date', 'بدون تغییر')])
      return
    }
    if (flags.dryRun) {
      await notice('Dry run', body)
      return
    }
    await confirm(
      title,
      [t('Global settings · private backup before writing', 'تنظیمات سراسری با نسخه پشتیبان'), ...body],
      t('Apply changes', 'اعمال تغییرات'),
    )
    if (r.conflicts.length)
      await confirm(
        '⚠ ' + t('Resolve conflicts', 'تداخل تنظیمات'),
        r.conflicts,
        t('Replace listed values', 'جایگزینی موارد بالا'),
      )
    const result = tx.commit(false, true)
    reload()
    await notice(t('Changes applied', 'تغییرات ذخیره شد'), ['Backup  ' + result.backup])
  }
  async function language() {
    const lang = await menu('Interface language', [
      ['en', 'English'],
      ['fa', 'Persian / Farsi', 'Check display first'],
    ])
    if (lang === 'en') {
      c.lang = 'en'
      return
    }
    const sample = 'برای ادامه یک مدل را انتخاب کنید'
    const mode = await menu(
      'Which line reads correctly?',
      [
        ['native', '1   Native Persian'],
        ['compat', '2   Compatibility mode'],
        ['en', 'Keep English'],
      ],
      [
        '1  ' + sample,
        '2  ' + persian(sample),
        '',
        'Check the letter order and spacing.',
        'Esc returns to English.',
      ],
    )
    if (mode === 'en') {
      c.lang = 'en'
      return
    }
    c.lang = 'fa'
    c.render = mode === 'compat' ? 'compat' : 'native'
  }
  async function endpoint() {
    const descriptions: Record<Gateway, string> = {
      current: 'Legacy / Compatibility',
      api: 'Canonical API',
      ir2: 'IR2 Gateway',
    }
    const selected = await menu(
      t('Connection', 'اتصال'),
      [
        ...gatewayIds.map<Choice>((id) => [id, new URL(gateways[id]).host, descriptions[id]]),
        ['custom', t('Custom URL', 'نشانی دلخواه')],
      ],
      [t('Current', 'فعلی') + '  ' + base(c)],
      false,
      c.baseUrlOverride ? 'custom' : c.plan,
    )
    if (selected === 'custom') {
      c.baseUrlOverride = await input('HTTPS base URL', [], false, c.baseUrlOverride)
      await confirm('Trust this gateway?', ['Your key will be sent to ' + base(c)])
    } else if (gatewayIds.includes(selected as Gateway)) {
      const plan = selected as Gateway
      if (c.baseUrlOverride)
        await confirm('Clear custom endpoint?', [base(c), 'Switch to ' + gateways[plan]])
      endpointOptions(c, { plan, clearBaseUrl: true })
    }
  }
  async function validate(autoSelect = true) {
    live = ''
    probed = ''
    verified = ''
    const r = await busy(t('Checking connection', 'بررسی اتصال'), () => check(c))
    if (!r.ok) throw Error(base(c) + '/v1 · ' + r.message)
    verified = base(c) + key(c)
    live = r.message
    if (autoSelect && !c.model) choose(c, catalogue(c)[0])
  }
  async function auth() {
    checkSavedKey(c, base(original))
    if (envKey()) {
      await confirm(t('Use environment key?', 'استفاده از کلید محیطی؟'), [
        base(c) + '/v1',
        'GCAT_API_KEY / GCAT_KEY',
        'Unset it to replace a saved key.',
      ])
      return validate(false)
    }
    while (true) {
      const answer = await input(
        t('Enter API key', 'کلید را وارد کنید'),
        [
          base(c) === gateways.ir2
            ? t('Use a key accepted by IR2.', 'از کلید معتبر برای IR2 استفاده کنید.')
            : 'Panel    https://panel.gcat.ir',
          'API      ' + base(c) + '/v1',
          t(
            'Saved in the private helper config after review.',
            'پس از تأیید در تنظیمات دستیار ذخیره می‌شود',
          ),
          c.apiKey
            ? t('Enter to use the saved key here', 'برای استفاده از کلید ذخیره‌شده Enter بزنید')
            : '',
        ],
        true,
      )
      if (answer) {
        c.apiKey = answer
        delete c.cache
      }
      try {
        if (!key(c)) throw Error(t('Enter a key for this gateway', 'کلید این سرویس را وارد کنید'))
        await validate(false)
        return
      } catch (err) {
        const reason = message(err)
        c.apiKey = original.apiKey
        await confirm(
          t('Connection failed', 'اتصال ناموفق بود'),
          [reason],
          t('Try again', 'تلاش دوباره'),
        )
      }
    }
  }
  async function pick(id?: Id, small = false, replacement = false) {
    if (!live || verified !== base(c) + key(c) || !c.cache) await validate()
    const models = catalogue(c)
    const source =
      live || (c.cache?.base === base(c) ? 'Cached · ' + c.cache.date.slice(0, 10) : 'Offline defaults')
    const names = [...new Set([...c.favorites, ...c.recent, ...models])].filter((m) =>
      models.includes(m),
    )
    const role = id ? labels[id] : small ? t('Lightweight', 'سبک') : t('Primary', 'اصلی')
    const selected = await menu(
      role + ' · ' + t('Choose a model', 'انتخاب مدل'),
      [
        ...(small || id
          ? [
              [
                '!reset',
                small ? t('No small model', 'بدون مدل سبک') : t('Use global model', 'مدل پیش‌فرض'),
              ] as Choice,
            ]
          : []),
        ...names.map<Choice>((m) => [
          m,
          m,
          c.favorites.includes(m)
            ? '★ Favorite'
            : c.recent.includes(m)
              ? 'Recent'
              : m.startsWith('gcat-')
                ? 'G-CAT'
                : m.includes('/')
                  ? m.split('/')[0]
                  : 'Other',
        ]),
        ['!custom', t('Enter another model ID', 'ورود شناسه مدل دیگر')],
      ],
      [
        source,
        ...(replacement ? [t('Unavailable on ', 'در دسترس نیست در ') + base(c)] : []),
        ...(id && !c.tools.includes(id)
          ? [t('Override for an inactive tool', 'مدل ابزار غیرفعال')]
          : []),
        'Current  ' + (small ? c.smallModel : id ? modelFor(c, id) : c.model),
      ],
      true,
      small ? c.smallModel || '!reset' : id ? c.overrides[id] || '!reset' : c.model,
    )
    if (selected === '!reset' && (small || id)) {
      if (id) delete c.overrides[id]
      else c.smallModel = ''
      return
    }
    const m = selected === '!custom' ? await input('Model ID') : selected
    if (!models.includes(m)) throw Error('Select a listed model ID')
    if (small) c.smallModel = validModel(m)
    else choose(c, m, id)
  }
  async function reconcileModels() {
    if (!c.model) await pick()
    for (const [slot] of unavailableModels(c, ids, true)) {
      const id = slot === 'primary' || slot === 'small' ? undefined : slot
      await pick(id, slot === 'small', true)
    }
    requireModels(c, ids, true)
  }
  async function installMissing(targets: Id[]) {
    const missing = targets.filter((id) => !detect(id))
    if (!missing.length) return
    const action = await menu(
      t('Missing tools', 'ابزارهای نصب نشده'),
      [
        ['skip', t('Configure only', 'فقط پیکربندی')],
        ['install', t('Install globally with npm', 'نصب سراسری')],
      ],
      missing.map((id) => 'npm install -g ' + packages[id]),
    )
    if (action === 'install') {
      await external(() => missing.forEach((id) => install(id)))
      for (const id of missing) detect(id, true)
    }
  }
  async function credentialChoice(targets: Id[]) {
    if (envKey()) return
    for (const id of ['claude', 'opencode'] as const) {
      if (!targets.includes(id)) continue
      const isOpenCode = id === 'opencode'
      const storage = await menu(
        isOpenCode
          ? t('OpenCode credentials', 'کلید اوپن‌کد')
          : t('Claude Code credentials', 'ذخیره کلید'),
        [
          ['env', t('Use environment or helper launcher', 'استفاده از متغیر محیطی یا اجرای دستیار')],
          [
            'save',
            isOpenCode
              ? t(
                  'Use saved key for direct opencode launches',
                  'استفاده از کلید ذخیره‌شده برای اجرای مستقیم',
                )
              : t('Save key in Claude Code too', 'ذخیره کلید در تنظیمات کلود'),
          ],
        ],
        [
          credentials[id] + ' / gcat-helper launch ' + id,
          t('Saving creates a plaintext key copy.', 'یک نسخهٔ متنی از کلید ذخیره می‌شود.'),
          isOpenCode ? openCodeKeyPath() : paths(id),
        ],
        false,
        c.embedded.includes(id) ? 'save' : 'env',
      )
      setSavedKeyAccess(c, id, storage === 'save')
    }
  }
  async function setup() {
    let targets: Id[] = c.tools.length ? [...c.tools] : ['claude']
    let syncMcp = false
    for (let step = 0; step < 7; ) {
      try {
        if (step === 0) await language()
        if (step === 1) await endpoint()
        if (step === 2) await auth()
        if (step === 3) {
          const m = await menu(
            t('Model setup', 'تنظیم مدل'),
            [
              ['main', t('Choose primary model', 'انتخاب مدل اصلی')],
              ['both', t('Choose primary and lightweight models', 'انتخاب مدل اصلی و سبک')],
            ],
            [live || 'Offline'],
          )
          await pick()
          if (m === 'both') await pick(undefined, true)
          await reconcileModels()
        }
        if (step === 4) {
          const selection = await ask({
            title: t('Select tools', 'انتخاب ابزارها'),
            multi: targets,
            options: ids.map((id) => [id, labels[id], detect(id) || 'Not installed']),
            body: [t('Space toggles each tool', 'با کلید فاصله انتخاب کنید')],
          })
          if (!selection) throw Error('Select at least one tool')
          targets = selection.split(',').map(toolId)
        }
        if (step === 5) {
          await installMissing(targets)
          await credentialChoice(targets)
          if (Object.keys(c.mcpServers).length)
            syncMcp =
              (await menu('MCP', [
                ['no', 'Skip'],
                ['yes', 'Sync registered servers'],
              ])) === 'yes'
        }
        if (step === 6) {
          const refresh =
            switching() || c.apiKey !== original.apiKey
              ? [...new Set([...targets, ...c.tools])]
              : targets
          requireModels(c, refresh, true)
          await apply(plan(c, raw, refresh, syncMcp ? 'both' : 'configure'), undefined, true)
          if (flags.dryRun) return
          const next = await menu(
            t('Setup complete', 'راه‌اندازی کامل شد'),
            [
              ['home', t('Open dashboard', 'داشبورد')],
              ['launch', 'Launch ' + labels[targets[0]]],
              ['mcp', 'MCP servers'],
              ['plugins', 'Plugin marketplace'],
              ['exit', 'Exit'],
            ],
            [
              'gcat-helper launch <tool>',
              ...targets.map(
                (id) => labels[id] + ' · ' + (c.embedded.includes(id) ? 'saved' : credentials[id]),
              ),
            ],
          )
          if (next === 'launch') await external(() => launch(c, targets[0]))
          else if (next === 'exit') quit = true
          else if (next !== 'home') await page(next)
          return
        }
        step++
      } catch (err) {
        if (err === cancel) {
          if (step === 0 || (step === 6 && raw)) throw cancel
          step--
          continue
        }
        await notice(t('Try again', 'تلاش دوباره'), [message(err)], true).catch(() => {
          step = Math.max(0, step - 1)
        })
      }
    }
  }
  const message = (e: unknown) => clean(e instanceof Error ? e.message : 'Operation failed', key(c))
  async function tool(id: Id) {
    const info = inspect(c, id, !flags.dryRun)
    const op = await menu(
      labels[id],
      [
        ['configure', t('Apply or refresh', 'پیکربندی')],
        ['model', t('Change model', 'تغییر مدل')],
        ['launch', t('Launch', 'اجرا')],
        ['probe', t('Test connection', 'آزمون اتصال')],
        ['mcp', 'MCP'],
        ...(id === 'claude' ? [['plugins', 'Plugin marketplace'] as Choice] : []),
        ['install', t('Install or update', 'نصب یا به‌روزرسانی')],
        ['remove', t('Remove configuration', 'حذف تنظیمات')],
      ],
      [
        info.version + '  ·  ' + info.configuration,
        'Model    ' + info.model,
        'Key      ' + info.credential,
        info.path,
        id === 'codex'
          ? 'Responses API · run Test before use'
          : id === 'droid'
            ? 'Select G-CAT (managed) in /model'
            : '⚠ Global settings',
      ],
    )
    if (op === 'plugins') return market()
    if (op === 'mcp') return mcp(id)
    if (op === 'launch') return external(() => launch(c, id))
    if (op === 'probe') return diagnostics(id)
    if (op === 'install') {
      await confirm('Install globally?', ['npm install -g ' + packages[id]])
      await external(() => install(id, true))
      detect(id, true)
      return
    }
    if (op !== 'remove') await validate()
    if (op === 'model') await pick(id)
    if (op !== 'remove') requireModels(c, [id])
    if (op === 'configure') {
      await installMissing([id])
      await credentialChoice([id])
    }
    await apply(plan(c, raw, [id], op === 'remove' ? 'remove' : 'configure'))
  }

  async function diagnostics(id?: Id) {
    if (id)
      await confirm('Inference test', [
        labels[id] + ' / ' + modelFor(c, id),
        '⚠ Sends a short request that may consume credit.',
      ])
    if (flags.dryRun && id) return notice('Dry run', ['Skip inference test'])
    const r = await busy(t('Running diagnostics', 'بررسی وضعیت'), () => doctor(c, id))
    verified = base(c) + key(c)
    live = r.gateway
    if (id) probed = r.inferenceOk ? '✓ ' + r.inference : '⚠ ' + r.inference
    await notice(
      t('Diagnostics', 'وضعیت اتصال'),
      [
        r.gateway,
        r.inference,
        'Node ' + r.node,
        ...r.details.map((d) => d.name + '  ' + d.version + ' · ' + d.configuration),
      ],
      !r.ok,
    )
  }
  async function mcp(id?: Id) {
    const listing = inventory(c)
    const targets = id ? [id] : c.tools
    const presets: Record<string, string> = {
      context7: 'https://mcp.context7.com/mcp',
      github: 'https://api.githubcopilot.com/mcp/',
    }
    const op = await menu(
      'MCP  /  ' + (id ? labels[id] : 'Servers'),
      [
        ['!add', t('Add server', 'افزودن سرور')],
        ['!preset', t('Public catalogue', 'فهرست عمومی')],
        ['!sync', t('Sync registry', 'همگام‌سازی')],
        ...listing.registry.map<Choice>((s) => [
          s.name,
          s.name,
          enabled(c, s.name, id) ? s.type : 'Disabled',
        ]),
      ],
      listing.found
        .filter((f) => !id || id === f.id)
        .map((f) => labels[f.id] + '  ' + (f.error || f.servers.join(', ') || '—')),
      true,
    )
    if (op === '!sync') {
      if (!targets.length) throw Error('Configure a tool first')
      return apply(plan(c, raw, targets, 'sync'))
    }
    let name = op
    if (op === '!preset') {
      name = await menu('Public MCP servers', Object.entries(presets), [
        'Separate authentication may be required.',
      ])
      if (c.mcpServers[name]) throw Error('Already registered')
      c.mcpServers[name] = { type: 'remote', url: presets[name] }
    } else {
      const add = op === '!add'
      if (add) {
        name = serverName(await input('Server name'))
        if (c.mcpServers[name]) throw Error('Already registered')
      }
      const current = c.mcpServers[name]
      const action = add
        ? 'edit'
        : await menu(name, [
            ['edit', t('Edit', 'ویرایش')],
            ['toggle', enabled(c, name, id) ? t('Disable', 'غیرفعال') : t('Enable', 'فعال')],
            ...(!id
              ? [['remove', t('Remove from registry and targets', 'حذف از فهرست و ابزارها')] as Choice]
              : []),
          ])
      if (action === 'edit') {
        const kind = await menu(
          'Transport',
          [
            ['remote', 'Remote HTTP'],
            ['local', 'Local stdio'],
          ],
          ['⚠ Only enable a trusted server.', 'Credentials here are saved in plain text.'],
        )
        const dict = async (title: string) => {
          const s = await input(title, ['Optional JSON object · blank keeps existing values'], true)
          try {
            return s ? JSON.parse(s) : undefined
          } catch {
            throw Error('Invalid JSON')
          }
        }
        if (kind === 'remote')
          c.mcpServers[name] = validateServer({
            type: 'remote',
            url: await input('Server URL'),
            headers:
              (await dict('Headers')) ?? (current?.type === 'remote' ? current.headers : undefined),
          })
        else {
          const command = await input(
            'Command',
            [],
            false,
            current?.type === 'local' ? current.command : '',
          )
          const rawArgs = await input('Arguments · JSON array', [], true)
          let args: string[]
          try {
            args = rawArgs ? JSON.parse(rawArgs) : current?.type === 'local' ? current.args : []
          } catch {
            throw Error('Invalid arguments')
          }
          c.mcpServers[name] = validateServer({
            type: 'local',
            command,
            args,
            env: (await dict('Environment')) ?? (current?.type === 'local' ? current.env : undefined),
          })
        }
      } else {
        if (action === 'remove') {
          setEnabled(c, name, true)
          delete c.mcpServers[name]
        } else setEnabled(c, name, !enabled(c, name, id), id)
      }
    }
    await apply(plan(c, raw, targets, 'sync', name), 'MCP / ' + name)
  }
  async function market() {
    const available = await busy('Claude Code / Plugins', plugins)
    const op = await menu(
      t('Plugin marketplace', 'افزونه‌ها'),
      [
        ['!official', t('Register official marketplace', 'افزودن بازار رسمی')],
        ['!gcat', t('Register G-CAT marketplace', 'افزودن بازار جی‌کت')],
        ...available.map<Choice>((p) => [p.id, p.id, p.state]),
      ],
      ['Claude Code · user scope'],
      true,
    )
    let action = 'register',
      id = op.slice(1)
    if (!op.startsWith('!')) {
      const p = available.find((x) => x.id === op)!
      id = p.id
      const ops = ['Enabled', 'Disabled'].includes(p.state)
        ? [p.state === 'Enabled' ? 'disable' : 'enable', 'update', 'uninstall']
        : ['install']
      action = await menu(
        id,
        ops.map((x) => [x, x]),
        [p.state, p.description, 'Source · ' + id.split('@')[1]],
      )
    }
    await confirm('Claude Code / ' + action, [id, 'Only install plugins from trusted sources.'])
    await external(() => changePlugin(action, id))
  }
  async function page(p: string): Promise<void> {
    if (ids.includes(p as Id)) return tool(toolId(p))
    switch (p) {
      case 'welcome':
        return setup()
      case 'key':
        await auth()
        await reconcileModels()
        break
      case 'language':
        await language()
        return apply(plan(c, raw))
      case 'account': {
        const a = await menu(
          t('Account', 'حساب کاربری'),
          [
            ['key', t('Change or validate API key', 'بررسی یا تغییر کلید')],
            ['endpoint', t('Change endpoint', 'تغییر نشانی')],
            ['revoke', t('Forget saved key', 'پاک کردن کلید')],
          ],
          [base(c), masked(c)],
        )
        if (a === 'revoke') {
          live = ''
          return apply(revoke(c, raw), 'Forget key and disconnect tools using saved copies')
        }
        if (a === 'endpoint') await endpoint()
        await auth()
        await reconcileModels()
        break
      }
      case 'models': {
        const a = await menu(
          t('Models', 'مدل‌ها'),
          [
            ['main', t('Primary model', 'مدل اصلی')],
            ['small', t('Lightweight model', 'مدل سبک')],
            ['favorites', t('Favorites', 'علاقه‌مندی‌ها')],
            ['refresh', t('Refresh catalogue', 'تازه‌سازی')],
          ],
          [c.model || 'Auto', c.smallModel || '—'],
        )
        if (a === 'refresh') {
          await validate()
          return apply(plan(c, raw))
        }
        if (a === 'favorites') {
          const result = await ask({
            title: 'Favorites',
            search: true,
            multi: c.favorites,
            options: catalogue(c).map((m) => [m, m]),
          })
          c.favorites = result ? result.split(',') : []
          return apply(plan(c, raw))
        }
        await validate()
        await pick(undefined, a === 'small')
        break
      }
      case 'tools': {
        const selected = await menu(
          t('Coding tools', 'ابزارهای کدنویسی'),
          ids.map((id) => [id, labels[id], detect(id) ? status(c, id) : 'Install']),
        )
        try {
          return await tool(toolId(selected))
        } catch (err) {
          if (err !== cancel) throw err
          return page('tools')
        }
      }
      case 'mcp':
        return mcp()
      case 'plugins':
        return market()
      case 'diagnostics': {
        const a = await menu(t('Diagnostics and recovery', 'بررسی و بازیابی'), [
          ['doctor', t('Run health check', 'بررسی وضعیت')],
          ['restore', t('Restore backup', 'بازیابی نسخه پشتیبان')],
          ...ids.map<Choice>((id) => [id, t('Test', 'آزمون') + ' ' + labels[id]]),
        ])
        if (a === 'doctor') return diagnostics()
        if (a !== 'restore') return diagnostics(toolId(a))
        const backups = listBackups()
        if (!backups.length) return notice('Recovery', ['No backups yet'])
        const id = await menu(
          'Restore backup',
          backups.map((b) => [b, b.slice(0, 23), b.slice(-6)]),
          ['Restores the affected files, including old credentials.'],
        )
        return apply(backup(id), 'Restore / ' + id.slice(0, 23))
      }
      case 'exit':
        quit = true
        return
    }
    requireModels(c, c.tools, true)
    await apply(plan(c, raw, c.tools), undefined, p === 'key' || p === 'account')
  }
  try {
    ids.forEach((id) => detect(id))
    while (!quit) {
      let atHome = false
      try {
        if (entry !== 'home') {
          const requested = entry
          entry = 'home'
          await page(requested)
        } else {
          atHome = true
          const a = await menu(
            t('Dashboard', 'داشبورد'),
            [
              ['tools', t('Manage coding tools', 'مدیریت ابزارها')],
              ['models', t('Models and routing', 'مدل‌ها و مسیریابی')],
              ['account', t('API key and account', 'کلید و حساب کاربری')],
              ['mcp', t('MCP servers', 'سرورها')],
              ['plugins', t('Plugin marketplace', 'افزونه‌ها')],
              ['diagnostics', t('Diagnostics and recovery', 'بررسی و بازیابی')],
              ['language', 'Language / English'],
              ['welcome', t('Run setup again', 'راه‌اندازی دوباره')],
              ['exit', t('Exit', 'خروج')],
            ],
            [
              base(c) + '   ' + masked(c),
              (c.model || 'Auto') + '   ' + connection(),
              '',
              ...ids.map(
                (id) =>
                  labels[id].padEnd(16) +
                  (detect(id) || 'Not installed').padEnd(17) +
                  (c.tools.includes(id) ? status(c, id) : '—'),
              ),
            ],
          )
          atHome = false
          await page(a)
        }
      } catch (e) {
        if (e !== cancel) await notice(t('Action failed', 'خطا'), [message(e)], true).catch(() => {})
        else if (!raw || atHome) quit = true
      } finally {
        reload()
      }
    }
  } finally {
    close()
  }
}
