import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { View, KeyboardAvoidingView, Platform } from 'react-native'
import type { ViewStyle } from 'react-native'
import { useLocalSearchParams, useRouter, Stack } from 'expo-router'
import type { TextInputInstance } from 'react-native'
import { ReportSheet } from '../../../components/ReportSheet'
import { useReportSheet } from '../../../hooks/useReportUser'
import { theme, shared } from '../../../constants'
import { BLOCK_COPY } from '../../../constants/copy'
import { Text } from '../../../components/ui/Text'
import { useSession } from '../../../contexts/session'
import { useMessages } from '../../../hooks/useMessages'
import { useNeedsConnection } from '../../../hooks/useNeedsConnection'
import { useIsNarrowWeb } from '../../../hooks/useIsNarrowWeb'
import { useLiftStatusBar } from '../../../hooks/useLiftStatusBar'
import { useConversationRow } from '../../../hooks/useConversations'
import { useSilencedUsers } from '../../../hooks/useSilencedUsers'
import { useChatComposer } from '../../../hooks/chat/useChatComposer'
import { useClubMentionables } from '../../../hooks/chat/useClubMentionables'
import { useBadWordPrompt } from '../../../hooks/chat/useBadWordPrompt'
import { useChatGameCard } from '../../../hooks/chat/useChatGameCard'
import { AnchorOptionsMenu } from '../../../components/AnchorOptionsMenu'
import { MessageBubble } from '../../../components/MessageBubble'
import { lastOfRuns, timeHeaders } from '../../../utils/chatTimeline'
import { ChatRevealContext, useChatSwipe } from '../../../hooks/chat/useChatSwipe'
import { ChatMessageList as MessageList } from '../../../components/ChatMessageList'
import { ReactionPicker } from '../../../components/ReactionPicker'
import { ChatRoomHeader } from '../../../components/chat/ChatRoomHeader'
import { ChatUnavailable } from '../../../components/chat/ChatUnavailable'
import { ChatComposer } from '../../../components/chat/ChatComposer'
import { ImageViewer } from '../../../components/chat/ImageViewer'
import { ConfirmDialog, ScreenState, useConfirmDialog } from '../../../components/ui'
import type { AnchorRect, MessageWithDetails } from '../../../types'
import { profileAvatarSmallUri } from '../../../utils'
import { chatPeerName } from '../../../utils/chatComposer'
import { routes } from '../../../utils/routes'
import { openTab } from '../../../lib/openTab'
import { navigateBack } from '../../../lib/backNav'

/**
 * The messages, drawn again only when one of their props changes: the draft lives in this screen, and
 * each typed letter redrew every bubble (Dec 21 2026). Keep every prop below stable, `onRefresh` too
 * (`__tests__/chatTyping.test.tsx`).
 */
const ChatMessageList = memo(MessageList)

/**
 * One conversation (#318: in pieces). The composer, @mentions and the bad-word
 * prompt live in hooks/chat/*; the header and composer in components/chat/*.
 */
export default function ChatRoomScreen() {
  const reportSending = useReportSheet()
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const inputRef = useRef<TextInputInstance>(null)
  const { userId: myId } = useSession()
  // Header data comes from the shared conversations store (no request once the list has loaded).
  const { row: convRow, refresh: refreshConvRow, unavailable } = useConversationRow(id)
  const isClub = convRow?.type === 'club'
  const isDm = convRow?.type === 'dm'

  const {
    messages, loading, error: messagesError, hasMore, loadMore, refresh,
    sendMessage, retryMessage, deleteMessage, editMessage, toggleReaction, uploadImage,
  } = useMessages(id)
  const { silencedUserIds, silenceUser } = useSilencedUsers()
  const mentionableUsers = useClubMentionables(isClub ? convRow?.club_id : null, myId)
  const composer = useChatComposer({ inputRef, mentionableUsers, sendMessage, editMessage, uploadImage })
  const badWord = useBadWordPrompt({ conversationId: id, isDm, myId, messages, loading })

  // Offline (#556): read and type; sending, reacting, deleting and blocking wait for a connection.
  const offline = useNeedsConnection()
  // Wide web shows the chat list on the left ((app)/_layout), so there is nothing to go back to.
  const besideList = !useIsNarrowWeb() && Platform.OS === 'web'
  const onComposerLayout = useLiftStatusBar()
  const [listRefreshing, setListRefreshing] = useState(false)
  const [picker, setPicker] = useState<{ message: MessageWithDetails; pos: { x: number; y: number } } | null>(null)
  const focusInputAfterPickerRef = useRef(false)
  const [viewingImage, setViewingImage] = useState<string | null>(null)
  const [headerMenuAnchor, setHeaderMenuAnchor] = useState<AnchorRect | null>(null)
  const [reportOpen, setReportOpen] = useState(false)

  useEffect(() => { setHeaderMenuAnchor(null) }, [id])

  // Through a ref, so `refreshRoom` is one function for good: `refreshConvRow` is new on every render.
  const refreshConvRowRef = useRef(refreshConvRow)
  refreshConvRowRef.current = refreshConvRow
  const refreshRoom = useCallback(() => {
    setListRefreshing(true)
    refreshConvRowRef.current()
    void refresh().finally(() => setListRefreshing(false))
  }, [refresh])

  // Silenced DMs are hidden from the list; kick out if opened via deep link or stale route.
  useEffect(() => {
    if (!convRow || convRow.type !== 'dm' || !convRow.other_user_id) return
    if (!silencedUserIds.has(convRow.other_user_id)) return
    openTab(router, routes.chat(), 'replace')
  }, [convRow, silencedUserIds, router])

  // Focus input after the reaction picker fully closes (Reply).
  useEffect(() => {
    if (!picker && focusInputAfterPickerRef.current) {
      focusInputAfterPickerRef.current = false
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [picker])

  // markRead lives in useMessages: debounced, on first open and on new incoming
  // messages only (not on pagination or our own sends).

  const otherName = convRow?.type === 'dm'
    ? chatPeerName({ first_name: convRow.other_user_first_name, last_name: convRow.other_user_last_name, username: convRow.other_user_username ?? '' })
    : ''
  // The header's picture and name open the other player's profile, or the club (#575).
  const titleTarget = convRow?.type === 'dm' && convRow.other_user_id && convRow.other_user_id !== myId
    ? routes.profileOf(convRow.other_user_id)
    : convRow?.type === 'club' && convRow.club_id ? routes.club(convRow.club_id) : null
  const headerTitle = convRow ? (isClub ? (convRow.club_name ?? 'Club Chat') : otherName) : '…'
  const headerAvatar = profileAvatarSmallUri(isDm ? convRow?.other_user_avatar_url : convRow?.club_avatar_url)

  // Leave, silence and delete all ask with the app's own dialog (#425). The picker is a Modal too, so
  // the dialog opens on the next tick, after it has closed.
  const confirmDialog = useConfirmDialog()
  const { ask } = confirmDialog
  const confirmSilenceUser = useCallback((senderId: string) => {
    setTimeout(() => ask({
      title: 'Block this user?',
      body: BLOCK_COPY.body,
      confirmLabel: BLOCK_COPY.confirm,
      onConfirm: () => { void silenceUser(senderId) },
    }), 0)
  }, [ask, silenceUser])
  const confirmDeleteMessage = useCallback((messageId: string) => {
    setTimeout(() => ask({
      title: 'Delete message?',
      body: `It's removed for ${isDm && otherName ? `you and ${otherName}` : 'everyone in this chat'}. This can't be undone.`,
      confirmLabel: 'Delete',
      onConfirm: () => { void deleteMessage(messageId) },
    }), 0)
  }, [ask, deleteMessage, isDm, otherName])

  const reportTarget = isDm && convRow?.other_user_id
    ? { id: convRow.other_user_id, name: chatPeerName({ first_name: convRow.other_user_first_name, last_name: convRow.other_user_last_name, username: convRow.other_user_username ?? 'player' }) }
    : null

  const dmHeaderMenuOptions = useMemo(() => {
    if (!convRow || convRow.type !== 'dm' || !convRow.other_user_id || !myId || convRow.other_user_id === myId) return []
    const oid = convRow.other_user_id
    return [
      { key: 'profile', label: 'View profile', onPress: () => router.push(routes.profileOf(oid)) },
      { key: 'report', label: 'Report player', destructive: true, onPress: () => setReportOpen(true) },
      { key: 'silence', label: BLOCK_COPY.menu, destructive: true, disabled: offline, onPress: () => confirmSilenceUser(oid) },
    ]
  }, [convRow, myId, router, confirmSilenceUser, offline])

  const { setReplyTo, startEdit } = composer
  // One time line per stretch of conversation instead of a time under every message.
  const headers = useMemo(() => timeHeaders(messages), [messages])
  // Messenger-style: in a DM the other person's picture sits beside the last message of each run.
  const runEnds = useMemo(() => lastOfRuns(messages, headers), [messages, headers])
  // One bubble; the platform list (ChatMessageList / .web) owns ordering and scrolling.
  const renderMessage = useCallback((item: MessageWithDetails) => {
    const isOwn = item.sender_id === myId
    const senderSilenced = !isOwn && silencedUserIds.has(item.sender_id)
    const replySilenced = !!(item.reply_to?.profiles?.id && silencedUserIds.has(item.reply_to.profiles.id))
    const header = headers.get(item.id)
    const bubble = (
      <MessageBubble
        message={item}
        isOwn={isOwn}
        showAvatar={isClub}
        peerAvatar={isClub || isOwn ? undefined : runEnds.has(item.id) ? 'show' : 'space'}
        contentSuppressed={senderSilenced}
        replyContentSuppressed={replySilenced}
        onViewPeerProfilePress={uid => router.push(routes.profileOf(uid))}
        onSilencePeerPress={isClub && !offline ? confirmSilenceUser : undefined}
        onLongPress={(message, pos) => setPicker({ message, pos })}
        onReplyPress={msg => setReplyTo(msg)}
        onImagePress={setViewingImage}
        onRetryPress={offline ? undefined : msg => void retryMessage(msg.id)}
        useChatGameCard={useChatGameCard}
      />
    )
    if (!header) return bubble
    return (
      <View>
        <Text style={shared.chatTimeHeader} accessibilityRole="header" testID="chat-time-header">{header}</Text>
        {bubble}
      </View>
    )
  }, [myId, isClub, silencedUserIds, router, confirmSilenceUser, retryMessage, setReplyTo, headers, runEnds, offline])

  const swipe = useChatSwipe()
  const blurComposer = useCallback(() => inputRef.current?.blur(), [])

  const replyTo = composer.replyTo
  const replyLabel = `Replying to ${replyTo?.profiles ? chatPeerName(replyTo.profiles) : 'message'}`
  const replyBody = replyTo?.profiles?.id && myId && replyTo.profiles.id !== myId && silencedUserIds.has(replyTo.profiles.id)
    ? 'Hidden'
    : (replyTo?.content ?? (replyTo?.image_url ? '📷 Image' : ''))

  if (unavailable) return <ChatUnavailable onOpenChat={() => openTab(router, routes.chat(), 'replace')} />

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Stack.Screen options={{ headerShown: false }} />

      <ChatRoomHeader
        title={headerTitle}
        avatarUri={headerAvatar}
        isClub={isClub}
        onBack={besideList ? undefined : () => (navigateBack(router, routes.chat()))}
        onOpenMenu={dmHeaderMenuOptions.length > 0 ? setHeaderMenuAnchor : undefined}
        onOpenTitle={titleTarget ? () => router.push(titleTarget) : undefined}
        openTitleLabel={isClub ? `Open ${headerTitle}` : `Open ${headerTitle}'s profile`}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        keyboardVerticalOffset={0}
      >
        {loading || (messagesError && messages.length === 0) ? (
          <ScreenState
            loading={loading}
            error={messagesError ? "Couldn't load messages. Check your connection and try again." : null}
            onRetry={refreshRoom}
          />
        ) : (
          <ChatRevealContext.Provider value={swipe.reveal}>
          {/* Swipe left anywhere on the chat to see each message's time (useChatSwipe). */}
          <View style={chatSwipeArea} {...swipe.panHandlers} testID="chat-swipe-area">
          <ChatMessageList
            messages={messages}
            myId={myId}
            renderMessage={renderMessage}
            hasMore={hasMore}
            onLoadMore={loadMore}
            refreshing={listRefreshing}
            onRefresh={refreshRoom}
            onUserDrag={blurComposer}
          />
          </View>
          </ChatRevealContext.Provider>
        )}
        <View onLayout={onComposerLayout}>
          <ChatComposer ref={inputRef} composer={composer} isClub={isClub} replyLabel={replyLabel} replyBody={replyBody} />
        </View>
      </KeyboardAvoidingView>

      <AnchorOptionsMenu
        visible={!!headerMenuAnchor}
        anchor={headerMenuAnchor}
        options={dmHeaderMenuOptions}
        onDismiss={() => setHeaderMenuAnchor(null)}
      />

      <ReactionPicker
        visible={!!picker}
        message={picker?.message ?? null}
        position={picker?.pos ?? { x: 0, y: 0 }}
        viewerUserId={myId}
        onReact={(msgId, emoji) => void toggleReaction(msgId, emoji)}
        onReply={msg => {
          setReplyTo(msg)
          focusInputAfterPickerRef.current = true
        }}
        onEdit={startEdit}
        onDelete={confirmDeleteMessage}
        onSilence={confirmSilenceUser}
        onDismiss={() => setPicker(null)}
      />

      <ImageViewer uri={viewingImage} onClose={() => setViewingImage(null)} />

      {confirmDialog.dialog}

      {/* Incoming DM with a bad word (useBadWordPrompt). */}
      <ConfirmDialog
        visible={badWord.visible}
        title="This player may be unsportsmanlike"
        body="Would you like to report this user?"
        confirmLabel="Report"
        cancelLabel="Close"
        onCancel={badWord.dismiss}
        onConfirm={() => {
          badWord.dismiss()
          // Defer so the dialog can close before the report sheet opens.
          setTimeout(() => setReportOpen(true), 0)
        }}
      />
      {reportTarget ? (
        <ReportSheet
          {...reportSending}
          visible={reportOpen}
          onDismiss={() => setReportOpen(false)}
          target={reportTarget}
          kind="dm"
          contextId={id ?? null}
          offerSilence={!silencedUserIds.has(reportTarget.id)}
          silenceByDefault
          onSilence={() => silenceUser(reportTarget.id)}
        />
      ) : null}
    </View>
  )
}

// Clips the times waiting off the right edge; on the web, vertical scrolling stays the browser's.
const chatSwipeArea = { flex: 1, overflow: 'hidden', ...(Platform.OS === 'web' ? { touchAction: 'pan-y' } : null) } as ViewStyle
