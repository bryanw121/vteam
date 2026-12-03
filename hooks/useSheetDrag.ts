import { useEffect, useMemo, useRef } from 'react'
import { Animated, Dimensions, PanResponder, Platform } from 'react-native'
import type { SheetDrag } from '../types'
import { sheetOffset, shouldDismissSheet, startsSheetDrag } from '../utils/sheetDrag'

const NATIVE_DRIVER = Platform.OS !== 'web'
/** How far below its place a sheet starts when it opens. */
const SHEET_RISE = 48

/**
 * Drag a sheet down by its grab bar to close it. Put `sheetStyle` on the sheet (it follows the
 * finger) and spread `grabProps` into `<SheetGrabber>`. Released far or fast enough, the sheet
 * slides off and `onDismiss` runs; otherwise it springs back. Core Animated + PanResponder, so
 * it stays out of the web first load (no gesture library, CLAUDE.md "Bundle size").
 */
export function useSheetDrag(onDismiss: () => void, visible = true): SheetDrag {
  const y = useRef(new Animated.Value(0)).current
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss

  // Opening: the sheet rises into place while its Modal fades the scrim in (Dec 3 2026: the
  // Modal used to slide the whole layer, which a scrim can't ride along with).
  useEffect(() => {
    if (!visible) return
    y.setValue(SHEET_RISE)
    Animated.timing(y, { toValue: 0, duration: 220, useNativeDriver: NATIVE_DRIVER }).start()
  }, [visible, y])

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_e, g) => startsSheetDrag(g.dx, g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => y.setValue(sheetOffset(g.dy)),
    onPanResponderRelease: (_e, g) => {
      // PanResponder reports velocity in px/ms on every platform.
      if (shouldDismissSheet(g.dy, g.vy)) {
        Animated.timing(y, { toValue: Dimensions.get('window').height, duration: 180, useNativeDriver: NATIVE_DRIVER })
          .start(() => onDismissRef.current())
      } else {
        Animated.spring(y, { toValue: 0, useNativeDriver: NATIVE_DRIVER, bounciness: 0 }).start()
      }
    },
    onPanResponderTerminate: () => {
      Animated.spring(y, { toValue: 0, useNativeDriver: NATIVE_DRIVER, bounciness: 0 }).start()
    },
  }), [y])

  return {
    sheetStyle: { transform: [{ translateY: y }] },
    grabProps: { panHandlers: responder.panHandlers, onDismiss },
  }
}
