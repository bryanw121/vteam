import { Platform, Pressable, View } from 'react-native'
import { shared } from '../../constants'
import type { SheetGrabProps } from '../../types'

type Props = SheetGrabProps & {
  children?: import('react').ReactNode
  /** Reach the sheet's edges: negative margins matching its padding (`shared.sheetGrabZoneLg`). */
  style?: import('react-native').StyleProp<import('react-native').ViewStyle>
}

/**
 * The grab bar at the top of a sheet, and the place to drag it down from (`useSheetDrag`).
 * The only component that draws the bar (`__tests__/sheetDrag.test.ts`), so a bar can't
 * appear without the drag behind it. The strip is full width and at least 44 pt tall, and
 * takes the sheet's title as children so the whole header is a handle. For screen readers it
 * is a "Close sheet" button.
 */
export function SheetGrabber({ panHandlers, onDismiss, children, style }: Props) {
  return (
    <View {...panHandlers} style={[shared.sheetGrabZone, style, Platform.OS === 'web' ? ({ touchAction: 'none', cursor: 'grab' } as object) : null]} testID="bottom-sheet-grabber">
      <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Close sheet" style={shared.sheetGrabBarHit}>
        <View style={shared.sheetHandle} />
      </Pressable>
      {children}
    </View>
  )
}
