import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'

/** How long iOS gets to say a sheet is up (it takes about 0.3 s) before it is asked again. */
export const SHOWN_WAIT_MS = 1000
/** How long the ask is withdrawn for, so iOS sees a new one. */
export const ASK_AGAIN_MS = 50
export const MAX_ASKS = 5

/**
 * Asks iOS for a sheet again when it never came up. iOS refuses a Modal while another screen is
 * still closing, and React Native doesn't ask twice: publishing a game closed the host form and
 * opened the game with its share sheet in one step, so on iPhone the sheet never came, and Share did
 * nothing after it because the sheet already counted as open (Dec 26 2026, #723).
 * `onShow` is iOS saying it is up. Android and web always show it, so nothing happens there.
 */
export function useSheetShown(visible: boolean): { visible: boolean; onShow: () => void } {
  const [withdrawn, setWithdrawn] = useState(false)
  const shown = useRef(false)
  const asks = useRef(1)

  useEffect(() => {
    if (Platform.OS !== 'ios') return
    if (!visible) {
      shown.current = false
      asks.current = 1
      setWithdrawn(false)
      return
    }
    const timer = setTimeout(() => {
      if (withdrawn) { setWithdrawn(false); return }
      if (shown.current || asks.current >= MAX_ASKS) return
      asks.current += 1
      setWithdrawn(true)
    }, withdrawn ? ASK_AGAIN_MS : SHOWN_WAIT_MS)
    return () => clearTimeout(timer)
  }, [visible, withdrawn])

  const onShow = useCallback(() => { shown.current = true }, [])
  return { visible: visible && !withdrawn, onShow }
}
