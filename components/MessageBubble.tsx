import React, { useMemo, useRef, useState } from 'react'
import { Animated, View, Image, Pressable, TouchableOpacity, Platform } from 'react-native'
import { Text } from './ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { theme } from '../constants/theme'
import { AnchorOptionsMenu } from './AnchorOptionsMenu'
import type { AnchorMenuOption, AnchorRect } from '../types'
import type { ChatGameCardProps, MessageWithDetails } from '../types'
import { profileAvatarSmallUri } from '../utils'
import { useChatImageUrl } from '../hooks/useChatImageUrl'
import type { ViewInstance } from 'react-native'
import { cityTime } from '../utils/cityTime'
import { hitSquare, hitV, TAP_MIN } from '../utils/hitArea'
import { ChatGameCard } from './chat/ChatGameCard'
import { InitialsTile } from './club/ClubListParts'
import { useChatReveal } from '../hooks/chat/useChatSwipe'
import { SWIPE_REVEAL } from '../utils/chatSwipe'
import { BLOCK_COPY, NEEDS_CONNECTION_COPY } from '../constants/copy'

/** The author line's drawn height (font xs, one line): its link pads up to 44 pt from this. */
const AUTHOR_LINE = 14

const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '🔥', '👏']

type Props = {
  message: MessageWithDetails
  isOwn: boolean
  showAvatar: boolean
  /**
   * Direct messages, like Messenger: the other person's picture beside the last message of each run
   * of theirs ('show'), and the same space kept empty beside the others so their bubbles line up ('space').
   */
  peerAvatar?: 'show' | 'space'
  /** When true (incoming only), hide body/media/reactions — user silenced sender. */
  contentSuppressed?: boolean
  /** When true, reply quote text is hidden (quoted author is silenced). */
  replyContentSuppressed?: boolean
  /** Club: optional profile link in name-row kebab menu. */
  onViewPeerProfilePress?: (userId: string) => void
  /** Club: silence action in name-row kebab menu. */
  onSilencePeerPress?: (userId: string) => void
  onLongPress: (message: MessageWithDetails, position: { x: number; y: number }) => void
  onReplyPress: (message: MessageWithDetails) => void
  onImagePress?: (url: string) => void
  /** Own message whose send failed (`_failed`): tapping the bubble retries it. */
  onRetryPress?: (message: MessageWithDetails) => void
  /** A game sent in chat: its card's view-model, handed in by the chat screen (`useChatGameCard`). */
  useChatGameCard: ChatGameCardProps['useChatGameCard']
}

function displayName(p: { first_name: string | null; last_name: string | null; username: string } | null) {
  if (!p) return 'Unknown'
  return [p.first_name, p.last_name].filter(Boolean).join(' ') || p.username
}

export function MessageBubble({
  message,
  isOwn,
  showAvatar,
  peerAvatar,
  contentSuppressed = false,
  replyContentSuppressed = false,
  onViewPeerProfilePress,
  onSilencePeerPress,
  onLongPress,
  onReplyPress,
  onImagePress,
  onRetryPress,
  useChatGameCard,
}: Props) {
  const peerKebabWrapRef = useRef<ViewInstance>(null)
  const [peerMenuVisible, setPeerMenuVisible] = useState(false)
  // Times show once per group of messages (a line above it, chatTimeline); tapping a message shows its own.
  const [timeShown, setTimeShown] = useState(false)
  // Swiping the chat left slides your own bubbles and every message's time in from the right.
  const reveal = useChatReveal()
  const [peerMenuAnchor, setPeerMenuAnchor] = useState<AnchorRect | null>(null)

  const deleted = !!message.deleted_at
  const hiddenIncoming = !isOwn && contentSuppressed
  // A game sent in chat (Dec 8 2026) draws as its card; its text is only for older builds and previews.
  const hasGame = !deleted && !hiddenIncoming && !!message.event_id
  const hasText = !deleted && !hiddenIncoming && !hasGame && !!message.content
  const hasImage = !deleted && !hiddenIncoming && !!message.image_url
  // chat-images is private: stored paths (and legacy public URLs) need a signed URL.
  const imageUri = useChatImageUrl(hasImage ? message.image_url : null)

  // Group reactions by emoji
  const reactionGroups: Record<string, number> = {}
  for (const r of message.message_reactions) {
    reactionGroups[r.emoji] = (reactionGroups[r.emoji] ?? 0) + 1
  }
  const reactions = Object.entries(reactionGroups)
  // Room under the bubble for the reactions that hang off it, when no status or time line is there.
  const reactionRoom = !hiddenIncoming && reactions.length > 0 && !(message._failed || message._sending || timeShown)

  const bubbleBg = isOwn ? theme.colors.primary : theme.colors.card
  const bubbleText = isOwn ? theme.colors.white : theme.colors.text

  const peerUserId = message.profiles?.id
  const peerMenuOptions = useMemo(() => {
    if (!peerUserId) return []
    const o: AnchorMenuOption[] = []
    if (onSilencePeerPress) {
      o.push({ key: 'silence', label: BLOCK_COPY.menu, destructive: true, onPress: () => onSilencePeerPress(peerUserId) })
    }
    return o
  }, [peerUserId, onSilencePeerPress])

  function openPeerKebabMenu() {
    peerKebabWrapRef.current?.measureInWindow((x, y, w, h) => {
      setPeerMenuAnchor({ x, y, width: w, height: h })
      setPeerMenuVisible(true)
    })
  }

  const failed = !!message._failed
  const unsent = !!message._sending || failed

  function openActionMenu(pageX: number, pageY: number) {
    if (!deleted && !unsent) onLongPress(message, { x: pageX, y: pageY })
  }

  const webMenuProps =
    Platform.OS === 'web'
      ? {
          onContextMenu: (e: { preventDefault?: () => void; nativeEvent: { pageX?: number; pageY?: number; clientX?: number; clientY?: number } }) => {
            if (hiddenIncoming || deleted || unsent) return
            e.preventDefault?.()
            const ne = e.nativeEvent
            const x = ne.clientX ?? ne.pageX ?? 0
            const y = ne.clientY ?? ne.pageY ?? 0
            openActionMenu(x, y)
          },
        }
      : null

  const bubblePressable = (
    <Pressable
      delayLongPress={350}
      onPress={failed && onRetryPress ? () => onRetryPress(message) : () => setTimeShown(v => !v)}
      accessibilityRole={failed ? 'button' : undefined}
      accessibilityLabel={failed ? (onRetryPress ? 'Message not sent. Tap to retry' : `Message not sent. ${NEEDS_CONNECTION_COPY.action}`) : undefined}
      onLongPress={hiddenIncoming ? undefined : e => {
        const { pageX, pageY } = e.nativeEvent
        openActionMenu(pageX, pageY)
      }}
      {...(webMenuProps ?? {})}
      style={{
        alignItems: isOwn ? 'flex-end' : 'flex-start',
        maxWidth: '100%',
      }}
    >
      {/* Reply quote */}
      {message.reply_to && message.reply_to.id && !deleted && !hiddenIncoming && (
        <TouchableOpacity
          onPress={() => onReplyPress(message)}
          style={{
            borderLeftWidth: 2,
            borderLeftColor: theme.colors.primary,
            paddingLeft: 8,
            marginBottom: 4,
          }}
        >
          <Text style={{ fontSize: theme.font.size.xs, color: theme.colors.primaryText, fontWeight: theme.font.weight.semibold }}>
            {replyContentSuppressed
              ? 'Message'
              : (message.reply_to.profiles ? displayName(message.reply_to.profiles) : 'Message')}
          </Text>
          <Text style={{ fontSize: theme.font.size.xs, color: theme.colors.subtext }}>
            {replyContentSuppressed
              ? 'Hidden — you blocked this person'
              : message.reply_to.deleted_at
                ? 'Deleted message'
                : message.reply_to.image_url && !message.reply_to.content
                  ? '📷 Image'
                  : message.reply_to.content ?? ''}
          </Text>
        </TouchableOpacity>
      )}

      {/* Bubble + overlapping reactions */}
      <View style={{ position: 'relative', marginBottom: !hiddenIncoming && reactions.length > 0 ? 14 : 0 }}>
        <View style={{
          backgroundColor: deleted || hiddenIncoming ? 'transparent' : hasGame ? theme.colors.card : bubbleBg,
          borderRadius: 18,
          borderBottomLeftRadius: !isOwn ? 4 : 18,
          borderBottomRightRadius: isOwn ? 4 : 18,
          borderWidth: deleted || hiddenIncoming ? 1 : 0,
          borderColor: theme.colors.border,
          overflow: 'hidden',
        }}>
          {hiddenIncoming ? (
            <Text style={{
              fontSize: theme.font.size.sm,
              color: theme.colors.subtext,
              fontStyle: 'italic',
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}>
              Message hidden — you silenced this person.
            </Text>
          ) : deleted ? (
            <Text style={{
              fontSize: theme.font.size.sm,
              color: theme.colors.subtext,
              fontStyle: 'italic',
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}>
              Message deleted
            </Text>
          ) : (
            <>
              {hasGame && <ChatGameCard eventId={message.event_id!} fallbackText={message.content} useChatGameCard={useChatGameCard} />}
              {hasImage && (
                <Pressable onPress={() => { if (imageUri) onImagePress?.(imageUri) }} disabled={!imageUri}>
                  <Image
                    source={imageUri ? { uri: imageUri } : undefined}
                    style={{ width: 220, height: 180, borderRadius: hasText ? 0 : 18, backgroundColor: theme.colors.background }}
                    resizeMode="cover"
                  />
                </Pressable>
              )}
              {hasText && (
                <Text style={{
                  fontFamily: theme.fonts.body,
                  fontSize: theme.font.size.md,
                  color: bubbleText,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  lineHeight: 20,
                }}>
                  {message.content}
                  {message.edited_at && !unsent
                    ? <Text style={{ fontSize: theme.font.size.xs, color: isOwn ? theme.colors.white + '99' : theme.colors.subtext, fontStyle: 'italic' }}>{' (edited)'}</Text>
                    : null}
                </Text>
              )}
            </>
          )}
        </View>

        {/* Reactions — iMessage-style, overlapping the bottom of the bubble */}
        {!hiddenIncoming && reactions.length > 0 && (
          <View style={{
            position: 'absolute',
            bottom: -14,
            ...(isOwn ? { right: 8 } : { left: 8 }),
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 3,
            zIndex: 1,
          }}>
            {reactions.map(([emoji, count]) => (
              <View key={emoji} style={{
                flexDirection: 'row', alignItems: 'center', gap: 2,
                backgroundColor: theme.colors.card,
                borderRadius: theme.radius.full,
                paddingHorizontal: 6, paddingVertical: 3,
                borderWidth: 1, borderColor: theme.colors.border,
                shadowColor: theme.colors.black,
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.12,
                shadowRadius: 2,
                elevation: 2,
              }}>
                <Text style={{ fontSize: theme.font.size.smd }}>{emoji}</Text>
                {count > 1 && (
                  <Text style={{ fontSize: theme.font.size.xs, color: theme.colors.subtext }}>{count}</Text>
                )}
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Sending / failed, or this message's time once tapped. Otherwise nothing: the group's time is above it. */}
      {failed || message._sending || timeShown ? (
      <Text style={{
        fontFamily: failed ? theme.fonts.bodySemiBold : theme.fonts.body,
        fontSize: theme.font.size.xs,
        color: failed ? theme.colors.error : message._sending ? theme.colors.primaryText : theme.colors.subtext,
        marginTop: 2,
        marginHorizontal: 4,
        fontStyle: message._sending ? 'italic' : 'normal',
      }}>
        {failed ? (onRetryPress ? 'Not sent · Tap to retry' : `Not sent · ${NEEDS_CONNECTION_COPY.action}`) : message._sending ? 'Sending…' : messageTime(message.created_at)}
      </Text>
      ) : reactionRoom ? (
        <View style={{ height: REACTION_ROOM }} />
      ) : null}
    </Pressable>
  )

  // The sender's picture and name open their profile (#575); not for your own or a silenced player's.
  const openAuthor = !isOwn && !hiddenIncoming && peerUserId && onViewPeerProfilePress ? () => onViewPeerProfilePress(peerUserId) : undefined
  const authorLinkLabel = message.profiles ? `Open ${displayName(message.profiles)}'s profile` : undefined
  const showPeerKebab = !isOwn && showAvatar && message.profiles && !hiddenIncoming && peerMenuOptions.length > 0

  return (
    <>
    <View style={{ position: 'relative' }}>
    <Animated.View
      style={{
        flexDirection: isOwn ? 'row-reverse' : 'row',
        alignItems: 'flex-end',
        // Messenger-like: bubbles reach close to the edges; an avatar column only in club chats.
        marginHorizontal: CHAT_EDGE,
        marginBottom: 4,
        gap: 8,
        opacity: message._sending ? 0.6 : failed ? 0.85 : 1,
        transform: isOwn && reveal ? [{ translateX: reveal.offset }] : [],
      }}
    >
      {!isOwn && (showAvatar || peerAvatar) ? (
      // Level with the bubble's bottom, not with the room kept under it for reactions.
      <View style={{ width: 28, marginBottom: reactionRoom ? REACTION_ROOM : 0 }}>
        {(showAvatar || peerAvatar === 'show') && (
          <Pressable
            disabled={!openAuthor}
            onPress={openAuthor}
            style={{ width: TAP_MIN, height: TAP_MIN, margin: -(TAP_MIN - 28) / 2, alignItems: 'center', justifyContent: 'center' }}
            role={openAuthor ? 'link' : undefined}
            accessibilityRole={openAuthor ? 'link' : undefined}
            accessibilityLabel={openAuthor ? authorLinkLabel : undefined}
          >
          {!hiddenIncoming && message.profiles ? (
            // Their photo, else their initials on their colour, like the chat list (and Messenger).
            <InitialsTile
              name={displayName(message.profiles)}
              uri={profileAvatarSmallUri(message.profiles.avatar_url) ?? null}
              size={28} radius={14} initialsSize={theme.font.size.xs}
            />
          ) : (
          <View style={{
            width: 28, height: 28, borderRadius: 14,
            backgroundColor: theme.colors.border,
            alignItems: 'center', justifyContent: 'center',
          }}>
            <Ionicons name="person" size={14} color={theme.colors.subtext} />
          </View>
          )}
          </Pressable>
        )}
      </View>
      ) : null}

      <View style={{ maxWidth: BUBBLE_MAX_WIDTH, alignItems: isOwn ? 'flex-end' : 'flex-start' }}>
        {!isOwn && showAvatar && message.profiles && (
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            marginBottom: 2,
            marginLeft: 2,
            maxWidth: '100%',
          }}>
            <Pressable
              disabled={!openAuthor}
              onPress={openAuthor}
              style={[{ flexShrink: 1, minWidth: TAP_MIN }, openAuthor ? hitV(AUTHOR_LINE) : null]}
              role={openAuthor ? 'link' : undefined}
              accessibilityRole={openAuthor ? 'link' : undefined}
              accessibilityLabel={openAuthor ? authorLinkLabel : undefined}
              testID={openAuthor ? 'message-author-link' : undefined}
            >
              <Text
                style={{
                  fontSize: theme.font.size.xs,
                  color: theme.colors.subtext,
                }}
                numberOfLines={1}
              >
                {hiddenIncoming ? 'Blocked user' : displayName(message.profiles)}
              </Text>
            </Pressable>
            {showPeerKebab ? (
              <View ref={peerKebabWrapRef} collapsable={false}>
                <Pressable
                  onPress={openPeerKebabMenu}
                  style={hitSquare(16)}
                  accessibilityRole="button"
                  accessibilityLabel="Open menu for this person"
                >
                  <Ionicons name="ellipsis-vertical" size={16} color={theme.colors.subtext} />
                </Pressable>
              </View>
            ) : null}
          </View>
        )}

        {bubblePressable}
      </View>
    </Animated.View>
    {reveal?.active ? (
      <Animated.View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{
          position: 'absolute', right: CHAT_EDGE, top: 0, bottom: 4,
          width: SWIPE_REVEAL - 8, justifyContent: 'center', alignItems: 'flex-end',
          opacity: reveal.offset.interpolate({ inputRange: [-SWIPE_REVEAL, 0], outputRange: [1, 0] }),
          transform: [{ translateX: Animated.add(reveal.offset, SWIPE_REVEAL) }],
        }}
      >
        <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.xs, color: theme.colors.subtext }} numberOfLines={1}>
          {messageTime(message.created_at)}
        </Text>
      </Animated.View>
    ) : null}
    </View>

    <AnchorOptionsMenu
      visible={peerMenuVisible}
      anchor={peerMenuAnchor}
      options={peerMenuOptions}
      onDismiss={() => {
        setPeerMenuVisible(false)
        setPeerMenuAnchor(null)
      }}
    />
    </>
  )
}

/** Space between the bubbles and the screen's edges (Messenger and iMessage keep it small). */
const CHAT_EDGE = 12
/** Height the reactions hang below a bubble. */
const REACTION_ROOM = 14
/** How wide a bubble may grow. */
const BUBBLE_MAX_WIDTH = '80%'

function messageTime(iso: string): string {
  return cityTime(new Date(iso))
}

export { REACTION_EMOJIS }
