import { diagnosis, report, calibrated, displayRisk, remember, repair, undo } from './terminal.js'
import { localize, doctorText } from './persian.js'
import { compatibility, verify, missing } from './compatibility.js'
import { replies, rtl, pluginName, persianMode } from './preferences.js'
import { verifiedPlan } from './service.js'
import { activeCache, rememberCatalogue } from './config.js'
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
  let recovery = false
  let sessionLang = flags.lang
  const initialDisplay = calibrated()
  let renderer = initialDisplay === 'native' || initialDisplay === 'compat' ? initialDisplay : undefined
  const fa = () => !recovery && (sessionLang ?? c.lang) === 'fa'
  const risk = displayRisk()
  let original = structuredClone(c)
  const switching = () => base(c) !== base(original)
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
  const t = (en: string, fa: string) => (!recovery && (sessionLang ?? c.lang) === 'fa' ? fa : en)
  const translated = (s: string) => (fa() ? localize(s) : s)
  const credential = () =>
    key(c)
      ? '•••••••• ' + (envKey() ? t('(environment)', '(محیطی)') : t('(saved)', '(ذخیره‌شده)'))
      : translated(masked(c))
  const paint = (v: View, done: (s: string | null) => void) => {
    const element = (
      <Screen
        key={++seq}
        view={{
          compat: fa() && (renderer ?? c.render) === 'compat',
          ...v,
          fa: fa(),
        }}
        done={done}
      />
    )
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
  async function ask(v: View): Promise<string> {
    const view: View = { ...v, fa: fa(), compat: fa() && (renderer ?? c.render) === 'compat' }
    if (v.ascii && fa()) {
      view.title = doctorText(v.title)
      view.body = v.body?.map(doctorText)
      view.options = v.options?.map(([id, label, detail]) => [id, doctorText(label), detail])
    }
    const answer = interact
      ? await interact(view)
      : await new Promise<string | null>((resolve) => paint(view, resolve))
    if (answer === null) throw cancel
    if (
      answer === 'session-en' &&
      !v.input &&
      (v.shortcuts || v.ascii || v.options?.some(([id]) => id === 'welcome'))
    ) {
      recovery = true
      if (v.sample) return 'temporary-english'
      if (v.ascii) return ask(v)
    }
    return answer
  }
  const selections = new Map<string, string>()
  async function menu(
    title: string,
    options: Choice[],
    body: string[] = [],
    search = false,
    initial?: string,
    shortcuts = false,
  ) {
    // Confirmation screens must always start on Cancel, including after a retry.
    const remember = options[0]?.[0] !== 'back'
    const selected = remember ? (initial ?? selections.get(title)) : undefined
    const result = await ask({ title, options, body, search, selected, shortcuts })
    if (remember) selections.set(title, result)
    return result
  }
  const input = (title: string, body: string[] = [], secret = false, initial = '') =>
    ask({ title: translated(title), input: secret ? 'secret' : 'text', body, initial })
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
    paint({ title: translated(title), busy: true }, () => {})
    await new Promise((resolve) => setTimeout(resolve, 55))
    return fn()
  }
  async function external(fn: () => void) {
    if (flags.dryRun) {
      await notice(t('Dry run', 'پیش‌نمایش'), [t('No command executed', 'دستوری اجرا نشد')])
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
  }
  function accountPreview() {
    const changes = [
      base(original) + '/v1 → ' + base(c) + '/v1',
      credential() + (c.apiKey !== original.apiKey ? t(' · new key', ' · کلید جدید') : ''),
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
                  (c.embedded.includes(id) && !envKey()
                    ? t('Saved key', 'کلید ذخیره‌شده')
                    : credentials[id]),
              ),
          ]
        : []),
      ...r.files,
      ...r.fields.map(translated),
      ...r.conflicts.map((x) => t('⚠ Replace existing value · ', '⚠ جایگزینی مقدار فعلی · ') + x),
    ]
    if (!r.files.length) {
      await notice(title, [t('Already up to date', 'بدون تغییر')])
      return !flags.dryRun
    }
    if (flags.dryRun) {
      await notice(t('Dry run', 'پیش‌نمایش'), body)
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
    await notice(t('Changes applied', 'تغییرات ذخیره شد'), [t('Backup  ', 'پشتیبان  ') + result.backup])
    return true
  }
  const persianChoice = (): Choice =>
    c.rtl?.engine === 'gcat'
      ? ['persian-disable', t('Disable Persian in OpenCode', 'غیرفعال‌سازی فارسی در OpenCode')]
      : ['persian-enable', t('Enable Persian in OpenCode', 'فارسی‌سازی OpenCode'), '[P]']
  let flash = ''
  async function togglePersian(on: boolean) {
    if (on) return fix(true)
    const tx = persianMode(c, raw, on)
    if (flags.dryRun) return apply(tx)
    tx.commit()
    reload()
    flash = t(
      'Persian mode disabled - Restart OpenCode',
      'حالت فارسی غیرفعال شد. OpenCode را دوباره باز کنید.',
    )
  }
  async function fix(opencode = false, issue = flags.symptom, keyboard = false): Promise<void> {
    const d = await busy('Checking Persian support...', async () =>
      diagnosis({ opencode, issue, keyboard }),
    )
    const info = report(d)
    const body = [
      ...info.repairs.map((x) => '+ ' + x),
      ...(d.actions.includes('profile') && d.t ? [d.t.file, d.t.after] : []),
      ...(d.prefix ? [d.prefix] : []),
      ...info.checks.map((x) => x.id + ' [' + x.status + '] ' + x.message),
      'PgDn for details',
    ]
    const go = await ask({
      ascii: true,
      compat: false,
      title: flags.dryRun ? 'Preview only' : 'Persian compatibility',
      body,
      options: [
        ['back', 'Continue without changes'],
        ...(!issue ? [['fix', '[F] Include display repairs'] as Choice] : []),
        ...(!flags.dryRun && info.repairs.length ? [['go', 'Apply listed repairs'] as Choice] : []),
        ['test', '[T] Test typing'],
        ['en', '[E] English'],
      ],
    })
    if (go === 'en') {
      recovery = true
      return
    }
    if (go === 'fix') return symptoms(opencode)
    if (go === 'test') return typing(opencode, issue)
    if (go !== 'go' || flags.dryRun) {
      if (issue) recovery = true
      return
    }
    const result = await busy('Applying repairs...', async () => repair(d, true))
    const next = load()
    raw = next.raw
    original = structuredClone(next.cfg)
    c.rtl = next.cfg.rtl
    c.files = next.cfg.files
    c.replies = next.cfg.replies
    const recheck = issue || d.actions.includes('profile') || d.actions.includes('font')
    if (recheck) remember('pending')
    flash = t('Repair ', 'شناسهٔ تعمیر ') + result.id
    await ask({
      ascii: true,
      title: 'Repair applied',
      body: [
        ...(result.restartRequired ? ['Restart the terminal and OpenCode.'] : []),
        ...(issue ? ['Check both samples on next launch.'] : []),
        ...(opencode ? ['Run /gcat-rtl in OpenCode.'] : []),
        'Undo: gcat-helper doctor persian --undo ' + result.id,
      ],
      options: [['ok', 'Continue']],
    })
    if (recheck) recovery = true
  }
  async function typing(opencode: boolean, issue?: string): Promise<void> {
    const answer = await ask({
      title: 'Type salaam in Persian',
      ascii: true,
      body: ['Expected: سلام', 'Win + Space switches layouts.'],
      input: 'text',
    })
    const ok = answer === 'سلام'
    const next = await ask({
      title: ok ? 'Unicode received correctly' : 'Typing did not match',
      ascii: true,
      options: [
        ['back', 'Continue'],
        ...(!ok ? [['keyboard', 'Check missing Persian keyboard'] as Choice] : []),
      ],
    })
    if (next === 'keyboard') await fix(opencode, issue, true)
  }
  async function language(): Promise<boolean | undefined> {
    const sample = 'سلام، پژوهشگر می‌نویسد ۱۲۳ src/a.ts'
    const initial = await busy('Checking Persian support...', async () => diagnosis())
    const summary =
      initial.kind +
      ' / ' +
      (initial.p.cp || 'Check UTF-8') +
      ' / ' +
      (initial.p.support || 'Check font')

    while (true) {
      const mode = await ask({
        ascii: true,
        title: 'Persian / فارسی - Choose a readable line',
        sample: true,
        body: [
          '1  ' + persian(sample),
          '2  ' + sample,
          'F Fix   T Type   E English',
          summary,
          'npm run build',
        ],
        options: [
          ['compat', '1   Persian - Compatibility'],
          ['native', '2   Persian - Native'],
          ['fix', '[F] Unreadable / Fix Persian'],
          ['test', '[T] Test typing'],
          ['en', '3   English'],
          ...(!c.rtl?.engine ? [['persian-enable', '[P] OpenCode Persian'] as Choice] : []),
        ],
        selected: fa() ? (renderer ?? c.render) : 'en',
        compat: false,
      })
      if (mode === 'temporary-english') return true
      if (mode === 'test') {
        await typing(false)
        continue
      }
      if (mode === 'fix') {
        await symptoms(false)
        if (recovery) return true
        continue
      }
      if (mode === 'persian-enable') {
        await togglePersian(true)
        return true
      }
      recovery = false
      sessionLang = undefined
      c.lang = mode === 'en' ? 'en' : 'fa'
      if (mode === 'compat' || mode === 'native') {
        c.render = mode
      }
      return
    }
  }
  async function symptoms(opencode: boolean) {
    const issue = await ask({
      ascii: true,
      title: 'What do you see?',
      options: [
        ['loss', '???? Question marks'],
        ['boxes', 'Boxes or missing letters'],
        ['garbled', 'Garbled text'],
        ['order', 'Reversed or disconnected'],
        ['input', 'Cannot type Persian'],
        ['check', 'Check only / display works'],
      ],
    })
    if (issue === 'input') return typing(opencode)
    if (issue === 'order') {
      if (opencode) await fix(true, 'order')
      else {
        await ask({
          ascii: true,
          title: 'Display order',
          body: ['Use lang calibrate and choose Compatibility.'],
          options: [['ok', 'Continue']],
        })
      }
      return
    }
    await fix(opencode, issue === 'check' ? undefined : issue)
  }
  async function setupRtl(local?: string) {
    const tx = rtl(c, raw, true, local)
    await confirm(t('Trust this OpenCode plugin?', 'به این افزونه اعتماد دارید؟'), [
      local || pluginName,
      t(
        'This third-party plugin can read conversations and rewrite streamed replies.',
        'این افزونه به گفتگوها دسترسی دارد و متن پاسخ را حین دریافت بازنویسی می‌کند.',
      ),
      t(
        'Changes apply to all OpenCode projects.',
        'این تغییر روی همهٔ پروژه‌های OpenCode اعمال می‌شود.',
      ),
    ])
    await apply(tx)
  }
  async function preferences() {
    const action = await menu(t('Persian and RTL', 'فارسی و راست‌چین'), [
      persianChoice(),
      ['compat', t('Persian - Compatibility (recommended)', 'فارسی — حالت سازگار (پیشنهادی)')],
      ['native', t('Persian - Native', 'فارسی — نمایش بومی')],
      ['en', 'English (save)'],
      ['display', t('Check display', 'آزمایش نمایش فارسی')],
      ['fix', t('Fix Persian', 'بررسی و رفع مشکلات فارسی')],
      ['reset', t('Reset language', 'بازگردانی زبان پیش‌فرض')],
      ['replies', t('Persian replies', 'پاسخ فارسی')],
      ...(!c.rtl?.engine
        ? [['advanced', t('Advanced RTL plugins', 'افزونه‌های پیشرفتهٔ راست‌چین')] as Choice]
        : []),
    ])
    if (action.startsWith('persian-')) return togglePersian(action === 'persian-enable')
    if (action === 'fix') return symptoms(false)
    if (action === 'display') return page('calibrate')
    if (['compat', 'native', 'en', 'reset'].includes(action)) {
      c.lang = action === 'en' ? 'en' : 'fa'
      if (action !== 'en') c.render = action === 'native' ? 'native' : 'compat'
      if (await apply(plan(c, raw))) {
        sessionLang = undefined
        recovery = false
        if (action !== 'en') {
          renderer = undefined
          remember('unchecked')
        }
      }
      return
    }
    if (action === 'replies') {
      const id = toolId(
        await menu(
          t('Toggle Persian replies', 'تغییر زبان پاسخ‌ها'),
          ids.map((id) => [
            id,
            labels[id],
            c.replies?.includes(id) ? t('On', 'فعال') : t('Off', 'غیرفعال'),
          ]),
          [
            t(
              'User-wide preference. Keep commands and code unchanged.',
              'ترجیح شخصی در همهٔ پروژه‌ها، بدون تغییر دستورها و کد.',
            ),
            t('Codex uses only its G-CAT profile.', 'فقط در نمایهٔ جی‌کت برای Codex'),
          ],
        ),
      )
      return apply(replies(c, raw, id, !c.replies?.includes(id)))
    }
    const advanced = await menu('OpenCode · RTL', [
      ['plugin', pluginName],
      ['local', 'opencode-rtl-fa'],
      ...(c.rtl ? [['disable', t('Disable OpenCode RTL', 'غیرفعال کردن راست‌چین')] as Choice] : []),
    ])
    if (advanced === 'disable') return apply(rtl(c, raw, false))
    if (advanced === 'local') {
      const local = await input(t('Built plugin directory', 'پوشهٔ افزونهٔ ساخته‌شده'))
      if (!local) throw cancel
      return setupRtl(local)
    }
    return setupRtl()
  }
  const stateLabel = (s: string) =>
    ({
      verified: t('Verified', 'تأیید شده'),
      unverified: t('Unverified', 'بررسی نشده'),
      incompatible: t('Incompatible', 'ناسازگار'),
      unavailable: t('Unavailable', 'خارج از دسترس'),
    })[s] ?? s
  async function verifyOne(id: Id, model: string) {
    await confirm(t('Potentially billable test', 'آزمون با احتمال کسر اعتبار'), [
      base(c),
      labels[id],
      model,
      t(
        'Send one streamed tool-call request. This may consume credit. No tool will run.',
        'یک درخواست برای بررسی فراخوانی ابزار ارسال می‌شود. ممکن است هزینه داشته باشد. هیچ ابزاری اجرا نمی‌شود.',
      ),
    ])
    if (flags.dryRun) throw cancel
    await busy(t('Verifying model', 'در حال بررسی مدل'), () => verify(c, id, model, true))
  }
  async function approvedTools(targets: Id[]) {
    const approved: Id[] = []
    for (const id of targets) {
      let skip = false
      for (const model of missing(c, id)) {
        const state = compatibility(c, id, model)
        const canSkip =
          !c.tools.includes(id) ||
          (!switching() &&
            c.apiKey === original.apiKey &&
            modelFor(original, id) === modelFor(c, id) &&
            c.smallModel === original.smallModel)
        const action = await menu(
          labels[id] + ' · ' + stateLabel(state),
          [
            [
              'skip',
              canSkip
                ? t('Skip this tool', 'فعلاً از این ابزار بگذر')
                : t('Cancel changes', 'لغو تغییرات'),
            ],
            ...(state === 'unverified'
              ? [
                  [
                    'verify',
                    t('Verify this model (may cost credit)', 'بررسی مدل با احتمال کسر اعتبار'),
                  ] as Choice,
                ]
              : []),
          ],
          [
            model,
            base(c),
            t(
              'Existing settings will be preserved if skipped.',
              'با رد کردن این مرحله تنظیمات فعلی حفظ می‌شود.',
            ),
          ],
        )
        if (action === 'skip') {
          if (!canSkip) throw cancel
          skip = true
          break
        }
        await verifyOne(id, model)
      }
      if (!skip) approved.push(id)
    }
    return approved
  }
  function age() {
    const cache = activeCache(c)
    if (!cache) return t('No saved catalogue', 'فهرستی ذخیره نشده است')
    const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(cache.date)) / 60000))
    return (
      t('Saved catalogue', 'فهرست ذخیره‌شده') +
      ' · ' +
      minutes +
      t(' min ago', ' دقیقه پیش') +
      ' · ' +
      cache.date.slice(0, 10)
    )
  }
  async function browse(offline: boolean) {
    if (!offline) await validate()
    const cache = activeCache(c)
    if (!cache) return notice(age(), [t('Refresh the catalogue first.', 'ابتدا فهرست را به‌روز کنید.')])
    const id = toolId(
      await menu(
        t('Compatibility by tool', 'سازگاری با ابزار'),
        ids.map((id) => [id, labels[id]]),
        [base(c), offline ? age() : live],
      ),
    )
    const model = await menu(
      labels[id],
      cache.models.map((m) => [m, m, stateLabel(compatibility(c, id, m))]),
      [offline ? age() : live],
      true,
    )
    const state = compatibility(c, id, model)
    const info = [model, stateLabel(state), base(c)]
    if (offline || state !== 'unverified') return notice(labels[id], info)
    await verifyOne(id, model)
    rememberCatalogue(c, true)
    await apply(plan(c, raw), t('Save verification result', 'ذخیرهٔ نتیجهٔ بررسی'))
  }
  async function endpoint(first = false): Promise<boolean> {
    const descriptions: Record<Gateway, string> = {
      current: t('Legacy / Compatibility', 'سازگاری با نسخه‌های قبل'),
      api: t('Canonical API', 'درگاه اصلی'),
      ir2: t('IR2 Gateway', 'درگاه دوم ایران'),
    }
    const selected = await menu(
      t('Connection', 'اتصال'),
      [
        ...gatewayIds.map<Choice>((id) => [id, new URL(gateways[id]).host, descriptions[id]]),
        ['custom', t('Custom URL', 'نشانی دلخواه')],
      ],
      [
        t('Current', 'فعلی') + '  ' + base(c),
        ...(first ? [t('Welcome to G-CAT', 'به دستیار کدنویسی جی‌کت خوش آمدید')] : []),
        ...(first && risk && fa() ? ['اگر متن ناخواناست، برای رفع مشکل F را بزنید.'] : []),
      ],
      false,
      c.baseUrlOverride ? 'custom' : c.plan,
      first,
    )
    if (first && ['fix', 'test', 'session-en', 'persian-enable'].includes(selected)) {
      if (selected === 'persian-enable') {
        await togglePersian(true)
        return true
      }
      if (selected !== 'session-en') await page(selected)
      return endpoint(true)
    }
    if (selected === 'custom') {
      c.baseUrlOverride = await input('HTTPS base URL', [], false, c.baseUrlOverride)
      await confirm(t('Trust this gateway?', 'به این درگاه اعتماد دارید؟'), [
        t('Your key will be sent to ', 'کلید شما به این نشانی فرستاده می‌شود  ') + base(c),
      ])
    } else if (gatewayIds.includes(selected as Gateway)) {
      const plan = selected as Gateway
      if (c.baseUrlOverride)
        await confirm(t('Clear custom endpoint?', 'نشانی سفارشی حذف شود؟'), [
          base(c),
          t('Switch to ', 'تغییر به  ') + gateways[plan],
        ])
      endpointOptions(c, { plan, clearBaseUrl: true })
    }
    return false
  }
  async function validate(autoSelect = true) {
    live = ''
    probed = ''
    verified = ''
    const r = await busy(t('Checking connection', 'بررسی اتصال'), () => check(c))
    if (!r.ok) throw Error(base(c) + '/v1 · ' + r.message)
    verified = base(c) + key(c)
    live = translated(r.message)
    if (autoSelect && !c.model) choose(c, catalogue(c)[0])
  }
  async function auth() {
    checkSavedKey(c, base(original))
    if (envKey()) {
      await confirm(t('Use environment key?', 'استفاده از کلید محیطی؟'), [
        base(c) + '/v1',
        'GCAT_API_KEY / GCAT_KEY',
        t('Unset it to replace a saved key.', 'برای تغییر کلید ذخیره‌شده متغیر محیطی را پاک کنید.'),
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
            ? t('★ Favorite', '★ علاقه‌مندی')
            : c.recent.includes(m)
              ? t('Recent', 'اخیر')
              : m.startsWith('gcat-')
                ? 'G-CAT'
                : m.includes('/')
                  ? m.split('/')[0]
                  : t('Other', 'سایر'),
        ]),
        ['!custom', t('Enter another model ID', 'ورود شناسه مدل دیگر')],
      ],
      [
        source,
        ...(replacement ? [t('Unavailable on ', 'در دسترس نیست در ') + base(c)] : []),
        ...(id && !c.tools.includes(id)
          ? [t('Override for an inactive tool', 'مدل ابزار غیرفعال')]
          : []),
        t('Current  ', 'فعلی  ') + (small ? c.smallModel : id ? modelFor(c, id) : c.model),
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
    if (!models.includes(m)) throw Error(t('Select a listed model ID', 'مدلی از فهرست انتخاب کنید'))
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
    let skipOpen = false
    if (targets.includes('opencode') && fa() && !c.rtl?.engine) {
      const selected = await menu('OpenCode', [
        ['normal', t('Keep standard setup', 'ادامه با تنظیمات عادی')],
        [
          'persian-enable',
          t('[P] Set up Persian and check requirements', 'راه‌اندازی فارسی و بررسی پیش‌نیازها [P]'),
        ],
      ])
      if (selected === 'persian-enable') {
        await fix(true)
        skipOpen = true
      }
    }
    const missing = targets.filter((id) => !(skipOpen && id === 'opencode') && !detect(id))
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
    for (let step = 1; step < 7; ) {
      try {
        if (step === 1 && (await endpoint(true))) return
        if (step === 2) await auth()
        if (step === 3) {
          const m = await menu(
            t('Model setup', 'تنظیم مدل'),
            [
              ['main', t('Choose primary model', 'انتخاب مدل اصلی')],
              ['both', t('Choose primary and lightweight models', 'انتخاب مدل اصلی و سبک')],
            ],
            [live || t('Offline', 'آفلاین')],
          )
          await pick()
          if (m === 'both') await pick(undefined, true)
          await reconcileModels()
        }
        if (step === 4) {
          const selection = await ask({
            title: t('Select tools', 'انتخاب ابزارها'),
            multi: targets,
            options: ids.map((id) => [id, labels[id], detect(id) || t('Not installed', 'نصب نشده')]),
            body: [t('Space toggles each tool', 'با کلید فاصله انتخاب کنید')],
          })
          if (!selection) throw Error(t('Select at least one tool', 'حداقل یک ابزار انتخاب کنید'))
          targets = selection.split(',').map(toolId)
        }
        if (step === 5) {
          targets = await approvedTools(targets)
          await installMissing(targets)
          await credentialChoice(targets)
          if (Object.keys(c.mcpServers).length)
            syncMcp =
              (await menu('MCP', [
                ['no', t('Skip', 'رد کردن')],
                ['yes', t('Sync registered servers', 'همگام‌سازی سرورهای ثبت‌شده')],
              ])) === 'yes'
        }
        if (step === 6) {
          const refresh =
            switching() || c.apiKey !== original.apiKey
              ? [...new Set([...targets, ...c.tools])]
              : targets
          requireModels(c, refresh, true)
          const ready = await approvedTools(refresh)
          await apply(verifiedPlan(c, raw, ready, syncMcp ? 'both' : 'configure'), undefined, true)
          if (flags.dryRun || !targets.length) return
          const next = await menu(
            t('Setup complete', 'راه‌اندازی کامل شد'),
            [
              ['home', t('Open dashboard', 'داشبورد')],
              ...(targets.includes('opencode') && !c.rtl?.engine ? [persianChoice()] : []),
              ['launch', t('Launch ', 'اجرای ') + labels[targets[0]]],
              ['mcp', t('MCP servers', 'سرورهای MCP')],
              ['plugins', t('Plugin marketplace', 'بازار افزونه‌ها')],
              ['exit', t('Exit', 'خروج')],
            ],
            [
              'gcat-helper launch <tool>',
              ...targets.map(
                (id) =>
                  labels[id] +
                  ' · ' +
                  (c.embedded.includes(id) ? t('saved', 'ذخیره‌شده') : credentials[id]),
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
          if (step === 1 || (step === 6 && raw)) throw cancel
          step--
          continue
        }
        await notice(t('Try again', 'تلاش دوباره'), [message(err)], true).catch(() => {
          step = Math.max(1, step - 1)
        })
      }
    }
  }
  const message = (e: unknown) =>
    translated(clean(e instanceof Error ? e.message : 'Operation failed', key(c)))
  async function tool(id: Id) {
    const info = inspect(c, id, !flags.dryRun)
    const op = await menu(
      labels[id],
      [
        ['configure', t('Apply or refresh', 'پیکربندی')],
        ...(id === 'opencode' ? [persianChoice()] : []),
        ['model', t('Change model', 'تغییر مدل')],
        ['launch', t('Launch', 'اجرا')],
        ['probe', t('Test connection', 'آزمون اتصال')],
        ['mcp', 'MCP'],
        ...(id === 'claude' ? [['plugins', t('Plugin marketplace', 'بازار افزونه‌ها')] as Choice] : []),
        ['install', t('Install or update', 'نصب یا به‌روزرسانی')],
        ['remove', t('Remove configuration', 'حذف تنظیمات')],
      ],
      [
        translated(info.version) + '  ·  ' + translated(info.configuration),
        t('Model    ', 'مدل    ') + info.model,
        t('Key      ', 'کلید      ') + translated(info.credential),
        info.path,
        id === 'codex'
          ? 'codex --profile gcat  ·  /model'
          : id === 'opencode'
            ? '/models'
            : id === 'crush'
              ? 'Ctrl+L'
              : '/model',
        ...(c.tools.includes(id) && missing(c, id).length
          ? [t('⚠ Unverified default · review before sync', '⚠ مدل پیش‌فرض بررسی نشده است')]
          : []),
      ],
    )
    if (op.startsWith('persian-')) return togglePersian(op === 'persian-enable')
    if (op === 'plugins') return market()
    if (op === 'mcp') return mcp(id)
    if (op === 'launch') {
      const a = await menu(
        labels[id],
        [
          ['go', t('Launch', 'اجرا')],
          ['sync', t('Refresh models and launch', 'به‌روزرسانی مدل‌ها و اجرا')],
        ],
        [age()],
      )
      if (a === 'sync') {
        await validate()
        if (!(await approvedTools([id])).length) return
        rememberCatalogue(c, true)
        await apply(verifiedPlan(c, raw, [id]))
      }
      return external(() => launch(c, id))
    }
    if (op === 'probe') return diagnostics(id)
    if (op === 'install') {
      await confirm(t('Install globally?', 'برای همهٔ پروژه‌ها نصب شود؟'), [
        'npm install -g ' + packages[id],
      ])
      await external(() => install(id, true))
      detect(id, true)
      return
    }
    if (op !== 'remove') await validate()
    if (op === 'model') await pick(id)
    if (op !== 'remove') {
      requireModels(c, [id])
      if (!(await approvedTools([id])).length) return
    }
    if (op === 'configure') {
      await installMissing([id])
      await credentialChoice([id])
    }
    await apply(op === 'remove' ? plan(c, raw, [id], 'remove') : verifiedPlan(c, raw, [id]))
  }

  async function diagnostics(id?: Id) {
    if (id)
      await confirm(t('Inference test', 'آزمون پاسخ‌گویی'), [
        labels[id] + ' / ' + modelFor(c, id),
        t(
          '⚠ Sends a short request that may consume credit.',
          '⚠ ارسال درخواست کوتاه ممکن است هزینه داشته باشد.',
        ),
      ])
    if (flags.dryRun && id)
      return notice(t('Dry run', 'پیش‌نمایش'), [
        t('Skip inference test', 'درخواست آزمایشی ارسال نمی‌شود'),
      ])
    const r = await busy(t('Running diagnostics', 'بررسی وضعیت'), () => doctor(c, id))
    verified = base(c) + key(c)
    live = translated(r.gateway)
    if (id) probed = r.inferenceOk ? '✓ ' + r.inference : '⚠ ' + r.inference
    await notice(
      t('Diagnostics', 'وضعیت اتصال'),
      [
        translated(r.gateway),
        translated(r.inference),
        'Node ' + r.node,
        ...r.details.map(
          (d) => d.name + '  ' + translated(d.version) + ' · ' + translated(d.configuration),
        ),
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
      'MCP  /  ' + (id ? labels[id] : t('Servers', 'سرورها')),
      [
        ['!add', t('Add server', 'افزودن سرور')],
        ['!preset', t('Public catalogue', 'فهرست عمومی')],
        ['!sync', t('Sync registry', 'همگام‌سازی')],
        ...listing.registry.map<Choice>((s) => [
          s.name,
          s.name,
          translated(enabled(c, s.name, id) ? s.type : 'Disabled'),
        ]),
      ],
      listing.found
        .filter((f) => !id || id === f.id)
        .map((f) => labels[f.id] + '  ' + (f.error || f.servers.join(', ') || '—')),
      true,
    )
    if (op === '!sync') {
      if (!targets.length) throw Error(t('Configure a tool first', 'ابتدا یک ابزار را پیکربندی کنید'))
      return apply(plan(c, raw, targets, 'sync'))
    }
    let name = op
    if (op === '!preset') {
      name = await menu(t('Public MCP servers', 'سرورهای عمومی MCP'), Object.entries(presets), [
        t('Separate authentication may be required.', 'ممکن است به ورود جداگانه نیاز باشد.'),
      ])
      if (c.mcpServers[name]) throw Error(t('Already registered', 'قبلاً ثبت شده است'))
      c.mcpServers[name] = { type: 'remote', url: presets[name] }
    } else {
      const add = op === '!add'
      if (add) {
        name = serverName(await input('Server name'))
        if (c.mcpServers[name]) throw Error(t('Already registered', 'قبلاً ثبت شده است'))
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
          t('Transport', 'روش اتصال'),
          [
            ['remote', t('Remote HTTP', 'راه دور با HTTP')],
            ['local', t('Local stdio', 'محلی با stdio')],
          ],
          [
            t('⚠ Only enable a trusted server.', '⚠ فقط سرور مورد اعتماد را فعال کنید.'),
            t('Credentials here are saved in plain text.', 'اطلاعات ورود بدون رمزگذاری ذخیره می‌شود.'),
          ],
        )
        const dict = async (title: string) => {
          const s = await input(
            title,
            [
              t(
                'Optional JSON object · blank keeps existing values',
                'شیء JSON اختیاری است. برای حفظ مقادیر قبلی خالی بگذارید.',
              ),
            ],
            true,
          )
          try {
            return s ? JSON.parse(s) : undefined
          } catch {
            throw Error(t('Invalid JSON', 'دادهٔ JSON نامعتبر است'))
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
            t('Command', 'دستور'),
            [],
            false,
            current?.type === 'local' ? current.command : '',
          )
          const rawArgs = await input('Arguments · JSON array', [], true)
          let args: string[]
          try {
            args = rawArgs ? JSON.parse(rawArgs) : current?.type === 'local' ? current.args : []
          } catch {
            throw Error(t('Invalid arguments', 'آرگومان‌ها نامعتبرند'))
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
    const available = await busy(t('Claude Code / Plugins', 'افزونه‌های Claude Code'), plugins)
    const op = await menu(
      t('Plugin marketplace', 'افزونه‌ها'),
      [
        ['!official', t('Register official marketplace', 'افزودن بازار رسمی')],
        ['!gcat', t('Register G-CAT marketplace', 'افزودن بازار جی‌کت')],
        ...available.map<Choice>((p) => [p.id, p.id, translated(p.state)]),
      ],
      [t('Claude Code · user scope', 'افزونه‌های کاربر در Claude Code')],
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
        ops.map((x) => [x, translated(x)]),
        [translated(p.state), p.description, t('Source · ', 'منبع · ') + id.split('@')[1]],
      )
    }
    await confirm('Claude Code / ' + translated(action), [
      id,
      t('Only install plugins from trusted sources.', 'افزونه‌ها را فقط از منابع معتبر نصب کنید.'),
    ])
    await external(() => changePlugin(action, id))
  }
  async function page(p: string): Promise<void | boolean> {
    if (ids.includes(p as Id)) return tool(toolId(p))
    switch (p) {
      case 'fix':
        return symptoms(false)
      case 'test':
        return typing(false)
      case 'terminal-doctor':
        if (flags.undo) {
          const preview = undo(flags.undo, true)
          await confirm(
            t('Undo Persian repairs?', 'تغییرات فارسی بازگردانده شوند؟'),
            preview.actions.map(translated),
          )
          undo(flags.undo, false, true)
          await notice(t('Undo complete', 'تغییرات بازگردانده شد'), [])
        } else if (flags.symptom) await fix(flags.tool === 'opencode', flags.symptom)
        else await symptoms(flags.tool === 'opencode')
        return
      case 'welcome':
        return setup()
      case 'key':
        await auth()
        await reconcileModels()
        break
      case 'session-en':
        recovery = true
        return
      case 'language':
        return preferences()
      case 'rtl-enable':
        return setupRtl(flags.local)
      case 'persian-enable':
      case 'persian-disable':
        return togglePersian(p === 'persian-enable')
      case 'calibrate':
        if (await language()) return
        if ((await apply(plan(c, raw))) && c.lang === 'fa') {
          renderer = c.render
          remember(c.render)
        }
        return
      case 'account': {
        const a = await menu(
          t('Account', 'حساب کاربری'),
          [
            ['key', t('Change or validate API key', 'بررسی یا تغییر کلید')],
            ['endpoint', t('Change endpoint', 'تغییر نشانی')],
            ['revoke', t('Forget saved key', 'پاک کردن کلید')],
          ],
          [base(c), credential()],
        )
        if (a === 'revoke') {
          live = ''
          return apply(
            revoke(c, raw),
            t(
              'Forget key and disconnect tools using saved copies',
              'پاک کردن کلید و قطع اتصال ابزارهای دارای نسخهٔ ذخیره‌شده',
            ),
          )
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
            ['browse', t('Browse and verify', 'مشاهده و بررسی مدل‌ها')],
            ['offline', t('Browse saved catalogue', 'مشاهدهٔ آفلاین')],
            ['refresh', t('Refresh and sync tools', 'به‌روزرسانی فهرست ابزارها')],
          ],
          [c.model || t('Auto', 'خودکار'), c.smallModel || '—', age()],
        )
        if (a === 'browse' || a === 'offline') return browse(a === 'offline')
        if (a === 'refresh') {
          await validate()
          rememberCatalogue(c, true)
          return apply(verifiedPlan(c, raw, await approvedTools(c.tools)))
        }
        if (a === 'favorites') {
          const result = await ask({
            title: t('Favorites', 'علاقه‌مندی‌ها'),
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
          ids.map((id) => [
            id,
            labels[id],
            detect(id) ? translated(status(c, id)) : t('Install', 'نصب'),
          ]),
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
          ['fix', t('[F] Persian compatibility', 'بررسی نمایش فارسی [F]')],
          ['doctor', t('Run health check', 'بررسی وضعیت')],
          ['restore', t('Restore backup', 'بازیابی نسخه پشتیبان')],
          ...ids.map<Choice>((id) => [id, t('Test', 'آزمون') + ' ' + labels[id]]),
        ])
        if (a === 'fix') return symptoms(false)
        if (a === 'doctor') return diagnostics()
        if (a !== 'restore') return diagnostics(toolId(a))
        const backups = listBackups()
        if (!backups.length)
          return notice(t('Recovery', 'بازیابی'), [t('No backups yet', 'نسخهٔ پشتیبانی وجود ندارد')])
        const id = await menu(
          t('Restore backup', 'بازیابی پشتیبان'),
          backups.map((b) => [b, b.slice(0, 23), b.slice(-6)]),
          [
            t(
              'Restores the affected files, including old credentials.',
              'فایل‌ها به همراه کلیدهای قبلی بازیابی می‌شوند.',
            ),
          ],
        )
        return apply(backup(id), t('Restore / ', 'بازیابی / ') + id.slice(0, 23))
      }
      case 'exit':
        quit = true
        return
    }
    requireModels(c, c.tools, true)
    await apply(
      verifiedPlan(c, raw, await approvedTools(c.tools)),
      undefined,
      p === 'key' || p === 'account',
    )
  }
  try {
    if (entry === 'terminal-doctor') {
      try {
        await page(entry)
      } catch (e) {
        if (e !== cancel) throw e
      }
      return
    }
    if (fa() && entry !== 'calibrate' && !entry.startsWith('persian-') && initialDisplay === 'pending') {
      try {
        const before = { lang: c.lang, render: c.render }
        if ((await language()) && !recovery) return
        if (c.lang === 'en') recovery = true
        if (!recovery) renderer = c.render
        if (!flags.dryRun) remember(recovery ? 'unchecked' : c.render)
        Object.assign(c, before)
      } catch (e) {
        if (e === cancel) return
        throw e
      }
    }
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
              persianChoice(),
              ['models', t('Models and routing', 'مدل‌ها و مسیریابی')],
              ['account', t('API key and account', 'کلید و حساب کاربری')],
              ['mcp', t('MCP servers', 'سرورها')],
              ['plugins', t('Plugin marketplace', 'افزونه‌ها')],
              ['diagnostics', t('Diagnostics and recovery', 'بررسی و بازیابی')],
              ['language', t('Persian, RTL and language', 'فارسی و راست‌چین'), 'English'],
              ['welcome', t('Run setup again', 'راه‌اندازی دوباره')],
              ['exit', t('Exit', 'خروج')],
            ],
            [
              ...(flash ? [flash] : []),
              ...(risk && fa() ? ['اگر متن ناخواناست، برای رفع مشکل F را بزنید.'] : []),
              base(c) + '   ' + credential(),
              (c.model || t('Auto', 'خودکار')) + '   ' + connection(),
              age(),
              ...ids.map(
                (id) =>
                  labels[id].padEnd(16) +
                  (detect(id) === 'installed'
                    ? t('Installed', 'نصب شده')
                    : detect(id) || t('Not installed', 'نصب نشده')
                  ).padEnd(17) +
                  (c.tools.includes(id)
                    ? translated(status(c, id)) + (missing(c, id).length ? ' ⚠' : '')
                    : '—'),
              ),
            ],
          )
          atHome = false
          flash = ''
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
