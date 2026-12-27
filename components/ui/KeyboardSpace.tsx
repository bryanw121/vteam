import { Platform, View } from 'react-native'
import { useKeyboardSpace } from '../../hooks/useKeyboardSpace'
import type { KeyboardSpaceProps } from '../../types'

/**
 * Put a form's scroller in this and Android's keyboard can't cover its last fields or its button
 * (Dec 21 2026: the app draws edge to edge, so Android no longer shrinks the window). The scroller
 * gets shorter by what the keyboard covers, and Android then scrolls the field being typed in into view.
 *
 *   <KeyboardSpace><ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">…
 *
 * iPhone and web (KeyboardSpace.web.tsx) draw just the children: the iPhone's scroll view does this itself. `pinned` is for
 * a box that stays at the bottom of the page (a comment box): it is lifted on iPhone too. So is a form whose button stays
 * at the bottom (`footer`): the iPhone's keyboard covered Publish on New game (Dec 26 2026). Its scroller is then the one
 * that gets shorter, so it takes `useFieldInView` in place of automaticallyAdjustKeyboardInsets, never both.
 */
export function KeyboardSpace({ children, pinned = false, footer = false }: KeyboardSpaceProps) {
  if (Platform.OS === 'android' || ((pinned || footer) && Platform.OS === 'ios')) return <Lifted footer={footer}>{children}</Lifted>
  return <>{children}</>
}

function Lifted({ children, footer }: KeyboardSpaceProps) {
  const { ref, space, onLayout } = useKeyboardSpace(footer)
  return (
    <View ref={ref} onLayout={onLayout} style={{ flex: 1, paddingBottom: space }} testID="keyboard-space" collapsable={false}>
      {children}
    </View>
  )
}
