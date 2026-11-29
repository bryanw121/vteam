import type { Href, useRouter } from 'expo-router'

type Router = ReturnType<typeof useRouter>
import { canStepBackInHistory, rememberPushedId } from '../utils/backNav'

const KEY = 'vteam.pushedEntries'
let pushed = new Set<string>()
let started = false

function save(ids: string[]) {
  pushed = new Set(ids)
  try { sessionStorage.setItem(KEY, JSON.stringify(ids)) } catch { /* private mode: memory only */ }
}

/**
 * Note every history entry the app pushes (by the id Expo Router puts in its state), so Back
 * knows whether the entry before this one is vteam's. Kept in the tab's sessionStorage, so it
 * survives a reload like the browser's own history does. Called once, from the root layout,
 * before the first navigation.
 */
export function startBackTracking(): void {
  if (started || typeof window === 'undefined') return
  started = true
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
    if (Array.isArray(saved)) pushed = new Set(saved.filter((x): x is string => typeof x === 'string'))
  } catch { /* nothing saved */ }
  const push = window.history.pushState.bind(window.history)
  window.history.pushState = (state: unknown, unused: string, url?: string | URL | null) => {
    push(state, unused, url)
    const id = (state as { id?: unknown } | null)?.id
    if (typeof id === 'string') save(rememberPushedId([...pushed], id))
  }
}

/**
 * Web: step back in the browser's history when the entry before this one is vteam's (the page
 * the player came from, whatever navigator drew it); else go to `fallback`, the screen's parent,
 * rather than leaving the site or landing on whatever a navigator thinks is first.
 */
export function navigateBack(router: Router, fallback: Href): void {
  if (canStepBackInHistory(window.history.state?.id, pushed)) window.history.back()
  else router.replace(fallback)
}
