import React, { useState } from 'react'
import { PollBlock } from './club/PollBlock'
import { pollOf } from '../utils/clubPoll'
import { Animated, View, TouchableOpacity, ScrollView, StyleSheet, Platform, Modal, Pressable, KeyboardAvoidingView } from 'react-native'
import { Text, TextInput } from './ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { shared, theme, CLUB_POST_COMMENT_MAX, CLUB_POST_BODY_MAX } from '../constants'
import type { ClubPostCardHook, ClubPostCommentWithAuthor, ClubPostComposerHook, ClubPostWithFeed } from '../types'
import { profileAvatarSmallUri, profileDisplayName } from '../utils'
import { ProfileAvatar } from './ProfileAvatar'
import { LinkedText } from './LinkedText'
import { Spinner } from './ui/Spinner'
import { SheetGrabber } from './ui/SheetGrabber'
import { useSheetDrag } from '../hooks/useSheetDrag'
import { cityDateTime } from '../utils/cityTime'
import { hitSquare } from '../utils/hitArea'
import { NEEDS_CONNECTION_COPY } from '../constants/copy'

function formatPostTime(iso: string): string {
  const normalized = /[Z+]/.test(iso) ? iso : iso + 'Z'
  const d = new Date(normalized)
  return cityDateTime(d, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

type ClubPostCardProps = {
  post: ClubPostWithFeed
  likedByMe: boolean
  currentUserId: string | null
  isClubMember: boolean
  onDataChanged: () => void
  /** Club polls (#175): the viewer owns the club (Create event), and member names for "who picked". */
  isClubOwner?: boolean
  memberName?: (userId: string) => string
  /** The club's name, for the game a time poll creates (#673). */
  clubName?: string | null
  /** The card's like, comment and poll actions: `useClubPostCard` (hooks/club), called once per card. */
  useClubPostCard: ClubPostCardHook
}

export function ClubPostCard({
  post,
  likedByMe,
  currentUserId,
  isClubMember,
  onDataChanged,
  isClubOwner = false,
  memberName = () => 'Member',
  clubName = null,
  useClubPostCard,
}: ClubPostCardProps) {
  const poll = pollOf(post)
  const {
    offline, likeBusy, toggleLike, commentDraft, setCommentDraft, commentBusy, submitComment,
    vote, openProfile, openGame, createGame,
  } = useClubPostCard(post, { likedByMe, currentUserId, isClubMember, onDataChanged, clubName })
  const [commentsOpen, setCommentsOpen] = useState(false)

  const author = post.profiles
  const likeCount = post.club_post_likes?.[0]?.count ?? 0
  const comments = post.club_post_comments ?? []

  // Public bucket: the URL is built synchronously, so the avatar paints on the first render.
  const avatarUri = profileAvatarSmallUri(author?.avatar_url)

  const authorName = author ? profileDisplayName(author) : 'Member'

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => author && openProfile(author.id)}
          accessibilityRole="button"
          accessibilityLabel={`${authorName} profile`}
        >
          <ProfileAvatar uri={avatarUri} border={author?.selected_border ?? null} size={40} />
        </TouchableOpacity>
        <View style={{ flex: 1, minWidth: 0 }}>
          <TouchableOpacity onPress={() => author && openProfile(author.id)}>
            <Text style={styles.authorName}>{authorName}</Text>
          </TouchableOpacity>
          <Text style={styles.meta}>{formatPostTime(post.created_at)}</Text>
        </View>
      </View>

      <LinkedText text={post.body} style={styles.body} />
      {poll ? (
        <PollBlock
          postId={post.id}
          poll={poll}
          question={post.body}
          currentUserId={isClubMember ? currentUserId : null}
          isOwner={isClubOwner}
          memberName={memberName}
          onVote={vote}
          onOpenGame={openGame}
          onCreateGame={createGame}
        />
      ) : null}

      <View style={styles.actions}>
        <TouchableOpacity
          onPress={() => void toggleLike()}
          disabled={!currentUserId || !isClubMember || likeBusy || offline}
          style={[ACTION_HIT, offline && shared.buttonDisabled]}
          testID="club-post-like"
          accessibilityRole="button"
          accessibilityLabel={likedByMe ? 'Unlike' : 'Like'}
        >
          <View style={styles.actionBtn}>
          {likeBusy ? (
            <Spinner size="small" color={theme.colors.primaryText} />
          ) : (
            <Ionicons
              name={likedByMe ? 'heart' : 'heart-outline'}
              size={20}
              color={likedByMe ? theme.colors.error : theme.colors.subtext}
            />
          )}
          <Text style={[styles.actionLabel, likedByMe && { color: theme.colors.error }]}>
            {likeCount === 0 ? 'Like' : String(likeCount)}
          </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setCommentsOpen(o => !o)}
          style={ACTION_HIT}
          accessibilityRole="button"
          accessibilityLabel={commentsOpen ? 'Hide comments' : 'Show comments'}
        >
          <View style={styles.actionBtn}>
          <Ionicons name="chatbubble-outline" size={18} color={theme.colors.subtext} />
          <Text style={styles.actionLabel}>
            {comments.length === 0 ? 'Comment' : `${comments.length}`}
          </Text>
          </View>
        </TouchableOpacity>
      </View>

      {commentsOpen && (
        <View style={styles.commentsSection}>
          <ScrollView style={styles.commentsScroll} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {comments.length === 0 ? (
              <Text style={shared.caption}>No comments yet.</Text>
            ) : (
              comments.map(c => (
                <ClubPostCommentLine key={c.id} comment={c} onOpenProfile={openProfile} />
              ))
            )}
          </ScrollView>
          {currentUserId && isClubMember && (
            <View style={styles.commentComposer}>
              <TextInput
                value={commentDraft}
                onChangeText={setCommentDraft}
                placeholder={offline ? NEEDS_CONNECTION_COPY.comment : 'Write a comment…'}
                placeholderTextColor={theme.colors.subtext}
                style={styles.commentInput}
                multiline
                maxLength={CLUB_POST_COMMENT_MAX}
                editable={!commentBusy}
              />
              <TouchableOpacity
                onPress={() => void submitComment()}
                disabled={commentBusy || offline || !commentDraft.trim()}
                testID="club-comment-send"
                style={[styles.commentSend, (!commentDraft.trim() || commentBusy || offline) && { opacity: 0.45 }]}
              >
                {commentBusy
                  ? <Spinner size="small" color={theme.colors.primaryText} />
                  : <Ionicons name="send" size={18} color={theme.colors.primaryText} />
                }
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </View>
  )
}

function ClubPostCommentLine({ comment, onOpenProfile }: { comment: ClubPostCommentWithAuthor; onOpenProfile: (userId: string) => void }) {
  const p = comment.profiles
  const avatarUri = profileAvatarSmallUri(p?.avatar_url)

  const name = p ? profileDisplayName(p) : 'Member'

  return (
    <View style={styles.commentRow}>
      <TouchableOpacity onPress={() => onOpenProfile(comment.user_id)}>
        <ProfileAvatar uri={avatarUri} border={p?.selected_border ?? null} size={28} />
      </TouchableOpacity>
      <View style={{ flex: 1, minWidth: 0 }}>
        <TouchableOpacity onPress={() => onOpenProfile(comment.user_id)}>
          <Text style={styles.commentAuthor} numberOfLines={1}>{name}</Text>
        </TouchableOpacity>
        <LinkedText text={comment.body} style={styles.commentBody} />
        <Text style={styles.commentTime}>{formatPostTime(comment.created_at)}</Text>
      </View>
    </View>
  )
}

type ClubPostComposerModalProps = {
  visible: boolean
  clubId: string
  onClose: () => void
  onCreated: () => void
  /** The composer's text and save: `useClubPostComposer` (hooks/club), from the club screen. */
  useClubPostComposer: ClubPostComposerHook
}

export function ClubPostComposerModal({ visible, clubId, onClose, onCreated, useClubPostComposer }: ClubPostComposerModalProps) {
  const { offline, body, setBody, busy, error, submit, handleClose } = useClubPostComposer(clubId, onClose, onCreated)

  const isWeb = Platform.OS === 'web'
  // Phones: drag the composer down by its bar to close it, like every sheet.
  const drag = useSheetDrag(handleClose, visible)

  return (
    <Modal visible={visible} transparent animationType={isWeb ? 'fade' : 'slide'} onRequestClose={handleClose}>
      <View
        style={[
          styles.composerOverlay,
          isWeb ? styles.composerOverlayWeb : styles.composerOverlayNative,
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
        />
        <KeyboardAvoidingView
          style={styles.composerKeyboardAvoid}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={0}
        >
          <Animated.View style={[styles.composerSheet, isWeb ? styles.composerSheetWeb : [styles.composerSheetNative, drag.sheetStyle]]}>
            {!isWeb ? (
              <SheetGrabber {...drag.grabProps} style={shared.sheetGrabZoneLg}>
                <Text style={[shared.subheading, styles.composerTitle]}>New club post</Text>
              </SheetGrabber>
            ) : null}
            <ScrollView
              style={styles.composerScroll}
              contentContainerStyle={styles.composerScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              {isWeb ? <Text style={[shared.subheading, styles.composerTitle]}>New club post</Text> : null}
              <Text style={[shared.caption, { marginBottom: theme.spacing.sm }]}>
                Visible to members of this club.
              </Text>
              <TextInput
                value={body}
                onChangeText={setBody}
                placeholder="Share an update…"
                placeholderTextColor={theme.colors.subtext}
                style={[shared.input, shared.inputMultiline, styles.composerInput]}
                multiline
                maxLength={CLUB_POST_BODY_MAX}
                editable={!busy}
                textAlignVertical="top"
                accessibilityLabel="Post"
              />
              {error ? <Text style={[shared.errorText, shared.mt_sm]} role="alert" testID="club-post-error">{error}</Text> : null}
              <View style={styles.composerActions}>
                <TouchableOpacity
                  onPress={handleClose}
                  disabled={busy}
                  style={[shared.buttonBase, shared.buttonSecondary, { flex: 1 }]}
                >
                  <Text style={shared.buttonLabelSecondary}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void submit()}
                  disabled={busy || offline || !body.trim()}
                  testID="club-post-submit"
                  style={[shared.buttonBase, shared.buttonPrimary, { flex: 1 }, (busy || offline || !body.trim()) && shared.buttonDisabled]}
                >
                  {busy
                    ? <Spinner color={theme.colors.white} />
                    : <Text style={shared.buttonLabelPrimary}>{offline ? NEEDS_CONNECTION_COPY.action : 'Post'}</Text>
                  }
                </TouchableOpacity>
              </View>
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  )
}

const ACTION_HIT = hitSquare(28)

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    ...theme.shadow.card,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    ...theme.shadow.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  authorName: {
    fontSize: theme.font.size.md,
    fontWeight: theme.font.weight.semibold,
    color: theme.colors.text,
  },
  meta: {
    fontSize: theme.font.size.xs,
    color: theme.colors.subtext,
    marginTop: 2,
  },
  body: {
    ...shared.body,
    lineHeight: 22,
    marginBottom: theme.spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.lg,
    paddingTop: theme.spacing.xs,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  /** Like and Comment are drawn 28 pt tall; the touchable reaches 44 without moving them (#670). */
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: theme.spacing.xs,
  },
  actionLabel: {
    fontSize: theme.font.size.sm,
    color: theme.colors.subtext,
    fontWeight: theme.font.weight.medium,
  },
  commentsSection: {
    marginTop: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  commentsScroll: {
    maxHeight: 220,
    marginBottom: theme.spacing.sm,
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  commentAuthor: {
    fontSize: theme.font.size.sm,
    fontWeight: theme.font.weight.semibold,
    color: theme.colors.text,
  },
  commentBody: {
    fontSize: theme.font.size.sm,
    color: theme.colors.text,
    marginTop: 2,
  },
  commentTime: {
    fontSize: theme.font.size.xs,
    color: theme.colors.subtext,
    marginTop: 4,
  },
  commentComposer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: theme.spacing.sm,
  },
  commentInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    paddingTop: Platform.OS === 'ios' ? 10 : 8,
    fontSize: theme.font.size.md,
  },
  commentSend: {
    padding: theme.spacing.sm,
    marginBottom: 4,
  },
  composerOverlay: {
    flex: 1,
    backgroundColor: theme.colors.overlay,
  },
  composerOverlayWeb: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.lg,
  },
  composerOverlayNative: {
    justifyContent: 'flex-end',
  },
  composerSheet: {
    backgroundColor: theme.colors.card,
    padding: theme.spacing.lg,
    width: '100%',
    ...theme.shadow.md,
  },
  composerSheetWeb: {
    maxWidth: 440,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  composerSheetNative: {
    height: '100%',
    borderTopLeftRadius: theme.radius.lg,
    borderTopRightRadius: theme.radius.lg,
  },
  composerKeyboardAvoid: { width: '100%' },
  composerScroll: {
    flex: 1,
  },
  composerScrollContent: {
    flexGrow: 1,
  },
  composerTitle: { textAlign: 'center', marginBottom: theme.spacing.sm },
  composerInput: {
    minHeight: 120,
    marginBottom: theme.spacing.md,
  },
  composerActions: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
})
