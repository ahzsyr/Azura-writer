/**
 * Build + pack a complete Hostinger Node deploy zip.
 * Usage: node scripts/pack-hostinger.cjs
 *
 * Uploads must include `.next/` from THIS build — never mix with an old `_next`.
 */
const { execSync } = require('node:child_process')
const {
  existsSync,
  mkdirSync,
  rmSync,
  cpSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  statSync,
} = require('node:fs')
const { join } = require('node:path')

const root = join(__dirname, '..')
const outDir = join(root, '.deploy-hostinger')
const zipPath = join(root, 'azurawriter-hostinger.zip')

function mustExist(rel) {
  const p = join(root, rel)
  if (!existsSync(p)) {
    throw new Error(`Missing required path after build: ${rel}`)
  }
}

function countFiles(dir) {
  let n = 0
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) n += countFiles(p)
    else n += 1
  }
  return n
}

console.log('→ npm run build')
execSync('npm run build', { cwd: root, stdio: 'inherit' })

mustExist('.next')
mustExist('.next/BUILD_ID')
mustExist('.next/static')
mustExist('public/vendor/harfbuzz/harfbuzz.wasm')
mustExist('package.json')

const buildId = readFileSync(join(root, '.next/BUILD_ID'), 'utf8').trim()
const staticFiles = countFiles(join(root, '.next/static'))
if (staticFiles < 10) {
  throw new Error(`.next/static looks incomplete (${staticFiles} files)`)
}

console.log(`→ BUILD_ID=${buildId}, static files=${staticFiles}`)

if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const copy = [
  'package.json',
  'package-lock.json',
  'next.config.ts',
  'tsconfig.json',
  'postcss.config.mjs',
  'eslint.config.mjs',
  'public',
  'src',
  'scripts',
  '.next',
]

for (const rel of copy) {
  const from = join(root, rel)
  if (!existsSync(from)) continue
  const to = join(outDir, rel)
  cpSync(from, to, { recursive: true })
  console.log(`  copied ${rel}`)
}

writeFileSync(
  join(outDir, 'DEPLOY.txt'),
  [
    'AZURA Writer — Hostinger Node deploy',
    `BUILD_ID=${buildId}`,
    `packed=${new Date().toISOString()}`,
    '',
    'CRITICAL: After every deploy you MUST purge Hostinger CDN / cache.',
    'Stale HTML for `/` is cached with s-maxage=1y and points at deleted',
    '/_next/static chunk hashes → white screen + ChunkLoadError in Incognito.',
    'Workaround until purge: open https://YOUR_HOST/?_cb=1',
    '',
    '1. In Hostinger: stop the Node app.',
    '2. DELETE the old server folder contents, especially `.next` (do not merge).',
    '3. Upload/extract this zip as the app root.',
    '4. Run: npm ci --omit=dev && npm run build   (or rely on included .next if Node version matches)',
    '   Preferred on Hostinger: npm ci && npm run build && npm start',
    '5. Purge Hostinger CDN / cache (hPanel → CDN → Purge All, or clear cache).',
    '6. Verify bare URL `/` (no query) returns Cache-Control: no-store (not s-maxage=31536000).',
    '7. Open site in Incognito: https://YOUR_HOST/',
    '8. Status bar Build label must match this pack.',
    '',
  ].join('\n'),
)

// Prefer system tar/zip via PowerShell Compress-Archive when available
if (existsSync(zipPath)) rmSync(zipPath, { force: true })
try {
  if (process.platform === 'win32') {
    execSync(
      `powershell -NoProfile -Command "Compress-Archive -Path '${outDir}\\*' -DestinationPath '${zipPath}' -Force"`,
      { stdio: 'inherit' },
    )
  } else {
    execSync(`cd "${outDir}" && zip -r "${zipPath}" .`, { stdio: 'inherit' })
  }
  console.log(`→ wrote ${zipPath}`)
} catch (e) {
  console.warn('Zip step failed; upload the .deploy-hostinger folder instead.')
  console.warn(String(e))
}

console.log('Done. On the server, replace the app fully (never merge .next builds).')
