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
 * a box that stays at the bottom of the page (a comment box): it is lifted on iPhone too.
 */
export function KeyboardSpace({ children, pinned = false }: KeyboardSpaceProps) {
  if (Platform.OS === 'android' || (pinned && Platform.OS === 'ios')) return <Lifted>{children}</Lifted>
  return <>{children}</>
}

function Lifted({ children }: KeyboardSpaceProps) {
  const { ref, space, onLayout } = useKeyboardSpace()
  return (
    <View ref={ref} onLayout={onLayout} style={{ flex: 1, paddingBottom: space }} testID="keyboard-space" collapsable={false}>
      {children}
    </View>
  )
}
