import type { NextConfig } from 'next'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const pkg = JSON.parse(
  readFileSync(join(process.cwd(), 'package.json'), 'utf8'),
) as { version: string }

const buildTime = new Date().toISOString()

const noStoreHeaders = [
  {
    key: 'Cache-Control',
    value: 'private, no-cache, no-store, must-revalidate, max-age=0',
  },
  { key: 'Pragma', value: 'no-cache' },
  { key: 'Expires', value: '0' },
  { key: 'CDN-Cache-Control', value: 'no-store' },
  { key: 'Cloudflare-CDN-Cache-Control', value: 'no-store' },
  { key: 'Surrogate-Control', value: 'no-store' },
  { key: 'X-Accel-Expires', value: '0' },
]

const nextConfig: NextConfig = {
  // Emits .next/standalone for the Docker production image.
  output: 'standalone',
  transpilePackages: ['opentype.js'],
  // FFmpeg.wasm runs in the browser only; keep it out of the Node server bundle.
  serverExternalPackages: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  // Unique per build so Hostinger/CDN never reuse a previous deploy's HTML↔chunk map.
  generateBuildId: async () =>
    `${pkg.version}-${buildTime.replace(/[:.]/g, '-')}`,
  // Baked into the client bundle so StatusBar can show which deploy you are on.
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version,
    NEXT_PUBLIC_BUILD_TIME: buildTime,
  },
  // harfbuzzjs is loaded at runtime from /public/vendor/harfbuzz (unbundled),
  // so Turbopack never sees Emscripten's Node `import("module")`.
  async headers() {
    // Correct MIME types are required for Safari / mobile module + WASM load.
    // Do not cache HTML shells for long — stale HTML after redeploy causes ChunkLoadError 404s.
    return [
      {
        source: '/',
        headers: noStoreHeaders,
      },
      {
        source: '/print',
        headers: noStoreHeaders,
      },
      {
        source:
          '/((?!_next/static|_next/image|fonts/|vendor/|papers/|favicon\\.svg|favicon\\.ico|icon).*)',
        headers: noStoreHeaders,
      },
      {
        source: '/favicon.svg',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600, must-revalidate',
          },
          { key: 'Content-Type', value: 'image/svg+xml; charset=utf-8' },
        ],
      },
      {
        source: '/vendor/harfbuzz/:path*.wasm',
        headers: [
          { key: 'Content-Type', value: 'application/wasm' },
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/vendor/harfbuzz/:path*.mjs',
        headers: [
          { key: 'Content-Type', value: 'text/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/vendor/harfbuzz/:path*.js',
        headers: [
          { key: 'Content-Type', value: 'text/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/vendor/ffmpeg/:path*.wasm',
        headers: [
          { key: 'Content-Type', value: 'application/wasm' },
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
          // Allow module worker to fetch same-origin WASM under COEP-ish hosts.
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
        ],
      },
      {
        source: '/vendor/ffmpeg/:path*.js',
        headers: [
          { key: 'Content-Type', value: 'text/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
        ],
      },
    ]
  },
  webpack: (config) => {
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
      topLevelAwait: true,
      layers: true,
    }
    config.resolve.fallback = {
      ...config.resolve.fallback,
      module: false,
      fs: false,
      path: false,
      crypto: false,
    }
    config.resolve.alias = {
      ...config.resolve.alias,
      harfbuzzjs: false,
    }
    config.output = {
      ...config.output,
      environment: {
        ...(config.output?.environment ?? {}),
        asyncFunction: true,
      },
    }
    return config
  },
}

export default nextConfig
