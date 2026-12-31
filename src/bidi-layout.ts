import bidiFactory from 'bidi-js'

const bidi = bidiFactory()
const segments = new Intl.Segmenter('fa', { granularity: 'grapheme' })
export const hasPersian = (s: string) =>
  /[\u0620-\u063f\u0641-\u064a\u066e-\u06d3\u06fa-\u06fc]/u.test(s)

// Single-letter Unicode presentation forms, ordered isolated, final, initial, medial.
// Never collapse lam + alef into a ligature. OpenTUI has two editable cells there.
const forms: Record<string, string> = {
  آ: 'ﺁﺂ',
  أ: 'ﺃﺄ',
  ؤ: 'ﺅﺆ',
  إ: 'ﺇﺈ',
  ئ: 'ﺉﺊﺋﺌ',
  ا: 'ﺍﺎ',
  ب: 'ﺏﺐﺑﺒ',
  ة: 'ﺓﺔ',
  ت: 'ﺕﺖﺗﺘ',
  ث: 'ﺙﺚﺛﺜ',
  ج: 'ﺝﺞﺟﺠ',
  ح: 'ﺡﺢﺣﺤ',
  خ: 'ﺥﺦﺧﺨ',
  د: 'ﺩﺪ',
  ذ: 'ﺫﺬ',
  ر: 'ﺭﺮ',
  ز: 'ﺯﺰ',
  س: 'ﺱﺲﺳﺴ',
  ش: 'ﺵﺶﺷﺸ',
  ص: 'ﺹﺺﺻﺼ',
  ض: 'ﺽﺾﺿﻀ',
  ط: 'ﻁﻂﻃﻄ',
  ظ: 'ﻅﻆﻇﻈ',
  ع: 'ﻉﻊﻋﻌ',
  غ: 'ﻍﻎﻏﻐ',
  ف: 'ﻑﻒﻓﻔ',
  ق: 'ﻕﻖﻗﻘ',
  ك: 'ﻙﻚﻛﻜ',
  ل: 'ﻝﻞﻟﻠ',
  م: 'ﻡﻢﻣﻤ',
  ن: 'ﻥﻦﻧﻨ',
  ه: 'ﻩﻪﻫﻬ',
  و: 'ﻭﻮ',
  ى: 'ﻯﻰﯨﯩ',
  ي: 'ﻱﻲﻳﻴ',
  ٱ: 'ﭐﭑ',
  ٹ: 'ﭦﭧﭨﭩ',
  ٺ: 'ﭞﭟﭠﭡ',
  ٻ: 'ﭒﭓﭔﭕ',
  پ: 'ﭖﭗﭘﭙ',
  ٿ: 'ﭢﭣﭤﭥ',
  ڀ: 'ﭚﭛﭜﭝ',
  ڃ: 'ﭶﭷﭸﭹ',
  ڄ: 'ﭲﭳﭴﭵ',
  چ: 'ﭺﭻﭼﭽ',
  ڇ: 'ﭾﭿﮀﮁ',
  ڈ: 'ﮈﮉ',
  ڌ: 'ﮄﮅ',
  ڍ: 'ﮂﮃ',
  ڎ: 'ﮆﮇ',
  ڑ: 'ﮌﮍ',
  ژ: 'ﮊﮋ',
  ڤ: 'ﭪﭫﭬﭭ',
  ڦ: 'ﭮﭯﭰﭱ',
  ک: 'ﮎﮏﮐﮑ',
  ڭ: 'ﯓﯔﯕﯖ',
  گ: 'ﮒﮓﮔﮕ',
  ڱ: 'ﮚﮛﮜﮝ',
  ڳ: 'ﮖﮗﮘﮙ',
  ں: 'ﮞﮟ',
  ڻ: 'ﮠﮡﮢﮣ',
  ھ: 'ﮪﮫﮬﮭ',
  ۀ: 'ﮤﮥ',
  ہ: 'ﮦﮧﮨﮩ',
  ۅ: 'ﯠﯡ',
  ۆ: 'ﯙﯚ',
  ۇ: 'ﯗﯘ',
  ۈ: 'ﯛﯜ',
  ۉ: 'ﯢﯣ',
  ۋ: 'ﯞﯟ',
  ی: 'ﯼﯽﯾﯿ',
  ې: 'ﯤﯥﯦﯧ',
  ے: 'ﮮﮯ',
  ۓ: 'ﮰﮱ',
  ـ: 'ــــ',
}
type Glyph = { text: string; from: number; width: number }
export function glyphs(s: string) {
  const items: Glyph[] = []
  let col = 0
  for (const { segment } of segments.segment(s)) {
    // The editor counts offsets in cells, not UTF-16 indices.
    const width = /^[\p{M}\p{Cf}]+$/u.test(segment)
      ? 0
      : /[\p{Emoji_Presentation}\uFE0F\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff01-\uff60]/u.test(
            segment,
          )
        ? 2
        : 1
    if (width) items.push({ text: segment, from: col, width })
    else if (items.length) items[items.length - 1].text += segment
    col += width
  }
  return { items, width: col }
}
function shape(items: Glyph[], i: number) {
  const raw = items[i].text
  const table = forms[raw[0]]
  if (!table) return raw
  const prev = items[i - 1]?.text
  const next = items[i + 1]?.text
  const left = prev && forms[prev[0]]?.length === 4 && !prev.includes('\u200c')
  const right = next && table.length === 4 && forms[next[0]] && !raw.includes('\u200c')
  return table[(left ? 1 : 0) + (right ? 2 : 0)] + raw.slice(1)
}

export function layout(s: string, columns: number) {
  const { items, width } = glyphs(s)
  // Run UAX #9 over one representative per grapheme. Isolates are layout-only.
  const tokens = items.map((g) => (g.text.codePointAt(0)! > 0xffff ? '\ufffc' : g.text[0])).join('')
  let input = '',
    cursor = 0
  const source: number[] = []
  function add(end: number) {
    while (cursor < end) {
      source.push(cursor)
      input += tokens[cursor++]
    }
  }
  for (const m of tokens.matchAll(/[\x21-\x7e]+(?: [\x21-\x7e]+)*/g)) {
    if (!/[A-Za-z0-9]/.test(m[0])) continue
    add(m.index!)
    source.push(-1)
    input += '\u2066'
    add(m.index! + m[0].length)
    source.push(-1)
    input += '\u2069'
  }
  add(items.length)
  const levels = bidi.getEmbeddingLevels(input, 'rtl')
  const visual: (Glyph & { x: number })[] = []
  const toLogical: number[] = []
  const caret: number[] = []
  let ltrStart = 0
  let previousEnd = -1
  let x = columns - width
  for (const index of bidi.getReorderedIndices(input, levels)) {
    const i = source[index]
    if (i < 0) continue
    const g = items[i],
      rtl = !!(levels.levels[index] & 1)
    const text = shape(items, i)
    visual.push({ ...g, x, text: rtl ? (bidi.getMirroredCharacter(text) ?? text) : text })
    for (let n = 0; n < g.width; n++) toLogical[x + n] = g.from
    // Use the RTL paragraph's primary caret at both ends of an embedded
    // Latin run. Interior letters still have increasing visual offsets.
    if (g.from === 0) caret[0] = columns
    if (!rtl && g.from !== previousEnd) ltrStart = x
    previousEnd = rtl ? -1 : g.from + g.width
    if (!rtl && g.from > 0 && caret[g.from] === ltrStart) caret[g.from] = x
    caret[g.from + g.width] = rtl ? x : ltrStart
    x += g.width
  }
  return { visual, width, caret, toLogical }
}
export type Layout = ReturnType<typeof layout>
