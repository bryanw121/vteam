import { useEffect } from 'react'
import { Platform, View } from 'react-native'
import { Stack, usePathname, useRouter } from 'expo-router'
import { shared, CHAT_TAB_INDEX } from '../../../../constants'
import { useTabsActive, useTabsShell } from '../../../../contexts/tabs'
import { useSession } from '../../../../contexts/session'
import { useChatInbox } from '../../../../hooks/chat/useChatInbox'
import { useConversations } from '../../../../hooks/useConversations'
import { useIsNarrowWeb } from '../../../../hooks/useIsNarrowWeb'
import { useSilencedUsers } from '../../../../hooks/useSilencedUsers'
import { newestConversationId } from '../../../../utils/chatUtils'
import { routes } from '../../../../utils/routes'
import { ChatInbox } from '../../../../components/chat/ChatInbox'
import { SignInPrompt } from '../../../../components/SignInPrompt'
import { EmptyState } from '../../../../components/ui'
import { Spinner } from '../../../../components/ui/Spinner'

/** Phones and narrow web: the tab is the list. */
function ChatTab({ myId }: { myId: string }) {
  const { tabBarHeight } = useTabsShell()
  const { activeTabIndex } = useTabsActive()
  // The pager keeps this screen mounted while another tab is showing; it then only
  // reads the shared cache (no fetch, no channel).
  const inbox = useChatInbox({ myId, active: activeTabIndex === CHAT_TAB_INDEX })
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ChatInbox myId={myId} inbox={inbox} bottomInset={tabBarHeight} />
    </>
  )
}

/**
 * Wide web: the list is the pane on the left ((app)/_layout), so this is the middle. Like
 * Messenger, it opens the newest chat; someone with no chats yet gets a hint instead.
 */
function ChatDesktopStart() {
  const router = useRouter()
  const { conversations, hasData, loading } = useConversations()
  const { silencedUserIds, loading: silencedLoading } = useSilencedUsers()
  // This screen can stay mounted under another one: only the page on screen may navigate.
  const onChat = usePathname() === routes.chat()
  const newest = hasData && !silencedLoading ? newestConversationId(conversations, silencedUserIds) : null
  useEffect(() => {
    if (onChat && newest) router.replace(routes.conversation(newest))
  }, [onChat, newest, router])

  return (
    <View style={[shared.screen, shared.centered]}>
      {loading || silencedLoading || newest
        ? <Spinner label="Loading chats" />
        : hasData && <EmptyState icon="chatbubbles-outline" title="No chat open" body="Tap New to message someone." testID="chat-none-open" />}
    </View>
  )
}

/** Guests see a sign-in prompt; the signed-in screen (and its data hooks) only mounts with a session. */
export default function ChatScreen() {
  const { userId, loading } = useSession()
  const narrow = useIsNarrowWeb()
  if (loading) return null
  if (!userId) {
    return (
      <SignInPrompt
        icon="chatbubbles-outline"
        title="Chat with your club"
        body="Sign in or sign up to message players and see your club chats."
      />
    )
  }
  return Platform.OS === 'web' && !narrow ? <ChatDesktopStart /> : <ChatTab myId={userId} />
}
