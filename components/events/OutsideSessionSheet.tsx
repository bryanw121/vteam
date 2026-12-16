import { View, TouchableOpacity } from 'react-native'
import { Text } from '../ui/Text'
import { BottomSheet, Chip, ConfirmDialog, FactRow, TimePill } from '../ui'
import { Button } from '../Button'
import { ShareLinkButton } from '../ShareLinkButton'
import { shared, theme, SURFACE_LABELS } from '../../constants'
import { EXTERNAL_ARROW, OUTSIDE_SESSION_COPY } from '../../constants/copy'
import { routes } from '../../utils/routes'
import { formatSessionTimeRange, signupHost } from '../../utils/feedItems'
import { sessionShareText } from '../../utils/outsideShare'
import { TAP_MIN } from '../../utils/hitArea'
import { directionsQuery, listedLine, signupButtonLabel } from '../../utils/outsideSession'
import { sessionConfirmation } from '../../utils/externalFreshness'
import { describeNewTime } from '../../lib/schelagg'
import { openInMaps } from '../../lib/openInMaps'
import { useOutsideSessionLink } from '../../hooks/useOutsideSessionLink'
import { useToday } from '../../hooks/useToday'
import type { ExternalSession, OutsideSessionSheetProps, SessionLinkNotice } from '../../types'
import { cityDate, cityDateKey } from '../../utils/cityTime'
import { programRelative } from '../../utils/externalPrograms'

/** Directions takes 32 pt of the row; its touchable reaches 44 without moving anything (#670). */
const DIRECTIONS_HIT = { alignSelf: 'flex-start', justifyContent: 'center', minHeight: TAP_MIN, marginVertical: -(TAP_MIN - 32) / 2 } as const

/** The venue-check dialog's copy, as on the card (the sheet's button runs the same check). */
function noticeCopy(notice: SessionLinkNotice, host: string) {
  switch (notice.kind) {
    case 'canceled':
      return { title: 'Cancelled at the venue', body: `${host} shows this session as cancelled. Check their page before you go.`, confirm: 'Open venue page anyway', cancel: 'Close' }
    case 'gone':
      return { title: 'No longer listed at the venue', body: `${host} doesn't list this session any more. It may have been cancelled or moved.`, confirm: 'Open venue page anyway', cancel: 'Close' }
    case 'changed': {
      const when = describeNewTime(notice.startsAt, notice.endsAt)
      const details = notice.changes.length ? ` Changed: ${notice.changes.join(', ')}.` : ''
      return { title: when ? 'The time changed' : 'Details changed at the venue', body: `${when ? `Now ${when}.` : 'The venue updated this session.'}${details}`, confirm: `Continue to ${host}`, cancel: 'Not now' }
    }
    case 'blocked':
      return { title: `Open ${host}?`, body: 'Your browser blocked the new tab.', confirm: 'Open', cancel: 'Cancel' }
  }
}

const dateLabel = (iso: string) => cityDate(new Date(iso))

/** The sheet's body for one session; keyed by id, so the venue check starts fresh per session. */
function SessionDetails({ session, alsoOn, moreHere = 0, onPickOther, onHide, onOpenPlace }: {
  session: ExternalSession
  alsoOn: ExternalSession[]
  onPickOther: (s: ExternalSession) => void
  onHide?: () => void
} & Pick<OutsideSessionSheetProps, 'moreHere' | 'onOpenPlace'>) {
  const today = useToday()
  const link = useOutsideSessionLink(session, 'sheet')
  const host = session.signup_url ? signupHost(session.signup_url) : 'the venue'
  const copy = link.notice ? noticeCopy(link.notice, host) : null
  const finding = link.finding
    ? link.finding.kind === 'changed'
      ? (describeNewTime(link.finding.startsAt, link.finding.endsAt) ? `New time: ${describeNewTime(link.finding.startsAt, link.finding.endsAt)}` : 'Details changed at the venue')
      : link.finding.kind === 'canceled' ? 'Cancelled at the venue' : 'No longer listed at the venue'
    : null
  const confirmation = sessionConfirmation(session, today)
  const kicker = [session.surface ? SURFACE_LABELS[session.surface] : null, session.session_type, OUTSIDE_SESSION_COPY.notOnVteam].filter(Boolean).join(' · ')
  const time = formatSessionTimeRange(session.starts_at, session.ends_at)
  const relative = programRelative({ starts_on: cityDateKey(new Date(session.starts_at)), ends_on: null }, today)
  const place = directionsQuery(session)
  const signup = signupButtonLabel(session)
  const note = session.note?.trim() || null

  return (
    <View testID="outside-session-sheet">
      <Text style={shared.sessionSheetKicker}>{kicker}</Text>
      <Text style={shared.sessionSheetTitle} accessibilityRole="header">{session.title}</Text>
      <FactRow icon="calendar" main={dateLabel(session.starts_at)} sub={relative} testID="outside-session-when">
        <View style={{ alignSelf: 'flex-start', marginTop: theme.spacing.xs }}>
          <TimePill label={time} accessibilityLabel={time} />
        </View>
      </FactRow>
      {finding ? (
        <Text
          style={[shared.externalFinding, link.finding?.kind !== 'changed' && shared.externalFindingCanceled]}
          testID="external-session-finding"
        >
          {finding}
        </Text>
      ) : null}
      {place ? (
        <FactRow icon="location" color={theme.colors.cool} main={session.venue} sub={session.city}>
          <View style={shared.sessionSheetLinks}>
            <TouchableOpacity
              onPress={() => openInMaps(place)}
              accessibilityRole="link"
              accessibilityLabel={`${OUTSIDE_SESSION_COPY.directions} to ${place}`}
              style={DIRECTIONS_HIT}
              testID="outside-session-directions"
            >
              <Text style={shared.sessionSheetLink}>{OUTSIDE_SESSION_COPY.directions} {EXTERNAL_ARROW}</Text>
            </TouchableOpacity>
            {moreHere > 0 && onOpenPlace ? (
              <TouchableOpacity
                onPress={onOpenPlace}
                accessibilityRole="link"
                accessibilityLabel={`${OUTSIDE_SESSION_COPY.moreHere(moreHere)}, ${session.venue}`}
                style={DIRECTIONS_HIT}
                testID="outside-session-place"
              >
                <Text style={shared.sessionSheetLink}>{OUTSIDE_SESSION_COPY.moreHere(moreHere)} ›</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </FactRow>
      ) : null}
      {session.price || session.level ? (
        <FactRow icon="pricetag" color={theme.colors.success} main={session.price ?? session.level ?? ''} sub={session.price ? session.level : null} />
      ) : null}
      {note ? (
        <FactRow icon="information-circle" main={note} testID="outside-session-note" />
      ) : null}
      {confirmation.note ? (
        <FactRow icon="alert-circle" color={theme.colors.warning} main={confirmation.note} mainColor={theme.colors.warning} />
      ) : null}
      {alsoOn.length ? (
        <FactRow icon="repeat" main={OUTSIDE_SESSION_COPY.alsoOn}>
          <View style={shared.sessionSheetDates}>
            {alsoOn.map(s => (
              <Chip key={s.id} label={dateLabel(s.starts_at)} onPress={() => onPickOther(s)} variant="tint" testID="outside-session-also-on" />
            ))}
          </View>
        </FactRow>
      ) : null}
      {signup ? (
        <Button
          label={link.checking ? 'Checking with the venue…' : `${signup} ${EXTERNAL_ARROW}`}
          onPress={() => void link.open()}
          loading={link.checking}
          style={{ marginTop: theme.spacing.md }}
          accessibilityLabel={`${signup}, opens ${host}`}
          testID="outside-session-signup"
        />
      ) : null}
      {/* Order on every outside sheet (#624): sign-up above, then Hide, then Share last. */}
      <View style={shared.sessionSheetActions} testID="outside-sheet-actions">
        {onHide ? (
          <Button label={OUTSIDE_SESSION_COPY.hide} variant="secondary" icon="eye-off-outline" onPress={onHide} fullWidth={false} size="touch" testID="outside-session-hide" />
        ) : null}
        <ShareLinkButton
          path={routes.events({ session: session.id })}
          title={`${session.title} at ${session.venue}`}
          text={sessionShareText(session)}
          screen="outside_session"
          testID="outside-session-share"
        />
      </View>
      <Text style={shared.sessionSheetFooter}>{listedLine(session, today)}</Text>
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

/**
 * An outside session's details (#348): when and where (with directions), price and level, the
 * venue's note, the other dates it runs, the sign-up button (which runs the venue check), Share
 * and Hide. Opened from its card in the feed or search, or from a `/?session=<id>` link.
 */
export function OutsideSessionSheet({ session, alsoOn, moreHere, onPickOther, onDismiss, onHide, onClosed, onOpenPlace }: OutsideSessionSheetProps) {
  return (
    <BottomSheet visible={!!session} onDismiss={onDismiss} onClosed={onClosed} accessibilityLabel={session?.title} maxWidth={560}>
      {session ? (
        <SessionDetails key={session.id} session={session} alsoOn={alsoOn} onPickOther={onPickOther} onHide={onHide} moreHere={moreHere} onOpenPlace={onOpenPlace} />
      ) : null}
    </BottomSheet>
  )
}

export default OutsideSessionSheet
