import { useMemo, useRef } from 'react'
import type { FieldScroll } from '../types'

/** Web: the browser scrolls to the field itself (native: `useFieldScroll.ts`, which has the notes). */
export function useFieldScroll<F extends string>(): FieldScroll<F> {
  const scrollRef = useRef(null)
  const nodes = useRef<Partial<Record<F, unknown>>>({})
  return useMemo(() => ({
    scrollRef,
    field: name => node => { nodes.current[name] = node },
    // Once the errors (and a section that opened for one) are drawn.
    show: name => { setTimeout(() => (nodes.current[name] as HTMLElement | null)?.scrollIntoView({ block: 'center' }), 60) },
  }), [])
}
