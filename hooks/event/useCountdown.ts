import { useEffect, useReducer } from 'react'
import { nextCountdownTick } from '../../utils/payToJoin'

/**
 * The time left on a held spot, redrawn on each second (Dec 21 2026). Call it in the smallest
 * component that shows the time: the page around it isn't redrawn (`usePayToJoin` says when the hold
 * runs out; `__tests__/payHoldQuiet.test.tsx`). It stops at 0, where the page takes over.
 */
export function useCountdown(msLeft: () => number): number {
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      timer = setTimeout(() => { if (msLeft() > 0) redraw(); schedule() }, nextCountdownTick(msLeft()))
    }
    if (msLeft() > 0) schedule()
    return () => clearTimeout(timer)
  }, [msLeft])
  return msLeft()
}
