/** Build identity baked in at `next build` via next.config `env`. */

export function getAppVersion(): string {
  return process.env.NEXT_PUBLIC_APP_VERSION ?? '0.0.0'
}

export function getBuildTime(): string | null {
  return process.env.NEXT_PUBLIC_BUILD_TIME ?? null
}

/** Short label for status bar, e.g. `v0.1.1`. */
export function getBuildLabel(): string {
  return `v${getAppVersion()}`
}

/** Human-readable build timestamp for tooltips. */
export function getBuildTooltip(): string {
  const t = getBuildTime()
  if (!t) return `AZURA Writer ${getBuildLabel()}`
  const date = new Date(t)
  if (Number.isNaN(date.getTime())) {
    return `AZURA Writer ${getBuildLabel()} · built ${t}`
  }
  const formatted = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
    date.getUTCDate(),
  ).padStart(2, '0')} ${String(date.getUTCHours()).padStart(2, '0')}:${String(
    date.getUTCMinutes(),
  ).padStart(2, '0')}:${String(date.getUTCSeconds()).padStart(2, '0')} UTC`
  return `AZURA Writer ${getBuildLabel()} · built ${formatted}`
}
