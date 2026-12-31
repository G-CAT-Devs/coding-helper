export function frames(tool) {
  const args = JSON.stringify({ ok: true })
  const call = { name: 'gcat_verify', arguments: args }
  const messages =
    tool === 'claude'
      ? [
          {
            type: 'content_block_start',
            index: 0,
            content_block: { type: 'tool_use', id: 'tool1', name: call.name },
          },
          {
            type: 'content_block_delta',
            index: 0,
            delta: { type: 'input_json_delta', partial_json: args },
          },
          { type: 'content_block_stop', index: 0 },
          { type: 'message_delta', delta: { stop_reason: 'tool_use' } },
          { type: 'message_stop' },
        ]
      : tool === 'codex'
        ? [
            {
              type: 'response.completed',
              response: {
                status: 'completed',
                id: 'r',
                output: [{ type: 'function_call', call_id: 'c', ...call }],
              },
            },
          ]
        : [
            { choices: [{ delta: { tool_calls: [{ id: 'tool1', index: 0, function: call }] } }] },
            { choices: [{ delta: {}, finish_reason: 'tool_calls' }] },
            '[DONE]',
          ]
  return messages
    .map((x) => 'data: ' + (typeof x === 'string' ? x : JSON.stringify(x)) + '\r\n\r\n')
    .join('')
}
