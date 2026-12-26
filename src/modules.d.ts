declare module 'arabic-persian-reshaper' {
  const shaper: { PersianShaper: { convertArabic: (s: string) => string } }
  export default shaper
}
declare module 'bidi-js' {
  export default function create(): {
    getEmbeddingLevels: (s: string, d: string) => unknown
    getReorderedString: (s: string, l: unknown) => string
  }
}
