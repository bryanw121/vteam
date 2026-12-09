/**
 * Why push setup stopped on this device, in a few words safe to record (Dec 7 2026: live had no
 * push tokens at all, and every failure on the way to one was swallowed, so nothing said why).
 * Keeps an error's code or name and the start of its message, with anything token-like removed.
 */
export function pushSetupReason(e: unknown): string {
  const err = e as { code?: unknown; name?: unknown; message?: unknown } | null
  const code = typeof err?.code === 'string' ? err.code : typeof err?.name === 'string' ? err.name : 'error'
  const message = typeof err?.message === 'string' ? err.message : typeof e === 'string' ? e : ''
  const clean = message
    .replace(/Expo(nent)?PushToken\[[^\]]*\]/g, '<token>')
    .replace(/[0-9a-f]{16,}/gi, '<id>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
  return clean ? `${code}: ${clean}` : code
}

/** Each step and outcome is recorded once per app run, so a failing phone doesn't send one per screen. */
const noted = new Set<string>()

export function shouldNotePushSetup(step: string, outcome: string, reason: string): boolean {
  const key = `${step}|${outcome}|${reason}`
  if (noted.has(key)) return false
  noted.add(key)
  return true
}

/** Test-only. */
export function __resetPushSetupNotes(): void {
  noted.clear()
}
