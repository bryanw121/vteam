import { View } from 'react-native'
import { shared } from '../../constants'
import { CHAT_UNAVAILABLE_COPY } from '../../constants/copy'
import { EmptyState } from '../ui'
import type { ChatUnavailableProps } from '../../types'

/** In place of a room the viewer can't open: an old link, or a chat they are no longer in. */
export function ChatUnavailable({ onOpenChat }: ChatUnavailableProps) {
  return (
    <View style={[shared.screen, shared.centered]}>
      <EmptyState
        testID="chat-unavailable"
        icon="chatbubbles-outline"
        title={CHAT_UNAVAILABLE_COPY.title}
        actionLabel={CHAT_UNAVAILABLE_COPY.action}
        onAction={onOpenChat}
      />
    </View>
  )
}
