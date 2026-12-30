import type { RefObject } from 'react'
import type { TextInput } from '../components/ui/Text'
import type { ClubListItem, ClubPollKind, ClubPollOption, ClubPostWithFeed, ClubWithDetails, EventWithDetails, LocationValue, MajorCity, Profile } from './index'

/** The owner's edit form on a club page (#305). */
export type ClubForm = {
  name: string
  description: string
  majorCity: MajorCity | null
  location: LocationValue | null
}

/** Errors shown under the club edit form's fields. */
export type ClubFormErrors = { name?: string; metro?: string }

export type ClubMediaKind = 'avatar' | 'cover'

export type ClubMembershipAction = 'join' | 'leave'

/** The viewer's own profile bits shown in a club's member list after joining. */
export type ClubMemberProfile = ClubWithDetails['club_members'][number]['profiles']

export type ClubMembershipOptions = {
  /** The Clubs list this club is shown in, to update its row at once (the club page has none). */
  listKey?: string
  listClub?: ClubListItem
}

/** One Clubs tab row's Join (`hooks/club/useClubRow`). */
export type ClubRowModel = {
  /** Join waits for a connection. */
  offline: boolean
  /** This row's join is saving. */
  joining: boolean
  /** A guest is asked to sign in; anyone else joins. */
  onJoin: () => void
}

/** `useClubRow`, handed to the row by the screen so the row imports no data hook. */
export type ClubRowHook = (club: ClubListItem, userId: string | null, listKey: string) => ClubRowModel

/** One club post's like, comment and poll actions (`hooks/club/useClubPostCard`). */
export type ClubPostCardModel = {
  /** Writes wait for a connection. */
  offline: boolean
  likeBusy: boolean
  /** Likes or unlikes (members only), then refetches; a failure toasts. */
  toggleLike: () => Promise<void>
  commentDraft: string
  setCommentDraft: (text: string) => void
  commentBusy: boolean
  /** Sends the trimmed draft (members only), clears it and refetches; a failure toasts and keeps it. */
  submitComment: () => Promise<void>
  /** A poll vote, through the club's poll actions. */
  vote: (picks: string[]) => void
  openProfile: (userId: string) => void
  openGame: (eventId: string) => void
  /** An owner's "Create game for <time>": New game for that option, titled after the club. */
  createGame: (option: ClubPollOption) => void
}

export type ClubPostCardInput = {
  likedByMe: boolean
  currentUserId: string | null
  isClubMember: boolean
  onDataChanged: () => void
  clubName: string | null
}

/** `useClubPostCard`, handed to each card by the club screen so the card imports no data hook. */
export type ClubPostCardHook = (post: ClubPostWithFeed, input: ClubPostCardInput) => ClubPostCardModel

/** The New club post composer's text, save and error (`hooks/club/useClubPostComposer`). */
export type ClubPostComposerModel = {
  offline: boolean
  body: string
  setBody: (text: string) => void
  busy: boolean
  /** Shown under the box: the composer is a Modal, which on native sits above any toast (#228). */
  error: string | null
  submit: () => Promise<void>
  /** Clears and closes, unless a post is saving. */
  handleClose: () => void
}

/** `useClubPostComposer`, handed to the composer by the club screen. */
export type ClubPostComposerHook = (clubId: string, onClose: () => void, onCreated: () => void) => ClubPostComposerModel

export type ClubHeroProps = {
  club: ClubWithDetails
  coverUri: string | null
  avatarUri: string | null
  topInset: number
  owner: boolean
  editing: boolean
  uploading: { avatar: boolean; cover: boolean }
  onBack: () => void
  onEdit: () => void
  onCancelEdit: () => void
  onDelete: () => void
  onPickImage: (kind: ClubMediaKind) => void
}

export type ClubSummaryProps = {
  club: ClubWithDetails
  upcomingCount: number
  pastCount: number
}

export type ClubMembershipBarProps = {
  club: ClubWithDetails
  owner: boolean
  member: boolean
  alertsOn: boolean
  membershipBusy: boolean
  alertsBusy: boolean
  onJoin: () => void
  onLeave: () => void
  onToggleAlerts: () => void
}

export type ClubEditFormProps = {
  form: ClubForm
  errors: ClubFormErrors
  saving: boolean
  userId: string | null
  nameRef: RefObject<TextInput | null>
  onChange: (patch: Partial<ClubForm>) => void
  onSave: () => void
}

export type ClubUpdatesProps = {
  clubId: string
  posts: ClubPostWithFeed[]
  likedPostIds: Set<string>
  loading: boolean
  userId: string | null
  member: boolean
  owner: boolean
  memberName: (userId: string) => string
  onChanged: () => void
  /** The club's name: a game made from a poll is titled after it (#673). */
  clubName?: string | null
  /** New poll's actions, from the screen (`useClubPollActions`). */
  createPoll: (input: CreatePollInput) => Promise<string | undefined>
  creatingPoll: boolean
  /** Each post's like, comment and poll actions, from the screen (`useClubPostCard`). */
  useClubPostCard: ClubPostCardHook
  /** New post's text and save, from the screen (`useClubPostComposer`). */
  useClubPostComposer: ClubPostComposerHook
}

export type ClubEventsProps = { events: EventWithDetails[] }

export type ClubMembersListProps = { members: ClubWithDetails['club_members'] }

/** A member who picked a poll option, with what an avatar needs (#673). */
export type PollVoter = {
  user_id: string
  profiles: Pick<Profile, 'id' | 'username' | 'first_name' | 'last_name' | 'avatar_url'> | null
}

/** A poll option with who picked it (#673). */
export type PollOptionWithVoters = { id: string; label: string; starts_at: string | null; voters: PollVoter[] }

/** What a club owner sends to post a poll (#175; `create_club_poll`). */
export type CreatePollInput = {
  clubId: string
  question: string
  kind: ClubPollKind
  options: { label: string; starts_at?: string }[]
  multi: boolean
  closesAt: Date | null
  notify: boolean
}
