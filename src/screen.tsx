import { useEffect, useState } from 'react'
import { Box, Text, useInput, useStdout } from 'ink'
import width from 'string-width'
import bidiFactory from 'bidi-js'
import shaper from 'arabic-persian-reshaper'
import { version, clean } from './config.js'

const bidi = bidiFactory()
export function persian(s: string) {
  // Treat ASCII identifiers and paths as LTR runs, including numeric IDs
  // and ISO dates. Remove our isolates before emitting terminal cells.
  const protectedText = s.replace(/[\x21-\x7e]+(?: [\x21-\x7e]+)*/g, (token) =>
    /[A-Za-z0-9]/.test(token) ? '\u2066' + token + '\u2069' : token,
  )
  const shaped = shaper.PersianShaper.convertArabic(protectedText)
  return bidi
    .getReorderedString(shaped, bidi.getEmbeddingLevels(shaped, 'rtl'))
    .replace(/[\u2066\u2069]/g, '')
}
const segmentation = new Intl.Segmenter('fa', { granularity: 'grapheme' })
export function searchKey(text: string) {
  return text
    .toLowerCase()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\u064b-\u065f]/g, '')
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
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
  ascii?: boolean
  shortcuts?: boolean
  sample?: boolean
  compat?: boolean
}
export function splitCells(s: string, w: number, words = false) {
  const result: string[] = []
  let line = ''
  for (const { segment: ch } of segmentation.segment(clean(s).replace(/\n/g, ' '))) {
    if (width(line + ch) > w) {
      const space = words && ch !== ' ' ? line.lastIndexOf(' ') : -1
      if (space > 0) {
        result.push(line.slice(0, space))
        line = line.slice(space + 1)
      } else {
        result.push(line)
        line = ''
        if (words && ch === ' ') continue
      }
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
  const dashboard =
    v.options?.some(([id]) => id === 'language') && v.options.some(([id]) => id === 'welcome')
  const compact = dashboard && rows < 30
  const framed = !tall && cols >= 68 && rows >= 22 && (compact || linesCount(v) <= 5)
  const choices = (v.options || []).filter(([id, label, category]) =>
    searchKey(id + ' ' + label + ' ' + (category || '')).includes(searchKey(query)),
  )
  const index = Math.min(cursor, Math.max(0, choices.length - 1))
  const lines = (compact ? (v.body?.slice(0, 3) ?? []) : v.body || []).flatMap((s) =>
    splitCells(s, w - 2, v.fa && !v.sample),
  )
  const available = Math.max(2, rows - (tall ? 18 : framed ? 12 : 10) - (filtering || query ? 1 : 0))
  const height = Math.min(Math.max(0, available - Math.min(choices.length || 1, 4)), lines.length)
  const count = Math.max(1, available - height)
  const start = Math.max(0, index - count + 1)
  const top = Math.max(0, Math.min(offset, lines.length - height))
  const accent = process.env.NO_COLOR !== undefined ? undefined : '#07C983'
  const tr = (en: string, fa: string) => (v.fa ? fa : en)
  const visual = (s: string) => (v.compat && /[\u0600-\u06ff]/.test(s) ? persian(s) : s)
  const align = (s: string, n = w - 1) => (v.fa ? ' '.repeat(Math.max(0, n - width(s))) + s : s)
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
    if (!k.ctrl && !k.meta && (dashboard || v.ascii || v.shortcuts)) {
      if (/^(e|ث)$/i.test(s) && v.fa) return done('session-en')
      const key = s.toLowerCase()
      if (/^[fب]$/.test(key) && (dashboard || v.shortcuts || v.options?.some((x) => x[0] === 'fix')))
        return done('fix')
      if (/^[tف]$/.test(key) && (dashboard || v.shortcuts || v.options?.some((x) => x[0] === 'test')))
        return done('test')
      if (key === 'e' && v.options?.some((x) => x[0] === 'en')) return done('en')
      if (v.ascii && ['1', '2', '3'].includes(key) && v.options?.some((x) => x[0] === 'compat'))
        return done(key === '1' ? 'compat' : key === '2' ? 'native' : 'en')
    }
    if (dashboard && /^(p|ح)$/i.test(s) && v.options?.some(([id]) => id === 'persian-disable'))
      return done('opencode')
    if (
      !k.ctrl &&
      !k.meta &&
      /^(p|ح)$/i.test(s) &&
      (v.shortcuts || v.options?.some(([id]) => id === 'persian-enable'))
    )
      return done('persian-enable')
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
  const hint =
    (dashboard || v.shortcuts) && !filtering && !v.input
      ? 'E English  F Fix  T Test  P OpenCode  Esc  ?'
      : v.ascii && v.fa && !v.input
        ? 'E English   Enter   Esc   PgUp/PgDn'
        : v.fa
          ? v.busy
            ? 'Ctrl+C'
            : 'Enter  Esc  ' +
              (v.input
                ? 'Ctrl+U'
                : (v.multi ? 'Space  ' : '') +
                  (v.search ? '/  ' : '') +
                  '?' +
                  (dashboard ? '   F Fix T Test E English' : ''))
          : v.busy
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
          <Text dimColor>{visual(tr('One key. Every coding tool.', 'یک کلید برای همهٔ ابزارها'))}</Text>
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
          {align(v.fa ? visual(clip(clean(v.title), w - 4)) + '  ◆' : clip('◆  ' + clean(v.title), w))}
        </Text>
      </Box>
      <Text dimColor>{'─'.repeat(w - 1)}</Text>
      {help ? (
        <Text>
          {visual(
            tr(
              '↑ ↓ Navigate Space Toggle / Filter PgUp PgDn Scroll details Esc Back Ctrl+C Exit • Press any key to return',
              'انتخاب با جهت‌ها، تأیید با Enter، بازگشت با Esc، جست‌وجو با /، انتخاب چند مورد با Space و پیمایش با PgUp و PgDn',
            ),
          )}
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
              {align(v.sample && /^[12]  /.test(l) ? l : visual(l || ' '), w - 2)}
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
                {'◴◷◶◵'[tick % 4]} {visual(tr('Working…', 'در حال انجام…'))}
              </Text>
            ) : v.input ? (
              <Text color={accent}>
                {' '}
                ❯{' '}
                {v.input === 'secret'
                  ? '●'.repeat(Math.min(32, w - 6, text.length))
                  : visual(splitCells(text, w - 6).at(-1) ?? '')}
                ▏
              </Text>
            ) : (
              <>
                {(filtering || query) && (
                  <Text color={accent}>
                    {' '}
                    / {visual(clip(query, w - 7))}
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
                      {v.fa ? (
                        align(
                          visual(clean(suffix)) +
                            ' ' +
                            visual(clip(clean(label), w - width(prefix) - 2)) +
                            prefix.replace('❯', '❮'),
                        )
                      ) : (
                        <>
                          {prefix}
                          {clip(clean(label), w - width(prefix) - 1)}
                          <Text dimColor>{clean(suffix)}</Text>
                        </>
                      )}
                    </Text>
                  )
                })}
                {!choices.length && <Text> {visual(tr('No matches', 'موردی پیدا نشد'))} · Esc</Text>}
                {choices.length > count && (
                  <Text dimColor>
                    {' '}
                    {index + 1} / {choices.length}{' '}
                    {visual(clip(clean(choices[index][1]), Math.max(1, w - 16)))}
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
