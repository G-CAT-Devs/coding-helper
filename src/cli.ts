import { Command, Option } from 'commander'
import { createInterface } from 'node:readline'
import {
  load,
  key,
  envKey,
  setSavedKeyAccess,
  ids,
  toolId,
  base,
  gatewayIds,
  endpointOptions,
  accountModels,
  checkSavedKey,
  requireModels,
  choose,
  validModel,
  serverName,
  setEnabled,
  check,
  clean,
  version,
  catalogue,
  type Config,
  type Id,
} from './config.js'
import { install, launch, validateServer } from './tools.js'
import { plan, backup, doctor, summary, inspect, inventory, revoke } from './service.js'
import { listBackups, Transaction } from './storage.js'
import { plugins, changePlugin } from './plugins.js'

const collect = (value: string, all: string[] = []) => [...all, value]
const program = new Command()
  .name('gcat-helper')
  .description('G-CAT Coding Helper · manage Claude Code, Codex, OpenCode, Crush and Factory Droid')
  .version(version, '-v, --version')
  .argument('[command]')
  .argument('[args...]')
  .option('--dry-run', 'Preview without changes')
  .option('--yes', 'Use defaults without prompts')
  .option('--force', 'Approve previously reviewed configuration conflicts')
  .option('--json', 'Structured output')
  .option('--no-color')
  .option('--probe', 'Send a billable inference test')
  .addOption(new Option('--lang <lang>').choices(['en', 'fa']))
  .addOption(new Option('--plan <plan>', 'Gateway preset').choices(gatewayIds))
  .addOption(new Option('--wire-api <api>').choices(['responses']))
  .option('--base-url <url>')
  .option('--clear-base-url', 'Clear the custom endpoint and use the selected plan')
  .option('--details', 'Include known context lengths in models')
  .option('--allow-billable', 'Consent to one potentially billable probe')
  .option('--model <id>')
  .option('--small-model <id>')
  .option('--clear-small-model', 'Remove the lightweight model during auth or init')
  .option(
    '--clear-override <tool>',
    'Inherit the primary model during auth or init (repeatable)',
    collect,
  )
  .option('--tool-model <tool=id>', 'Choose a per-tool model during auth or init (repeatable)', collect)
  .option('--search <query>')
  .option('--tool <id>')
  .option('--command <name>')
  .option('--args <args>')
  .option('--url <url>')
  .option('--headers <json>')
  .option('--env <json>')
  .option('--key-stdin', 'Read a key for auth or a read-only models lookup')
  .option('--save-in-claude', 'Explicitly store a saved key in Claude Code settings')
  .option('--save-in-opencode', 'Allow direct OpenCode launches via a private plaintext helper key file')
  .option('--no-save-in-opencode', 'Remove the private OpenCode key file and use GCAT_API_KEY')
  .addHelpText(
    'after',
    [
      '',
      'Run without a command to open the dashboard.',
      '  init | enter [tool] | status | doctor [--probe --allow-billable --tool <id>]',
      '  lang show | lang set en|fa',
      '  auth [key | --key-stdin | --plan current|api|ir2 | revoke | reload <tool>]',
      '  models [--search text] | tools | install <tools...> | update <tools...>',
      '  configure [tools...] [--model id] | unconfigure <tools...> | launch <tool>',
      '  mcp list | add <name> --command cmd [--args JSON] | add <name> --url URL',
      '  mcp enable|disable|remove <name> | sync [--tool id]',
      '  plugins list | register gcat|official | install|enable|disable|update|uninstall <plugin@marketplace>',
      '  backup list | restore <id> --yes | env (prints secrets)',
      '  Tools: ' + ids.join(', '),
    ].join('\n'),
  )
function display(x: any, depth = 0): string {
  if (x === null || typeof x !== 'object') return String(x)
  if (Array.isArray(x)) return x.map((v) => display(v, depth)).join('\n')
  return Object.entries(x)
    .map(
      ([k, v]) =>
        '  '.repeat(depth) + k + ': ' + (typeof v === 'object' ? '\n' : '') + display(v, depth + 1),
    )
    .join('\n')
}
async function lines() {
  const input = createInterface({ input: process.stdin, terminal: false })
  const rows: string[] = []
  for await (const line of input) rows.push(line.trim())
  return rows
}
export async function main(argv = process.argv.slice(2)) {
  program.parse(argv, { from: 'user' })
  const f = program.opts()
  if (!f.color) process.env.NO_COLOR = '1'
  let secret = ''
  const out = (x: unknown) => console.log(clean(f.json ? JSON.stringify(x) : display(x), secret))
  const fail = (e: unknown) => {
    process.exitCode = 1
    const error = clean(e instanceof Error ? e.message : 'Operation failed', secret)
    console.error(f.json ? JSON.stringify({ error }) : error)
  }
  try {
    let [cmd, ...args] = program.args
    if (cmd === 'help') return program.outputHelp()
    if (cmd === 'backup') {
      const [action, id] = args
      if (!action || action === 'list') return out(listBackups())
      if (action !== 'restore' || !id || (!f.yes && !f.dryRun))
        throw Error('Use backup restore <id> --dry-run, then --yes')
      return out(backup(id).commit(f.dryRun, f.force))
    }
    const { cfg: c, raw } = load()
    const previousBase = base(c)
    if (f.lang) c.lang = f.lang
    secret = key(c)
    const [sub, name] = args
    const one = () => toolId(f.tool || sub || '')
    const selected = () => (args.length ? args.map(toolId) : f.tool ? [toolId(f.tool)] : c.tools.slice())
    const commit = (tx: Transaction) => {
      const report = tx.commit(f.dryRun, f.force)
      if (base(c) !== previousBase || (cmd === 'auth' && !sub))
        return out({
          ...report,
          endpoint: base(c) + '/v1',
          model: c.model,
          smallModel: c.smallModel,
          overrides: c.overrides,
        })
      out(report)
    }
    const interactive =
      process.stdin.isTTY && process.stdout.isTTY && !f.yes && !f.json && process.env.TERM !== 'dumb'
    const screen = async (page: string) => {
      if (!interactive) throw Error('Interactive mode requires a terminal')
      await (await import('./ui.js')).start(page, f)
    }
    const validate = async (tools: readonly Id[] = [], includeDefaults = false) => {
      const r = await check(c)
      if (!r.ok) throw Error(r.message)
      if (!c.model) choose(c, catalogue(c)[0])
      requireModels(c, tools, includeDefaults)
    }
    endpointOptions(c, f)
    const switching = () => base(c) !== previousBase
    const account = cmd === 'auth' && sub !== 'reload' && sub !== 'revoke'
    const setup = cmd === 'init' || !cmd
    if (!account && !setup && (f.clearSmallModel || f.clearOverride || f.toolModel))
      throw Error('Use auth or init to change saved model choices')
    if (
      switching() &&
      !account &&
      !setup &&
      !['configure', 'models', 'status', 'doctor', 'env', 'tools'].includes(cmd!)
    )
      throw Error('Switch gateways with auth before using this command')
    if (account || setup) accountModels(c, f)
    else if (f.smallModel) c.smallModel = validModel(f.smallModel)
    if (f.saveInClaude) setSavedKeyAccess(c, 'claude', true)
    if (f.saveInOpencode !== undefined) {
      if (cmd !== 'configure' || !selected().includes('opencode'))
        throw Error('Use configure opencode with --save-in-opencode or --no-save-in-opencode')
      setSavedKeyAccess(c, 'opencode', f.saveInOpencode)
    }
    if (f.keyStdin) {
      if ((!account && cmd !== 'models') || sub)
        throw Error('Use auth --key-stdin or models --key-stdin')
      if (envKey()) throw Error('Unset the environment key before supplying a different key')
      if (process.stdin.isTTY) throw Error('Pipe a key or use masked interactive auth')
      c.apiKey = (await lines())[0]
      if (!c.apiKey) throw Error('Empty key')
      secret = c.apiKey
    }
    switch (cmd) {
      case 'enter':
        return await screen(sub ? toolId(sub) : 'home')
      case undefined:
      case 'init': {
        if (interactive)
          return await screen(cmd === 'init' || !raw ? 'welcome' : switching() ? 'key' : 'home')
        if (!f.yes && process.stdin.isTTY)
          throw Error('Use an interactive terminal or pass --yes for unattended setup')
        let piped: Id[] | undefined
        if (!f.yes && !process.stdin.isTTY) {
          const input = await lines()
          if (!input.length) throw Error('Run in a terminal, use --yes or pipe setup answers')
          c.lang = input.shift() === '2' ? 'fa' : 'en'
          const preset = input.shift()
          if (!f.plan)
            endpointOptions(c, { plan: preset === '3' ? 'ir2' : preset === '2' ? 'api' : 'current' })
          if (!key(c)) c.apiKey = input.shift() || ''
          f.model = input.shift() || f.model
          piped = (input.shift() || 'claude').split(/[,\s]+/).map(toolId)
        }
        secret = key(c)
        if (piped && f.model) choose(c, f.model)
        checkSavedKey(c, previousBase)
        const selectedTools = f.tool ? [one()] : (piped ?? (c.tools.length ? c.tools : ['claude' as Id]))
        const tools = switching() ? [...new Set([...c.tools, ...selectedTools])] : selectedTools
        if (!f.dryRun) await validate(switching() ? ids : tools, true)
        return commit(plan(c, raw, tools, 'both'))
      }
      case 'lang':
        if (!sub || sub === 'show') return out(c.lang)
        if (sub !== 'set' || !['en', 'fa'].includes(name)) throw Error('Use lang set en|fa')
        c.lang = name as Config['lang']
        return commit(plan(c, raw))
      case 'auth': {
        if (sub === 'revoke') return commit(revoke(c, raw))
        if (sub === 'reload') {
          const tools = [toolId(name)]
          if (!f.dryRun) await validate(tools)
          return commit(plan(c, raw, tools))
        }
        if (!sub && !f.keyStdin && interactive && !f.dryRun) return await screen('key')
        if (sub) {
          if (envKey()) throw Error('Unset the environment key before saving a different key')
          c.apiKey = sub
        }
        secret = key(c)
        checkSavedKey(c, previousBase)
        if (!f.dryRun) await validate(ids, true)
        return commit(plan(c, raw, c.tools))
      }
      case 'status':
        return out(summary(c))
      case 'tools':
        return out(ids.map((id) => inspect(c, id, !f.dryRun)))
      case 'models': {
        await validate()
        const models = catalogue(c).filter((m) =>
          m.toLowerCase().includes((f.search || '').toLowerCase()),
        )
        return out(
          f.details
            ? models.map((id) => ({ id, context_length: c.cache?.context?.[id] ?? null }))
            : models,
        )
      }
      case 'configure':
      case 'unconfigure': {
        let tools = selected()
        if (!tools.length) throw Error('Select one or more tools')
        if (cmd === 'configure') {
          if (f.model) {
            if (!c.model) choose(c, f.model)
            for (const id of tools) choose(c, f.model, id)
          }
          checkSavedKey(c, previousBase)
          if (switching()) tools = [...new Set([...c.tools, ...tools])]
          if (!f.dryRun) await validate(switching() ? ids : tools, switching() || !!f.smallModel)
        }
        return commit(plan(c, raw, tools, cmd === 'configure' ? 'configure' : 'remove'))
      }
      case 'update':
      case 'install':
      case 'launch': {
        const tools = cmd === 'launch' ? [one()] : [...new Set(selected())]
        if (!tools.length) throw Error('Select a tool')
        for (const id of tools)
          if (!f.dryRun) cmd === 'launch' ? launch(c, id) : install(id, cmd === 'update')
        return out({ dryRun: !!f.dryRun, action: cmd, tools })
      }
      case 'mcp': {
        if (!sub || sub === 'list') return out(inventory(c))
        const targets = f.tool ? [one()] : c.tools
        if (sub === 'sync') {
          if (!targets.length) throw Error('Choose a target with --tool')
          return commit(plan(c, raw, targets, 'sync'))
        }
        if (!name) throw Error('MCP server name required')
        serverName(name)
        if (sub === 'add') {
          if (!!f.command === !!f.url) throw Error('Choose --command or --url')
          const parse = (v: string) => {
            try {
              return JSON.parse(v)
            } catch {
              throw Error('Invalid MCP JSON')
            }
          }
          c.mcpServers[name] = validateServer(
            f.url
              ? { type: 'remote', url: f.url, headers: f.headers ? parse(f.headers) : undefined }
              : {
                  type: 'local',
                  command: f.command,
                  args: f.args?.startsWith('[') ? parse(f.args) : f.args?.trim().split(/\s+/) || [],
                  env: f.env ? parse(f.env) : undefined,
                },
          )
          return commit(plan(c, raw))
        }
        if (!c.mcpServers[name] || !['enable', 'disable', 'remove'].includes(sub))
          throw Error('Unknown MCP server or action')
        if (sub === 'remove' && f.tool)
          throw Error('Use mcp disable --tool to remove a server from one tool')
        setEnabled(c, name, sub !== 'disable', f.tool ? one() : undefined)
        if (sub === 'remove') delete c.mcpServers[name]
        return commit(plan(c, raw, targets, 'sync', name))
      }
      case 'plugins': {
        if (!sub || sub === 'list') return out(plugins())
        return out({ action: changePlugin(sub, name || '', f.dryRun), dryRun: !!f.dryRun })
      }
      case 'doctor': {
        if (f.probe && f.dryRun) return out({ dryRun: true, probe: toolId(f.tool || 'opencode') })
        if (f.probe && !f.allowBillable)
          throw Error('Inference may consume credit. Add --allow-billable to confirm.')
        if (f.probe && f.model) choose(c, f.model, toolId(f.tool || 'opencode'))
        const r = await doctor(c, f.probe ? toolId(f.tool || 'opencode') : undefined)
        if (!r.ok) process.exitCode = 1
        return out(r)
      }
      case 'env': {
        if (!secret) throw Error('API key required')
        const vars = {
          GCAT_API_KEY: secret,
          OPENAI_BASE_URL: base(c) + '/v1',
          OPENAI_API_KEY: secret,
          ANTHROPIC_BASE_URL: base(c),
          ANTHROPIC_AUTH_TOKEN: secret,
          ...(c.model ? { ANTHROPIC_MODEL: c.model } : {}),
        }
        if (f.dryRun) return out(Object.keys(vars))
        return console.log(
          f.json
            ? JSON.stringify(vars)
            : Object.entries(vars)
                .map(([k, v]) => 'export ' + k + "='" + v.replaceAll("'", "'\\''") + "'")
                .join('\n'),
        )
      }
      default:
        throw Error('Unknown command. Run gcat-helper --help')
    }
  } catch (err) {
    fail(err)
  }
}
