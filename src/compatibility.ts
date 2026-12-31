import {
  activeCache,
  base,
  denial,
  key,
  modelFor,
  scope,
  validModel,
  type Config,
  type Id,
} from './config.js'
import { hash } from './storage.js'

export const protocol = (id: Id) =>
  id === 'codex' ? 'responses' : id === 'claude' ? 'messages' : 'chat/completions'
type Review = {
  base: string
  model: string
  tool: Id
  protocol: ReturnType<typeof protocol>
  compatible: boolean
  evidence: string
  date: string
}
// Add records only after review of a real client trace. An ID, provider mapping
// or passing catalogue request is insufficient evidence.
export const reviewed: readonly Review[] = []
export const proofId = (c: Config, tool: Id, model: string) =>
  hash(['stream-tool-v1', scope(c), tool, protocol(tool), model])
export function compatibility(c: Config, tool: Id, model: string) {
  if (!activeCache(c)?.models.includes(model)) return 'unavailable'
  const record = reviewed.find(
    (r) => r.base === base(c) && r.model === model && r.tool === tool && r.protocol === protocol(tool),
  )
  if (record) return record.compatible ? 'verified' : 'incompatible'
  return c.proofs?.[proofId(c, tool, model)] ? 'verified' : 'unverified'
}
export function eligible(c: Config, tool: Id) {
  return (activeCache(c)?.models ?? []).filter((m) => compatibility(c, tool, m) === 'verified')
}
export function missing(c: Config, tool: Id) {
  const required = [modelFor(c, tool)]
  if (c.smallModel && ['opencode', 'crush', 'claude'].includes(tool)) required.push(c.smallModel)
  return [...new Set(required)].filter((m) => compatibility(c, tool, m) !== 'verified')
}
export function requireVerified(c: Config, tool: Id) {
  const model = missing(c, tool)[0]
  if (model)
    throw Error(
      'No verification for ' +
        tool +
        ' / ' +
        model +
        '. Use models verify --tool ' +
        tool +
        ' --model ' +
        model +
        ' --allow-billable (may consume credit), or skip this tool.',
    )
  return eligible(c, tool)
}

const name = 'gcat_verify'
const parameters = {
  type: 'object',
  properties: { ok: { type: 'boolean' } },
  required: ['ok'],
  additionalProperties: false,
}
const prompt = 'Call gcat_verify once with ok set to true.'
const fn = { name, description: 'Check tool call support', parameters }
function body(tool: Id, model: string) {
  const common = { model: validModel(model), stream: true }
  const messages = [{ role: 'user', content: prompt }]
  if (tool === 'codex')
    return {
      ...common,
      input: prompt,
      store: false,
      max_output_tokens: 128,
      tools: [{ type: 'function', ...fn }],
      tool_choice: { type: 'function', name },
    }
  if (tool === 'claude')
    return {
      ...common,
      messages,
      max_tokens: 128,
      tools: [{ name, description: fn.description, input_schema: parameters }],
      tool_choice: { type: 'tool', name },
    }
  return {
    ...common,
    messages,
    max_tokens: 128,
    tools: [{ type: 'function', function: fn }],
    tool_choice: { type: 'function', function: { name } },
  }
}
function valid(args: unknown) {
  const obj = typeof args === 'string' ? JSON.parse(args) : args
  return !!obj && obj.ok === true && Object.keys(obj).length === 1
}

// Some gateways report denials in a JSON envelope even on a 200 stream request.
// Bound the error body and keep the server's prose out of terminal output.
async function errorBody(response: Response) {
  const reader = response.body?.getReader()
  if (!reader) return
  const decoder = new TextDecoder()
  let raw = ''
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) return JSON.parse(raw + decoder.decode())
      if (raw.length + part.value.length > 65536) return
      raw += decoder.decode(part.value, { stream: true })
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

// Consume bounded SSE frames. Never execute calls or expose the response body.
async function toolStream(response: Response, tool: Id) {
  if (!response.body || !/^text\/event-stream\b/i.test(response.headers.get('content-type') || ''))
    return false
  const reader = response.body.getReader(),
    decoder = new TextDecoder()
  let pending = '',
    size = 0,
    method = '',
    args = '',
    callId = '',
    finished = false,
    block = false,
    index = -1
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) return false
      size += part.value.length
      if (size > 1024 * 1024) return false
      pending += decoder.decode(part.value, { stream: true })
      const frames = pending.split(/\r?\n\r?\n/)
      pending = frames.pop()!
      for (const frame of frames) {
        const data = frame
          .split(/\r?\n/)
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trimStart())
          .join('\n')
        if (!data) continue
        if (data === '[DONE]')
          return (
            tool !== 'codex' &&
            tool !== 'claude' &&
            finished &&
            !!callId &&
            method === name &&
            valid(args)
          )
        const event = JSON.parse(data)
        const error = event.error ?? event.response?.error
        if (error || event.type === 'error' || /^event:\s*error\s*$/m.test(frame))
          return denial(response.status, error ?? event)
        if (['response.failed', 'response.incomplete'].includes(event.type)) return false
        if (tool === 'codex') {
          if (event.type === 'response.completed') {
            const r = event.response
            return !!(
              typeof r?.id === 'string' &&
              r.id &&
              r.status === 'completed' &&
              Array.isArray(r.output) &&
              r.output.some(
                (p: any) =>
                  p.type === 'function_call' &&
                  typeof p.call_id === 'string' &&
                  p.call_id &&
                  p.name === name &&
                  typeof p.arguments === 'string' &&
                  valid(p.arguments),
              )
            )
          }
        } else if (tool === 'claude') {
          if (event.type === 'content_block_start' && event.content_block?.type === 'tool_use') {
            if (callId || !Number.isInteger(event.index) || event.index < 0) return false
            method = event.content_block.name
            callId = event.content_block.id
            index = event.index
          }
          if (event.index === index && event.delta?.type === 'input_json_delta') {
            if (!callId || block || event.type !== 'content_block_delta') return false
            args += event.delta.partial_json
          }
          if (event.index === index && event.type === 'content_block_stop') block = true
          if (event.type === 'message_delta') finished = event.delta?.stop_reason === 'tool_use'
          if (event.type === 'message_stop')
            return (
              block &&
              finished &&
              typeof callId === 'string' &&
              !!callId &&
              method === name &&
              valid(args)
            )
        } else {
          const choice = event.choices?.[0]
          const call = choice?.delta?.tool_calls?.[0]
          if (call) {
            if (
              finished ||
              call.index !== 0 ||
              choice.delta.tool_calls.length !== 1 ||
              (call.id && (typeof call.id !== 'string' || (callId && callId !== call.id)))
            )
              return false
            callId = call.id || callId
            method += call.function?.name || ''
            args += call.function?.arguments || ''
          }
          if (choice?.finish_reason) finished = choice.finish_reason === 'tool_calls'
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

export async function verify(c: Config, tool: Id, model: string, consent: boolean, fetcher = fetch) {
  if (!consent)
    throw Error('Verification may consume credit. Add --allow-billable to confirm one request.')
  if (!key(c) || !activeCache(c)?.models.includes(validModel(model)))
    throw Error('Select a listed model ID')
  if (compatibility(c, tool, model) === 'incompatible')
    throw Error('Model is incompatible with this tool')
  let response: Response
  try {
    response = await fetcher(base(c) + '/v1/' + protocol(tool), {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(60000),
      headers: {
        Authorization: 'Bearer ' + key(c),
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(tool === 'claude' ? { 'anthropic-version': '2023-06-01' } : {}),
      },
      body: JSON.stringify(body(tool, model)),
    })
  } catch {
    throw Error('Verification connection failed')
  }
  if (
    !response.ok ||
    /^application\/(?:[\w.-]+\+)?json\b/i.test(response.headers.get('content-type') || '')
  ) {
    const data = await errorBody(response).catch(() => null)
    const error = data?.error ?? data?.response?.error
    if (!response.ok || error || data?.type === 'error')
      throw Error('HTTP ' + response.status + ' · ' + denial(response.status, error ?? data))
    throw Error('Incomplete or invalid streamed tool call')
  }
  const result = await toolStream(response, tool).catch(() => false)
  if (typeof result === 'string') throw Error('HTTP ' + response.status + ' · ' + result)
  if (!result) throw Error('Incomplete or invalid streamed tool call')
  ;(c.proofs ??= {})[proofId(c, tool, model)] = new Date().toISOString()
}
