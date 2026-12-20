import { memo } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Text } from './ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { shared, theme, COMPACT_TEXT_SCALE, TIGHT_TEXT_SCALE, TITLE_TEXT_SCALE } from '../constants'
import { venueColor } from '../utils/venueColor'
import { TimePill } from './ui'
import { openExternalUrl } from '../lib/openExternalUrl'
import { track } from '../lib/analytics'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import { useToday } from '../hooks/useToday'
import { LiveScoresLink } from './programs/LiveScoresLink'
import { FreeAgentStrip } from './programs/FreeAgentStrip'
import { takesFreeAgents } from '../utils/freeAgents'
import { sheetScoresUrl } from '../utils/sheetScores'
import { programDateBadge, programDeadline, programKicker, programPrice, programRelative, programUrgency, programWhen } from '../utils/externalPrograms'
import { OutsideShareButton } from './OutsideShareButton'
import { programPath, programShareText } from '../utils/outsideShare'
import { PROGRAM_SHEET_COPY } from '../constants/copy'
import type { ExternalProgramCardProps } from '../types'

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

/**
 * A league or tournament run outside vteam (Schelagg's programs feed). Not a vteam event: there's
 * no RSVP here, so the whole card links out to the organizer's sign-up page. Its date block takes the venue's colour
 * (`venueColor`), like ExternalSessionCard. Tournaments get a date block spanning every day
 * they're on (Nov · 14–15 · Sat–Sun) and, in lists (`compact`), how soon it is. `compact` leagues
 * have no date block: their list is ordered by sign-up deadline.
 */
function ExternalProgramCardInner({ program: p, compact = false, menuInset = false, freeAgentCount = null, onOpen }: ExternalProgramCardProps) {
  const today = useToday()
  const fill = venueColor(p.venue, p.org)
  const urgency = programUrgency(p, today)
  const price = programPrice(p)
  const deadline = programDeadline(p, today)
  const when = programWhen(p)
  const where = [p.venue, p.city].filter(Boolean).join(' · ')
  const [y, m, d] = (p.starts_on ?? today).split('-').map(Number)
  const start = new Date(y, m - 1, d)
  const badge = p.kind === 'tournament' ? programDateBadge(p) : null
  const relative = compact && p.kind === 'tournament' ? programRelative(p, today) : null
  const hasScores = p.kind === 'tournament' && !!sheetScoresUrl(p.id)
  const hasFinder = takesFreeAgents(p, today)
  const joined = hasScores || hasFinder
  const signup = p.status === 'closed' || p.status === 'full' ? `See it at ${p.org}` : `Sign up with ${p.org}`
  // With a sheet (#395) the card opens it; the sign-up link is the sheet's button.
  const label = onOpen ? PROGRAM_SHEET_COPY.cardAction : signup

  const card = (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => {
        if (onOpen) { onOpen(p); return }
        if (!p.signup_url) return
        track(ANALYTICS_EVENTS.outsideLinkOpened, { kind: p.kind, org: p.org })
        void openExternalUrl(p.signup_url)
      }}
      disabled={!onOpen && !p.signup_url}
      style={joined ? [shared.externalCard, shared.externalCardJoined] : [shared.externalCard, shared.externalCardInWrap]}
      accessibilityRole={onOpen ? 'button' : 'link'}
      accessibilityLabel={[p.title, where, relative, when, price, urgency ?? deadline, label].filter(Boolean).join('. ')}
      testID="external-program-card"
    >
      {badge ? (
        <View style={[shared.programDateBlock, { backgroundColor: fill, borderColor: fill }]} testID="external-program-date">
          <Text style={[shared.programDateMonth, shared.onVenueFill]} maxFontSizeMultiplier={COMPACT_TEXT_SCALE}>{badge.month}</Text>
          <Text style={[shared.programDateDays, shared.onVenueFill]} maxFontSizeMultiplier={COMPACT_TEXT_SCALE}>{badge.days}</Text>
          {badge.weekdays ? <Text style={[shared.programDateWeekdays, shared.onVenueFill]} maxFontSizeMultiplier={COMPACT_TEXT_SCALE}>{badge.weekdays}</Text> : null}
        </View>
      ) : !compact && (
        <View style={[shared.externalDateBlock, { backgroundColor: fill }]}>
          <Text style={[shared.externalDay, shared.onVenueFill]}>{DAYS[start.getDay()]}</Text> // wall clock: built from the program's YYYY-MM-DD
          <Text style={[shared.externalDate, shared.onVenueFill]}>{start.getDate()}</Text>
        </View>
      )}
      <View style={shared.externalBody}>
        <Text maxFontSizeMultiplier={TIGHT_TEXT_SCALE} style={[shared.externalKicker, menuInset && { paddingRight: 36 }]}>{programKicker(p)}</Text>
        {p.kind === 'tournament' && !compact ? (
          <View style={{ marginBottom: 4 }}>
            <TimePill label="All day" accessibilityLabel="All day" />
          </View>
        ) : null}
        <Text style={shared.externalTitle} maxFontSizeMultiplier={TITLE_TEXT_SCALE}>{p.title}</Text>
        {where ? <Text style={shared.externalMeta}>{where}</Text> : null}
        {/* The days it's on, always: a tournament list isn't tied to the selected day. */}
        {when ? (
          <Text style={relative ? shared.programWhen : shared.externalMeta} testID="external-program-when">
            {relative ? `${relative} · ${when}` : when}
          </Text>
        ) : null}
        {price ? <Text style={shared.externalMeta}>{price}</Text> : null}
        {urgency || deadline ? (
          <Text style={urgency ? shared.externalFinding : shared.externalMeta} testID="external-program-deadline">
            {urgency ? `${urgency} · ${deadline}` : deadline}
          </Text>
        ) : null}
        {onOpen || p.signup_url ? (
          <View style={shared.externalSignup}>
            <Text style={shared.externalSignupLabel}>{label}</Text>
            <Ionicons name={onOpen ? 'chevron-forward' : 'open-outline'} size={13} color={theme.colors.text} />
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  )
  // Share without opening it first (#395): a sibling of the card's button, over its corner.
  const shareable = (
    <View style={joined ? null : shared.externalCardWrap}>
      {card}
      <OutsideShareButton path={programPath(p)} title={p.title} text={programShareText(p, today)} screen="outside_program_card" testID="external-program-share" />
    </View>
  )
  if (!joined) return shareable
  // Separate links: the card opens the sheet (or the organizer's site); the strips open scores and
  // Find a team (#304) in vteam.
  return (
    <View>
      {shareable}
      {hasScores && <LiveScoresLink programId={p.id} title={p.title} middle={hasFinder} />}
      {hasFinder && <FreeAgentStrip program={p} count={freeAgentCount} />}
    </View>
  )
}

export const ExternalProgramCard = memo(ExternalProgramCardInner)
