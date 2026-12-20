import { memo } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Text, useWrappingRow } from './ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { shared, theme, SURFACE_ACCENTS, SURFACE_LABELS, TIGHT_TEXT_SCALE, TITLE_TEXT_SCALE } from '../constants'
import { TimePill } from './ui'
import type { ExternalSession, SessionLinkDecision, SessionLinkNotice } from '../types'
import { formatSessionTimeRange, signupHost } from '../utils/feedItems'
import { describeNewTime } from '../lib/schelagg'
import { useOutsideSessionLink } from '../hooks/useOutsideSessionLink'
import { useToday } from '../hooks/useToday'
import { sessionConfirmation } from '../utils/externalFreshness'
import { ConfirmDialog } from './ui'
import { Spinner } from './ui/Spinner'
import { OUTSIDE_SESSION_COPY } from '../constants/copy'
import { OutsideShareButton } from './OutsideShareButton'
import { routes } from '../utils/routes'
import { sessionShareText } from '../utils/outsideShare'
import { cardStartTime, signupButtonLabel } from '../utils/outsideSession'
import { venueColor } from '../utils/venueColor'

type Props = {
  session: ExternalSession
  /** "6.8 mi" from the viewer (#709), after the venue; absent when unknown. */
  distance?: string
  /** Leave out the date block: the desktop feed's day header already says the day. */
  hideDate?: boolean
  /** Leave the venue out: a place's own page (#724) is already its name. */
  hideVenue?: boolean
  /**
   * Open the session's sheet (#348) instead of the venue's page. The feed and search pass it;
   * without it a tap still goes straight to the sign-up link (with the venue check).
   */
  onOpen?: (session: ExternalSession) => void
}

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']



/** Dialog copy for a check result (or a blocked tab). `host` is the sign-up site, e.g. "reclub.co". */
function noticeCopy(notice: SessionLinkNotice, host: string) {
  switch (notice.kind) {
    case 'canceled':
      return {
        title: 'Cancelled at the venue',
        body: `${host} shows this session as cancelled. Check their page before you go.`,
        confirm: 'Open venue page anyway',
        cancel: 'Close',
      }
    case 'gone':
      return {
        title: 'No longer listed at the venue',
        body: `${host} doesn't list this session any more. It may have been cancelled or moved.`,
        confirm: 'Open venue page anyway',
        cancel: 'Close',
      }
    case 'changed': {
      const when = describeNewTime(notice.startsAt, notice.endsAt)
      const details = notice.changes.length ? ` Changed: ${notice.changes.join(', ')}.` : ''
      return {
        title: when ? 'The time changed' : 'Details changed at the venue',
        body: `${when ? `Now ${when}.` : 'The venue updated this session.'}${details}`,
        confirm: `Continue to ${host}`,
        cancel: 'Not now',
      }
    }
    case 'blocked':
      return {
        title: `Open ${host}?`,
        body: 'Your browser blocked the new tab.',
        confirm: 'Open',
        cancel: 'Cancel',
      }
  }
}

/** One line on the card once a check found something. */
function findingLabel(finding: Exclude<SessionLinkDecision, { action: 'open' }>): string {
  if (finding.kind !== 'changed') return finding.kind === 'canceled' ? 'Cancelled at the venue' : 'No longer listed at the venue'
  const when = describeNewTime(finding.startsAt, finding.endsAt)
  return when ? `New time: ${when}` : 'Details changed at the venue'
}

/**
 * A session another Austin venue or group runs (synced by Schelagg). Not a
 * vteam event: nobody RSVPs here. With `onOpen` (the feed, search) the card
 * shows the venue's note and opens the session sheet (#348), whose button
 * leaves for the sign-up page; without it the whole card links out. Its time
 * tile takes the venue's colour (`venueColor`). Before opening,
 * useOutsideSessionLink asks Schelagg whether the venue still lists it
 * (≤1.5s), and asks first if it was cancelled, moved or dropped.
 */

function ExternalSessionCardInner({ session, distance, hideVenue = false, onOpen }: Props) {
  const surface = session.surface ? { label: SURFACE_LABELS[session.surface], color: SURFACE_ACCENTS[session.surface] } : null
  const timeRange = formatSessionTimeRange(session.starts_at, session.ends_at)
  // Cards show when it starts; the end is in the session sheet (Nov 30 2026).
  const startLabel = cardStartTime(session.starts_at)
  const kind = [surface?.label, session.session_type].filter(Boolean).join(' ').toLowerCase()
  const kindLabel = kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : null
  // Where and what on one line; how far and how much as chips, so they can be compared at a glance (Dec 20 2026).
  const metaLine = [hideVenue ? null : session.venue, kindLabel].filter(Boolean).join(' · ')
  const directLabel = signupButtonLabel(session)
  const signupLabel = onOpen ? null : directLabel

  // With big text the words go under the time tile instead of squeezing beside it (#605).
  const wraps = useWrappingRow(110, 36)
  const host = session.signup_url ? signupHost(session.signup_url) : 'the venue'
  const link = useOutsideSessionLink(session)
  const copy = link.notice ? noticeCopy(link.notice, host) : null
  const finding = link.finding ? findingLabel(link.finding) : null
  // Not confirmed at the source lately (Schelagg kept its last good copy): say so before anyone drives out.
  const confirmation = sessionConfirmation(session, useToday())

  return (
    <View style={shared.externalCardWrap}>
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => (onOpen ? onOpen(session) : void link.open())}
      disabled={onOpen ? false : !session.signup_url || link.checking}
      style={[shared.externalCard, shared.externalCardInWrap, wraps.row]}
      accessibilityRole={onOpen ? 'button' : 'link'}
      accessibilityState={{ busy: link.checking }}
      accessibilityLabel={`${session.title} at ${session.venue}, ${timeRange}. ${finding ? `${finding}. ` : confirmation.note ? `${confirmation.note}. ` : ''}${signupLabel ?? ''}`}
      testID="external-session-card"
    >
      <View style={[shared.externalDateBlock, { width: 'auto', minWidth: 64, paddingHorizontal: 6, backgroundColor: venueColor(session.venue) }]} testID="external-session-time">
        <Text style={[shared.externalDate, { fontSize: theme.font.size.md, lineHeight: 20, color: theme.colors.onPrimary }]} maxFontSizeMultiplier={TIGHT_TEXT_SCALE}>{startLabel}</Text>
      </View>

      {/* 36 pt on the right for the ⋯ above and the share button below. */}
      <View style={[shared.externalBody, { paddingRight: 36 }, wraps.words]}>
        <Text style={shared.externalTitle} maxFontSizeMultiplier={TITLE_TEXT_SCALE}>{session.title}</Text>
        {metaLine ? <Text style={shared.externalPlace}>{metaLine}</Text> : null}
        {distance || session.price ? (
          <View style={shared.externalFacts}>
            {distance ? (
              <View style={shared.externalFactChip} testID="external-session-distance">
                <Ionicons name="location-outline" size={12} color={theme.colors.text} />
                <Text style={shared.externalFactText} maxFontSizeMultiplier={TIGHT_TEXT_SCALE}>{distance}</Text>
              </View>
            ) : null}
            {session.price ? (
              <View style={[shared.externalFactChip, shared.externalPriceChip]} testID="external-session-price">
                <Ionicons name="cash-outline" size={12} color={theme.colors.success} />
                <Text style={[shared.externalFactText, shared.externalPriceText]} maxFontSizeMultiplier={TIGHT_TEXT_SCALE}>{session.price}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {!finding && confirmation.note ? (
          <Text style={shared.externalFinding} numberOfLines={1} testID="external-session-unconfirmed">{confirmation.note}</Text>
        ) : null}
        {finding ? (
          <Text
            style={[shared.externalFinding, link.finding?.kind !== 'changed' && shared.externalFindingCanceled]}
            numberOfLines={1}
            testID="external-session-finding"
          >
            {finding}
          </Text>
        ) : null}
        {signupLabel && (
          <View style={shared.externalSignup}>
            <Text style={shared.externalSignupLabel}>{link.checking ? 'Checking with the venue…' : signupLabel}</Text>
            {link.checking
              ? <Spinner size="small" color={theme.colors.text} testID="external-session-checking" />
              : <Ionicons name="open-outline" size={13} color={theme.colors.text} />}
          </View>
        )}
      </View>
    </TouchableOpacity>
    {/* Share without opening it first (#395): a sibling of the card's button, over its corner. */}
    <OutsideShareButton
      path={routes.events({ session: session.id })}
      title={`${session.title} at ${session.venue}`}
      text={sessionShareText(session)}
      screen="outside_session_card"
      testID="external-session-share"
    />
    {copy ? (
      <ConfirmDialog
        visible
        title={copy.title}
        body={copy.body}
        confirmLabel={copy.confirm}
        cancelLabel={copy.cancel}
        onConfirm={link.openAnyway}
        onCancel={link.dismiss}
      />
    ) : null}
    </View>
  )
}

export const ExternalSessionCard = memo(ExternalSessionCardInner)
