import { useState } from 'react'
import { useRouter } from 'expo-router'
import { toast } from '../../lib/toast'
import { openPage } from '../../lib/openPage'
import { routes } from '../../utils/routes'
import { CLUB_POST_COMMENT_MAX } from '../../constants/clubFeed'
import { useNeedsConnection } from '../useNeedsConnection'
import { useClubPollActions } from '../useClubPollActions'
import { addClubPostComment, setClubPostLike } from './api'
import { pollGameTitle } from './rules'
import type { ClubPollOption, ClubPostCardInput, ClubPostCardModel, ClubPostWithFeed } from '../../types'

/**
 * One club post's like, comment and poll actions (refactor 11/12 part 3h): what `ClubPostCard`
 * used to read and do itself. The club screen hands it in and each card calls it once, so every
 * card keeps its own pending like and comment draft.
 */
export function useClubPostCard(
  post: ClubPostWithFeed,
  { likedByMe, currentUserId, isClubMember, onDataChanged, clubName }: ClubPostCardInput,
): ClubPostCardModel {
  const offline = useNeedsConnection()
  const router = useRouter()
  const { vote } = useClubPollActions(post.club_id)
  const [likeBusy, setLikeBusy] = useState(false)
  const [commentDraft, setCommentDraft] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)

  async function toggleLike() {
    if (!currentUserId || !isClubMember || likeBusy) return
    setLikeBusy(true)
    try {
      await setClubPostLike(post.id, currentUserId, !likedByMe)
      onDataChanged()
    } catch (e: unknown) {
      toast.error("Couldn't update your like", e)
    } finally {
      setLikeBusy(false)
    }
  }

  async function submitComment() {
    const body = commentDraft.trim()
    if (!body || !currentUserId || !isClubMember || commentBusy) return
    if (body.length > CLUB_POST_COMMENT_MAX) {
      toast.show({ title: 'Too long', message: `Comments can be at most ${CLUB_POST_COMMENT_MAX} characters.`, variant: 'warning' })
      return
    }
    setCommentBusy(true)
    try {
      await addClubPostComment(post.id, currentUserId, body)
      setCommentDraft('')
      onDataChanged()
    } catch (e: unknown) {
      toast.error("Couldn't post your comment", e)
    } finally {
      setCommentBusy(false)
    }
  }

  return {
    offline,
    likeBusy,
    toggleLike,
    commentDraft,
    setCommentDraft,
    commentBusy,
    submitComment,
    vote: picks => vote(post.id, picks),
    openProfile: userId => openPage(router, routes.profileOf(userId)),
    openGame: eventId => openPage(router, routes.event(eventId)),
    createGame: (o: ClubPollOption) => router.push(routes.host({
      clubId: post.club_id, date: o.starts_at ?? undefined, title: pollGameTitle(clubName, o.starts_at) ?? post.body, pollId: post.id, pollOptionId: o.id,
    })),
  }
}
