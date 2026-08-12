import type { Metadata } from 'next'
import './globals.css'
import { ThemeProvider } from '@/hooks/useUiTheme'
import { ChunkLoadGuard } from '@/components/ChunkLoadGuard'

/** Never statically prerender — Hostinger CDN cached year-long HTML shells → ChunkLoadError. */
export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

const appVersion = process.env.NEXT_PUBLIC_APP_VERSION ?? '0.0.0'
/** Cache-bust favicon after deploys (browsers often pin favicons aggressively). */
const faviconHref = `/favicon.svg?v=${encodeURIComponent(appVersion)}`

export const metadata: Metadata = {
  title: 'AZURA Writer — Arabic Handwriting Studio',
  description:
    'Convert typed Arabic text into realistic handwritten pages with AZURA Writer',
  applicationName: 'AZURA Writer',
  icons: {
    icon: [{ url: faviconHref, type: 'image/svg+xml' }],
    shortcut: faviconHref,
    apple: faviconHref,
  },
}

const themeBootScript = `
(function(){
  try {
    var k='azura-writer-ui-theme';
    var t=localStorage.getItem(k);
    var ok=['parchment','ink','slate','olive'];
    if(ok.indexOf(t)<0) t='parchment';
    document.documentElement.setAttribute('data-theme', t);
  } catch(e) {
    document.documentElement.setAttribute('data-theme', 'parchment');
  }
})();
`

/** Runs before Next chunks — recovers when a tab still has stale HTML after redeploy. */
const chunkRecoveryBootScript = `
(function(){
  var k='azura-chunk-load-reload';
  var maxTries=3;
  function isNextAsset(el){
    if(!el) return false;
    var u=el.src||el.href||'';
    return typeof u==='string' && u.indexOf('/_next/static/')!==-1;
  }
  function tries(){
    try { return parseInt(sessionStorage.getItem(k)||'0',10)||0; } catch(e){ return 0; }
  }
  function bump(){
    var n=tries()+1;
    try { sessionStorage.setItem(k,String(n)); } catch(e){}
    return n;
  }
  function freshUrl(){
    var path=location.pathname;
    var q=location.search.replace(/[?&]_cb=\\d+/g,'').replace(/^\\?/,'');
    var sep=q?'&':'?';
    return path+(q?'?'+q:'')+sep+'_cb='+Date.now()+location.hash;
  }
  window.addEventListener('error', function(e){
    var t=e && e.target;
    if(!t || (t.tagName!=='SCRIPT' && t.tagName!=='LINK')) return;
    if(!isNextAsset(t)) return;
    if(tries()>=maxTries) return;
    bump();
    // Cache-busting navigation forces a fresh HTML shell from the server
    location.replace(freshUrl());
  }, true);
  // Clear flag after a successful full load
  window.addEventListener('load', function(){
    try { sessionStorage.removeItem(k); } catch (err) {}
  });
})();
`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" suppressHydrationWarning>
      <head>
        {/* Plain inline scripts — next/script beforeInteractive causes SSR hydration mismatches */}
        <script
          id="azura-theme-boot"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: themeBootScript }}
        />
        <script
          id="azura-chunk-recovery"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: chunkRecoveryBootScript }}
        />
      </head>
      <body className="antialiased ui-app" dir="ltr" style={{ direction: 'ltr' }}>
        <ChunkLoadGuard />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
