import { build } from 'esbuild'
import { readFileSync } from 'node:fs'

// The TUI loads from the user's persistent helper directory after the npx cache is gone.
await build({
  entryPoints: ['src/opencode-persian.ts'],
  bundle: true,
  platform: 'neutral',
  mainFields: ['module', 'main'],
  format: 'esm',
  target: 'es2022',
  outfile: 'dist/persian-tui.js',
  banner: {
    js:
      '/* bidi-js\n' +
      readFileSync('node_modules/bidi-js/LICENSE.txt', 'utf8').replaceAll('\r\n', '\n') +
      '\n*/',
  },
})
