import { useEffect, useState } from 'react'
import { Box, Text, useInput, useStdout } from 'ink'
import width from 'string-width'
import bidiFactory from 'bidi-js'
import shaper from 'arabic-persian-reshaper'
import { version, clean } from './config.js'

const bidi = bidiFactory()
export function persian(s: string) {
  const shaped = shaper.PersianShaper.convertArabic(s)
  return bidi.getReorderedString(shaped, bidi.getEmbeddingLevels(shaped, 'rtl'))
}
export type Choice = [string, string, string?]
export type View = {
  title: string
  body?: string[]
  options?: Choice[]
  input?: 'secret' | 'text'
  initial?: string
  selected?: string
  multi?: string[]
  search?: boolean
  busy?: boolean
  error?: boolean
  fa?: boolean
}
export function splitCells(s: string, w: number) {
  const result: string[] = []
  let line = ''
  for (const ch of clean(s).replace(/\n/g, ' ')) {
    if (width(line + ch) > w) {
      result.push(line)
      line = ''
    }
    line += ch
  }
  result.push(line)
  return result
}
function clip(s: string, w: number) {
  if (w < 2) return ''
  if (width(s) <= w) return s
  return splitCells(s, w - 1)[0] + '…'
}
const linesCount = (v: View) => v.body?.length || 0
const logo = [
  '█▀▀▀  ▄▄  █▀▀▀  ▄▀▀▄  ▀█▀   /\\_/\\',
  '█ ▀█      █     █▀▀█   █   ( •.• )',
  '▀▀▀▀      ▀▀▀▀  ▀  ▀   ▀    > ^ <',
]
export function Screen({ view: v, done }: { view: View; done: (answer: string | null) => void }) {
  const { stdout } = useStdout()
  const [, resize] = useState(0)
  const [cursor, move] = useState(() =>
    Math.max(0, v.options?.findIndex(([id]) => id === v.selected) ?? 0),
  )
  const [text, type] = useState(v.initial || '')
  const [filtering, filter] = useState(false)
  const [query, search] = useState('')
  const [checks, toggle] = useState(v.multi || [])
  const [help, show] = useState(false)
  const [offset, scroll] = useState(0)
  const [tick, spin] = useState(0)
  useEffect(() => {
    const refresh = () => resize((n) => n + 1)
    stdout.on('resize', refresh)
    return () => {
      stdout.off('resize', refresh)
    }
  }, [stdout])
  useEffect(() => {
    if (!v.busy) return
    const id = setInterval(() => spin((n) => n + 1), 120)
    return () => clearInterval(id)
  }, [v.busy])
  const rows = stdout.rows || 24,
    cols = stdout.columns || 80
  const w = Math.min(84, Math.max(14, cols - 2))
  const tall = cols >= 72 && rows >= 28
  const framed = !tall && cols >= 68 && rows >= 22 && linesCount(v) <= 5
  const choices = (v.options || []).filter(([id, label, category]) =>
    (id + ' ' + label + ' ' + (category || '')).toLowerCase().includes(query.toLowerCase()),
  )
  const index = Math.min(cursor, Math.max(0, choices.length - 1))
  const lines = (v.body || []).flatMap((s) => splitCells(s, w - 2))
  const available = Math.max(2, rows - (tall ? 18 : framed ? 12 : 10) - (filtering || query ? 1 : 0))
  const height = Math.min(Math.max(0, available - Math.min(choices.length || 1, 4)), lines.length)
  const count = Math.max(1, available - height)
  const start = Math.max(0, index - count + 1)
  const top = Math.max(0, Math.min(offset, lines.length - height))
  const accent = process.env.NO_COLOR !== undefined ? undefined : '#07C983'
  const title = 'G-CAT  /  Coding Helper   v' + version
  useInput((s, k) => {
    if (v.busy) return
    if (help) {
      show(false)
      return
    }
    if (k.escape) {
      if (filtering || query) {
        search('')
        filter(false)
        move(0)
        return
      }
      done(null)
      return
    }
    if (k.pageDown || k.pageUp) {
      scroll(Math.max(0, Math.min(lines.length - height, top + (k.pageDown ? height : -height))))
      return
    }
    if (v.input || filtering) {
      if (k.return) {
        if (filtering) {
          filter(false)
          return
        }
        done(text.trim())
        return
      }
      const set = filtering ? search : type
      if (k.backspace || k.delete) set((x) => Array.from(x).slice(0, -1).join(''))
      else if (k.ctrl && s === 'u') set('')
      else if (!k.ctrl && !k.meta && !k.upArrow && !k.downArrow && !k.leftArrow && !k.rightArrow)
        // Redaction belongs to rendering. Applying it here corrupts pasted keys.
        set((x) => x + s.replace(/[\x00-\x1f\x7f-\x9f]/g, ''))
      move(0)
      return
    }
    if (s === '?') {
      show(true)
      return
    }
    if (s === '/' && v.search) {
      filter(true)
      return
    }
    if (!choices.length) return
    if (k.upArrow || k.downArrow) move((index + choices.length + (k.upArrow ? -1 : 1)) % choices.length)
    const id = choices[index][0]
    if (v.multi && s === ' ') toggle((a) => (a.includes(id) ? a.filter((t) => t !== id) : [...a, id]))
    if (k.return) done(v.multi ? checks.join(',') : id)
  })
  const hint = v.busy
    ? 'Ctrl+C Exit'
    : v.input
      ? 'Enter Confirm   Esc Back   Ctrl+U Clear'
      : filtering
        ? 'Enter Search   Esc Clear'
        : (v.fa ? '↑↓   Enter   Esc   ' : '↑↓ Move  Enter Select  Esc Back') +
          (v.multi ? '  Space Toggle' : '') +
          (v.search ? '  / Search' : '') +
          '  ?'
  return (
    <Box flexDirection="column" width={w}>
      {tall ? (
        <Box
          flexDirection="column"
          alignItems="center"
          borderColor={accent}
          borderStyle="double"
          paddingY={1}
        >
          {logo.map((l) => (
            <Text key={l} color={accent} bold>
              {l}
            </Text>
          ))}
          <Text bold>{title}</Text>
          <Text dimColor>One key. Every coding tool.</Text>
        </Box>
      ) : framed ? (
        <Box borderStyle="round" justifyContent="center" borderColor={accent}>
          <Text bold color={accent}>
            {' /\\_/\\   ' + title}
          </Text>
        </Box>
      ) : (
        <Text color={accent} bold>
          {clip(title, w)}
        </Text>
      )}
      <Box marginTop={1}>
        <Text bold color={v.error ? 'redBright' : accent}>
          {clip('◆  ' + clean(v.title), w)}
        </Text>
      </Box>
      <Text dimColor>{'─'.repeat(w - 1)}</Text>
      {help ? (
        <Text>
          ↑ ↓ Navigate Space Toggle / Filter PgUp PgDn Scroll details Esc Back Ctrl+C Exit • Press any
          key to return
        </Text>
      ) : (
        <>
          {lines.slice(top, top + height).map((l, i) => (
            <Text
              key={i}
              color={
                l.includes('⚠') || l.includes('Changed externally')
                  ? 'yellow'
                  : l.includes('Configured')
                    ? accent
                    : undefined
              }
            >
              {' '}
              {l || ' '}
            </Text>
          ))}
          {lines.length > height && (
            <Text color="yellow">
              {' '}
              PgUp/PgDn {top + 1}–{top + height}/{lines.length}
            </Text>
          )}
          <Box marginTop={1} flexDirection="column">
            {v.busy ? (
              <Text color={accent}>
                {' '}
                {'◴◷◶◵'[tick % 4]} {v.fa ? '…' : 'Working…'}
              </Text>
            ) : v.input ? (
              <Text color={accent}>
                {' '}
                ❯{' '}
                {v.input === 'secret'
                  ? '●'.repeat(Math.min(32, w - 6, text.length))
                  : splitCells(text, w - 6).at(-1)}
                ▏
              </Text>
            ) : (
              <>
                {(filtering || query) && (
                  <Text color={accent}>
                    {' '}
                    / {clip(query, w - 7)}
                    {filtering ? '▏' : ''}
                  </Text>
                )}
                {choices.slice(start, start + count).map(([id, label, detail], i) => {
                  const focused = index === i + start
                  const prefix =
                    (focused ? ' ❯ ' : '   ') + (v.multi ? (checks.includes(id) ? '[✓] ' : '[ ] ') : '')
                  const suffix = detail && width(prefix + label + detail) < w - 3 ? '  ' + detail : ''
                  return (
                    <Text key={id} color={focused ? accent : undefined} bold={focused}>
                      {prefix}
                      {clip(clean(label), w - width(prefix) - 1)}
                      <Text dimColor>{clean(suffix)}</Text>
                    </Text>
                  )
                })}
                {!choices.length && <Text> No matches · Esc</Text>}
                {choices.length > count && (
                  <Text dimColor>
                    {' '}
                    {index + 1} / {choices.length} {clip(clean(choices[index][1]), Math.max(1, w - 16))}
                  </Text>
                )}
              </>
            )}
          </Box>
        </>
      )}
      <Box marginTop={1}>
        <Text dimColor>{clip(hint, w - 1)}</Text>
      </Box>
    </Box>
  )
}
