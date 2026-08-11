/**
 * Copies harfbuzzjs browser assets into public/vendor for unbundled runtime load.
 * Keeps Turbopack from analyzing Emscripten's Node `import("module")`.
 */
const fs = require('fs')
const path = require('path')

const srcDir = path.join(__dirname, '..', 'node_modules', 'harfbuzzjs', 'dist')
const destDir = path.join(__dirname, '..', 'public', 'vendor', 'harfbuzz')

const files = ['harfbuzz.js', 'index.mjs', 'harfbuzz.wasm']

fs.mkdirSync(destDir, { recursive: true })
for (const file of files) {
  const from = path.join(srcDir, file)
  const to = path.join(destDir, file)
  if (!fs.existsSync(from)) {
    console.warn(`[vendor-harfbuzz] missing ${file}`)
    continue
  }
  fs.copyFileSync(from, to)
}
console.log('[vendor-harfbuzz] synced to public/vendor/harfbuzz')
