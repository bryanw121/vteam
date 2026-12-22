import { View } from 'react-native'
import type { KeyboardSpaceProps } from '../../types'

/** Web: just the page (see KeyboardSpace.tsx). */
export function KeyboardSpace({ children, pinned }: KeyboardSpaceProps) {
  return pinned ? <View style={{ flex: 1 }}>{children}</View> : <>{children}</>
}
