import React, { useEffect, useState } from 'react'
import { View, FlatList, TouchableOpacity, Modal, ScrollView, StyleSheet } from 'react-native'
import { Text, TextInput } from '../ui/Text'
import { RefreshControl } from '../RefreshControl'
import { Image } from 'expo-image'
import Ionicons from '@expo/vector-icons/Ionicons'
import { theme, shared, DESKTOP } from '../../constants'
import { BLOCK_COPY, NEEDS_CONNECTION_COPY } from '../../constants/copy'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import { lastMessagePreview, timeAgo } from '../../utils/chatUtils'
import { profileAvatarSmallUri, profileDisplayName } from '../../utils'
import { searchMembers } from '../../lib/memberSearch'
import type { ChatInboxProps, ConversationRow, Profile } from '../../types'
import { EmptyState, KeyboardSpace, ScreenHeader, ScreenState, useConfirmDialog } from '../ui'
import { DELETED_USER_LABEL } from '../../constants/copy'
import { Spinner } from '../ui/Spinner'
import { ClubChatTile, ConversationListRow } from './ChatListParts'

function conversationTitle(row: ConversationRow): string {
  if (row.type === 'club') return row.club_name ?? 'Club Chat'
  // A DM whose other member is gone: that person deleted their account.
  if (!row.other_user_id) return DELETED_USER_LABEL
  return profileDisplayName({
    username: row.other_user_username ?? 'Direct Message',
    first_name: row.other_user_first_name,
    last_name: row.other_user_last_name,
  })
}

// ── User search for starting a new DM ─────────────────────────────────────────
function NewDMModal({ visible, onDismiss, onSelect, silencedUserIds, myId }: {
  visible: boolean
  onDismiss: () => void
  onSelect: (userId: string) => void
  silencedUserIds: Set<string>
  myId: string
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Profile[]>([])
  const [searching, setSearching] = useState(false)
  // Offline (#556): say so instead of "No users found"; the search runs by itself once back.
  const offline = useNeedsConnection()

  useEffect(() => {
    if (!query.trim() || offline) { setResults([]); return }
    const t = setTimeout(async () => {
      setSearching(true)
      try {
        setResults(await searchMembers(query, { limit: 20, exclude: [myId] }) as Profile[])
      } catch (e) {
        console.error('[NewDMModal] search', (e as Error)?.message)
        setResults([])
      }
      setSearching(false)
    }, 300)
    return () => clearTimeout(t)
  }, [query, myId, offline])

  function handleDismiss() {
    setQuery('')
    setResults([])
    onDismiss()
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleDismiss}>
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <View style={{
          flexDirection: 'row', alignItems: 'center',
          paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.lg, paddingBottom: theme.spacing.md,
          borderBottomWidth: 1, borderBottomColor: theme.colors.border,
          gap: theme.spacing.md,
        }}>
          <TextInput
            autoFocus
            placeholder="Search by name or username…"
            placeholderTextColor={theme.colors.subtext}
            value={query}
            onChangeText={setQuery}
            style={{
              flex: 1, height: 40,
              backgroundColor: theme.colors.card,
              borderRadius: theme.radius.lg,
              paddingHorizontal: 14,
              fontSize: theme.font.size.md,
              color: theme.colors.text,
            }}
          />
          <TouchableOpacity onPress={handleDismiss}>
            <Text style={{ color: theme.colors.primaryText, fontSize: theme.font.size.md }}>Cancel</Text>
          </TouchableOpacity>
        </View>

        {offline ? (
          <EmptyState icon="cloud-offline-outline" title={NEEDS_CONNECTION_COPY.search} body={NEEDS_CONNECTION_COPY.hint} testID="new-chat-needs-connection" />
        ) : searching ? (
          <View style={{ padding: theme.spacing.xl, alignItems: 'center' }}>
            <Spinner color={theme.colors.primaryText} />
          </View>
        ) : (
          <KeyboardSpace>
            <FlatList
              keyboardShouldPersistTaps="handled"
              data={results.filter(p => !silencedUserIds.has(p.id))}
              keyExtractor={p => p.id}
              renderItem={({ item }) => {
                const name = profileDisplayName(item)
                return (
                  <TouchableOpacity
                    onPress={() => {
                      handleDismiss()
                      onSelect(item.id)
                    }}
                    style={{
                      flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md,
                      paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md,
                      borderBottomWidth: 1, borderBottomColor: theme.colors.border,
                    }}
                  >
                    <View style={{
                      width: 44, height: 44, borderRadius: 22,
                      backgroundColor: theme.colors.border,
                      alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
                    }}>
                      {profileAvatarSmallUri(item.avatar_url, 120) ? (
                        <Image source={{ uri: profileAvatarSmallUri(item.avatar_url, 120)! }} style={{ width: 44, height: 44 }} contentFit="cover" transition={150} />
                      ) : (
                        <Ionicons name="person" size={22} color={theme.colors.subtext} />
                      )}
                    </View>
                    <View>
                      <Text style={{ fontSize: theme.font.size.md, fontWeight: theme.font.weight.medium, color: theme.colors.text }}>
                        {name}
                      </Text>
                      <Text style={{ fontSize: theme.font.size.sm, color: theme.colors.subtext }}>@{item.username}</Text>
                    </View>
                  </TouchableOpacity>
                )
              }}
              ListEmptyComponent={(query.trim() ? (
                <Text style={[shared.caption, { textAlign: 'center', padding: theme.spacing.xl }]}>
                  No users found
                </Text>
              ) : null) ?? undefined}
            />
          </KeyboardSpace>
        )}
      </View>
    </Modal>
  )
}

// ── The chat list ─────────────────────────────────────────────────────────────
/**
 * Every chat the player has. On phones it is the Chat tab: club chats as tiles, then direct
 * messages, unread first. On wide web (`pane`) it is the column left of the open chat, like
 * Messenger: one list, newest first (a row must not jump away when opening it marks it read), the
 * open chat highlighted, and picking another swaps the chat in the middle. What it shows and does
 * comes from `useChatInbox`.
 */
export function ChatInbox({ myId, inbox, bottomInset = 0, pane = false, openId = null }: ChatInboxProps) {
  const {
    conversations, anyHidden, hasData, loading, error, refreshing, refresh, unreadChats, markingAll, markAllRead,
    openConversation, openDm, silencedUserIds, silenceUser,
  } = inbox
  const offline = useNeedsConnection()
  const [newDMVisible, setNewDMVisible] = useState(false)
  const silenceConfirm = useConfirmDialog('silence-dialog')
  function confirmSilenceFromList(otherUserId: string, label: string) {
    silenceConfirm.ask({
      title: `Block ${label}?`,
      body: BLOCK_COPY.body,
      confirmLabel: BLOCK_COPY.confirm,
      onConfirm: () => { void silenceUser(otherUserId) },
    })
  }

  function rowProps(item: ConversationRow) {
    const title = conversationTitle(item)
    const canSilenceDm = item.type === 'dm' && item.other_user_id && item.other_user_id !== myId
    return {
      row: item,
      title,
      preview: lastMessagePreview(item, myId, silencedUserIds),
      time: timeAgo(item.last_message_at),
      avatarUri: item.type === 'dm' ? profileAvatarSmallUri(item.other_user_avatar_url, 120) : null,
      onPress: () => openConversation(item),
      onSilence: canSilenceDm && !offline ? () => confirmSilenceFromList(item.other_user_id!, title) : undefined,
    }
  }

  // Club chats as tiles on top, direct messages below (Party invite layout).
  const clubChats = pane ? [] : conversations.filter(r => r.type === 'club')
  const directChats = pane ? conversations : conversations.filter(r => r.type !== 'club')

  const listHeader = (
    <>
      {unreadChats > 0 && (
        <View style={styles.unreadRow}>
          <Text style={styles.unreadText} testID="chat-unread-summary">
            {unreadChats === 1 ? '1 unread chat' : `${unreadChats} unread chats`}
          </Text>
          <TouchableOpacity
            onPress={() => void markAllRead()}
            disabled={markingAll || offline}
            accessibilityRole="button"
            accessibilityLabel="Mark all chats read"
            style={[styles.readAll, offline && shared.buttonDisabled]}
            testID="chat-read-all"
          >
            <Ionicons name="checkmark-done" size={18} color={theme.colors.primaryText} />
            <Text style={styles.readAllText}>Mark all read</Text>
          </TouchableOpacity>
        </View>
      )}
      {clubChats.length > 0 && (
        <>
          <Text style={styles.section} accessibilityRole="header">Club chats</Text>
          <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles} testID="club-chats">
            {clubChats.map(r => <ClubChatTile key={r.conversation_id} {...rowProps(r)} />)}
          </ScrollView>
        </>
      )}
      {directChats.length > 0 && clubChats.length > 0 && (
        <Text style={styles.section} accessibilityRole="header">Messages</Text>
      )}
      {conversations.length === 0 && (
        <View style={[shared.centered, { paddingTop: 60 }]}>
          <Ionicons name="chatbubbles-outline" size={48} color={theme.colors.border} />
          <Text style={[shared.body, { marginTop: theme.spacing.md, color: theme.colors.subtext, textAlign: 'center', paddingHorizontal: theme.spacing.xl }]}>
            {anyHidden
              ? 'No conversations here. Direct chats with people you blocked stay hidden until you unblock them under Profile → Blocked people.'
              : 'No messages yet.\nTap New to start a conversation.'}
          </Text>
        </View>
      )}
    </>
  )

  return (
    <View style={pane ? styles.pane : shared.screen} testID={pane ? 'chat-pane' : undefined}>
      {/* Header: the same ScreenHeader as Events and Clubs, so the title doesn't jump between tabs */}
      <ScreenHeader
        title="Chat"
        right={
          <TouchableOpacity
            onPress={() => setNewDMVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="New message"
            testID="chat-new"
            style={styles.newButton}
          >
            <Ionicons name="add" size={20} color={theme.colors.white} />
            <Text style={styles.newText}>New</Text>
          </TouchableOpacity>
        }
      />
      <View style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.sm }}>
        <TouchableOpacity onPress={() => setNewDMVisible(true)} accessibilityRole="button" accessibilityLabel="Search people" style={styles.search}>
          <Ionicons name="search-outline" size={18} color={theme.colors.subtext} />
          <Text style={styles.searchText}>Search people</Text>
        </TouchableOpacity>
      </View>

      <ScreenState
        loading={loading}
        ready={hasData}
        error={error ? "Couldn't load your chats. Check your connection and try again." : null}
        onRetry={() => void refresh()}
      >
        <FlatList
          keyboardShouldPersistTaps="handled"
          data={directChats}
          keyExtractor={r => r.conversation_id}
          renderItem={({ item }) => <ConversationListRow {...rowProps(item)} selected={item.conversation_id === openId} />}
          contentContainerStyle={{ paddingHorizontal: pane ? theme.spacing.sm : theme.spacing.lg, paddingBottom: bottomInset + 16 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void refresh()}
              tintColor={theme.colors.primary}
            />
          }
          ListHeaderComponent={listHeader}
        />
      </ScreenState>

      <NewDMModal
        visible={newDMVisible}
        onDismiss={() => setNewDMVisible(false)}
        onSelect={openDm}
        silencedUserIds={silencedUserIds}
        myId={myId}
      />
      {silenceConfirm.dialog}
    </View>
  )
}

const styles = StyleSheet.create({
  // 300 px on a tablet-width window up to DESKTOP.chatList, so the open chat keeps the most room.
  pane: {
    width: '36%',
    minWidth: 300,
    maxWidth: DESKTOP.chatList,
    flexShrink: 0,
    borderRightWidth: 1,
    borderRightColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary,
  },
  newText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.smd, color: theme.colors.white },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.card,
    marginTop: theme.spacing.xs,
  },
  searchText: { fontFamily: theme.fonts.body, fontSize: theme.font.size.base, color: theme.colors.subtext },
  section: {
    fontFamily: theme.fonts.display,
    fontSize: theme.font.size.lg,
    color: theme.colors.text,
    paddingHorizontal: theme.spacing.sm,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  unreadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  unreadText: { fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtext, flexShrink: 1 },
  readAll: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: theme.spacing.sm },
  readAllText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.sm, color: theme.colors.primaryText },
  tiles: { gap: 12, paddingHorizontal: theme.spacing.sm, paddingBottom: theme.spacing.xs },
})
