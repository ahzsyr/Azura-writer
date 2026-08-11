/**
 * Copies FFmpeg browser assets into public/vendor/ffmpeg for same-origin load.
 *
 * - @ffmpeg/core ESM: ffmpeg-core.js + .wasm
 * - @ffmpeg/ffmpeg ESM worker + deps: served unbundled so the module worker can
 *   natively `import(coreURL)`. Next's webpack-bundled worker rewrites import()
 *   and fails with "Cannot find module 'https://…/ffmpeg-core.js'".
 */
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const destDir = path.join(root, 'public', 'vendor', 'ffmpeg')

const copies = [
  {
    from: path.join(root, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm', 'ffmpeg-core.js'),
    to: path.join(destDir, 'ffmpeg-core.js'),
  },
  {
    from: path.join(root, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm', 'ffmpeg-core.wasm'),
    to: path.join(destDir, 'ffmpeg-core.wasm'),
  },
  {
    from: path.join(root, 'node_modules', '@ffmpeg', 'ffmpeg', 'dist', 'esm', 'worker.js'),
    to: path.join(destDir, 'worker.js'),
  },
  {
    from: path.join(root, 'node_modules', '@ffmpeg', 'ffmpeg', 'dist', 'esm', 'const.js'),
    to: path.join(destDir, 'const.js'),
  },
  {
    from: path.join(root, 'node_modules', '@ffmpeg', 'ffmpeg', 'dist', 'esm', 'errors.js'),
    to: path.join(destDir, 'errors.js'),
  },
]

fs.mkdirSync(destDir, { recursive: true })
let ok = 0
for (const { from, to } of copies) {
  if (!fs.existsSync(from)) {
    console.warn(`[vendor-ffmpeg] missing ${path.relative(root, from)}`)
    continue
  }
  fs.copyFileSync(from, to)
  ok += 1
}
console.log(`[vendor-ffmpeg] synced ${ok}/${copies.length} file(s) → public/vendor/ffmpeg`)
