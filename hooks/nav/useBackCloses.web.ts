import { useEffect, useRef } from 'react'
import { addSheet } from '../../lib/sheetHistory'

/** While `open`, the browser's Back calls `close` instead of leaving the page (lib/sheetHistory). */
export function useBackCloses(open: boolean, close: () => void): void {
  const latest = useRef(close)
  latest.current = close
  useEffect(() => (open ? addSheet(() => latest.current()) : undefined), [open])
}
