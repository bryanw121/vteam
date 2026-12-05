import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { cityParts, cityToday } from '../utils/cityTime'

/** ms from `now` until the next midnight in the city (plus a second, so the date has changed). */
export function msUntilNextLocalMidnight(now: Date): number {
  const { hour, minute } = cityParts(now)
  const intoDay = (hour * 60 + minute) * 60_000 + now.getUTCSeconds() * 1000 + now.getUTCMilliseconds()
  let at = now.getTime() + 24 * 60 * 60_000 - intoDay
  // A day that changes the clock is 23 or 25 hours long: land on the city's midnight itself.
  const h = cityParts(at).hour
  if (h === 23) at += 60 * 60_000
  else if (h === 1) at -= 60 * 60_000
  return Math.max(1000, at - now.getTime() + 1000)
}

/**
 * Today's date key in the viewer's feed city ("2026-11-07", #527: not the phone's day), kept
 * current: it changes at the city's midnight and whenever the app comes back to the foreground (a phone that
 * slept through midnight doesn't fire timers). A screen that computed "today"
 * once at load kept showing yesterday in a home-screen web app left open
 * overnight (#195).
 */
export function useToday(): string {
  const [today, setToday] = useState(() => cityToday())

  useEffect(() => {
    const check = () => setToday(prev => {
      const now = cityToday()
      return now === prev ? prev : now
    })
    let timer: ReturnType<typeof setTimeout>
    const arm = () => {
      timer = setTimeout(() => { check(); arm() }, msUntilNextLocalMidnight(new Date()))
    }
    arm()
    const sub = AppState.addEventListener('change', status => {
      if (status !== 'active') return
      check()
      clearTimeout(timer)
      arm()
    })
    return () => {
      clearTimeout(timer)
      sub.remove()
    }
  }, [])

  return today
}
