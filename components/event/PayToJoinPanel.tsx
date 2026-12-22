import React, { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, TextInput, useWrappingRow } from '../ui/Text'
import { Spinner } from '../ui'
import { Button } from '../Button'
import { theme } from '../../constants'
import { PAY_COPY, REFUND_COPY, TEAM_COPY } from '../../constants/payCopy'
import { canJoinWithCredit } from '../../utils/payRefund'
import { creditExpiresSoon } from '../../utils/creditExpiry'
import { cityDate } from '../../utils/cityTime'
import { copyText } from '../../lib/clipboard'
import { toast } from '../../lib/toast'
import { hitV, TAP_MIN } from '../../utils/hitArea'
import { useCountdown } from '../../hooks/event/useCountdown'

/** The Copy pill's drawn height; its touchable reaches 44 pt around it (hitV). */
const COPY_HEIGHT = 32
import { formatCountdown, isEmailLike } from '../../utils/payToJoin'
import { formatCents } from '../../utils/price'
import type { PayToJoinApi } from '../../types'

type Props = { pay: PayToJoinApi; isAttending: boolean }

/**
 * Pay to join with Squarespace (#448): what the player sees for a game linked to a product.
 * Before joining, the price and the 10-minute hold in one line; while held, the countdown, the
 * email to pay with (Copy), and the pay button (it checks by itself on the way back); then Paid, or that the spot went.
 * Used in the Join sheet and on the Details tab.
 */
export function PayToJoinPanel({ pay, isAttending }: Props) {
  const { link, state } = pay
  if (!link) return null
  const price = formatCents(pay.priceCents ?? link.price_cents)

  if (state === 'paid') {
    return (
      <View testID="pay-paid" style={[styles.status, { backgroundColor: theme.colors.toastSuccessBg }]}>
        <Ionicons name="checkmark-circle" size={22} color={theme.colors.text} />
        <Text style={styles.statusText}>{pay.isTeam ? TEAM_COPY.paid(price) : PAY_COPY.paid(price)}</Text>
      </View>
    )
  }

  if (state === 'none' || (state === 'released' && !isAttending)) {
    return (
      <View style={{ gap: theme.spacing.xs }}>
        {state === 'released' && (
          <View testID="pay-released" style={[styles.status, { backgroundColor: theme.colors.toastErrorBg }]}>
            <Ionicons name="time-outline" size={20} color={theme.colors.text} />
            <Text style={styles.statusText}>{PAY_COPY.released}</Text>
          </View>
        )}
        {canJoinWithCredit(pay.creditSpots) ? (
          <View testID="pay-credit-note" style={[styles.status, { backgroundColor: theme.colors.toastSuccessBg }]}>
            <Ionicons name="ticket-outline" size={20} color={theme.colors.text} />
            <Text style={styles.statusText}>{REFUND_COPY.creditHere(pay.creditSpots ?? 1)}{creditExpiryNote(pay.creditSoonest)}</Text>
          </View>
        ) : (
          <Text testID="pay-price-note" style={styles.note}>{PAY_COPY.before(price)}</Text>
        )}
        {pay.teamPass && (
          <Text testID="pay-team-note" style={styles.note}>{`${TEAM_COPY.team}: ${formatCents(pay.teamPass.price_cents)} for ${pay.teamPass.spots} spots.`}</Text>
        )}
      </View>
    )
  }

  if (pay.phase === 'pending') return <PendingPanel pay={pay} price={price} />
  return <HeldPanel pay={pay} price={price} />
}

/**
 * Back from the checkout (Dec 3 2026): "Payment pending" until the order shows up. The app keeps
 * checking by itself (on the way back, every 15 s, and the server every minute), so there is no
 * countdown and no button to check. Pay is only a quiet link for someone who backed out.
 */
function PendingPanel({ pay, price }: { pay: PayToJoinApi; price: string }) {
  return (
    <View testID="pay-pending" style={{ gap: theme.spacing.sm }}>
      <View style={[styles.status, { backgroundColor: theme.colors.toastInfoBg }]}>
        <Spinner label={PAY_COPY.pending} />
        <Text style={styles.statusText}>{PAY_COPY.pending}</Text>
      </View>
      <Text style={styles.note}>{PAY_COPY.pendingNote}</Text>
      <AltEmail pay={pay} />
      <Pressable testID="pay-open-checkout-again" onPress={() => { void pay.pay() }} accessibilityRole="button" style={styles.altLink}>
        <Text style={styles.link}>{PAY_COPY.payAgain(price)}</Text>
      </Pressable>
    </View>
  )
}

/** "Used a different email on Squarespace?" and its field. */
function AltEmail({ pay }: { pay: PayToJoinApi }) {
  const [altOpen, setAltOpen] = useState(false)
  const [alt, setAlt] = useState('')
  const [altError, setAltError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const saveAlt = async () => {
    if (!isEmailLike(alt)) { setAltError(PAY_COPY.altInvalid); return }
    setSaving(true)
    const ok = await pay.setAltEmail(alt)
    setSaving(false)
    if (ok) { setAltOpen(false); toast.show({ variant: 'info', message: PAY_COPY.altSaved }) }
  }
  if (!altOpen) {
    return (
      <Pressable testID="pay-alt-open" onPress={() => setAltOpen(true)} accessibilityRole="button" style={styles.altLink}>
        <Text style={styles.link}>{PAY_COPY.altOpen}</Text>
      </Pressable>
    )
  }
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{PAY_COPY.altLabel}</Text>
      <TextInput
        testID="pay-alt-email"
        value={alt}
        onChangeText={v => { setAlt(v); setAltError(null) }}
        placeholder="name@example.com"
        placeholderTextColor={theme.colors.subtext}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        style={styles.input}
        onSubmitEditing={() => { void saveAlt() }}
      />
      {altError && <Text style={[styles.note, { color: theme.colors.error }]}>{altError}</Text>}
      <Button testID="pay-alt-save" needsConnection="dim" label={PAY_COPY.altSave} variant="secondary" loading={saving} onPress={() => { void saveAlt() }} />
    </View>
  )
}

/** The held spot's time left; only this text redraws each second. */
function Countdown({ msLeft }: Pick<PayToJoinApi, 'msLeft'>) {
  const left = formatCountdown(useCountdown(msLeft))
  return <Text testID="pay-countdown" style={styles.countdown} accessibilityLabel={`${left} left`}>{left}</Text>
}

function HeldPanel({ pay, price }: { pay: PayToJoinApi; price: string }) {
  const checkingNow = pay.checking
  // Copy drops under the email when big text leaves no room beside it (#605).
  const wraps = useWrappingRow(150)

  const copy = async () => {
    if (!pay.email) return
    const ok = await copyText(pay.email)
    toast.show({ variant: ok ? 'success' : 'warning', message: ok ? PAY_COPY.copied : PAY_COPY.copyFailed })
  }
  return (
    <View testID="pay-held" style={{ gap: theme.spacing.sm }}>
      <View style={[styles.status, { backgroundColor: theme.colors.toastWarningBg }]}>
        <Ionicons name="time-outline" size={20} color={theme.colors.text} />
        <Text style={styles.statusText}>
          {checkingNow ? PAY_COPY.checking : pay.isTeam ? TEAM_COPY.held(pay.teamSpots.length + 1) : PAY_COPY.held}
        </Text>
        {checkingNow && <Spinner label={PAY_COPY.checking} />}
        {!checkingNow && <Countdown msLeft={pay.msLeft} />}
      </View>

      {pay.email && (
        <View style={{ gap: 6 }}>
          <Text style={styles.label}>{PAY_COPY.emailLabel}</Text>
          <View style={[styles.emailRow, wraps.row]}>
            <Text testID="pay-email" style={[styles.email, wraps.words]} selectable>{pay.email}</Text>
            <Pressable
              testID="pay-copy-email"
              onPress={() => { void copy() }}
              accessibilityRole="button"
              accessibilityLabel={PAY_COPY.copyLabel}
              style={[hitV(COPY_HEIGHT), { marginLeft: 'auto' }]}
            >
              <View style={styles.copy}>
                <Ionicons name="copy-outline" size={16} color={theme.colors.primaryText} />
                <Text style={styles.copyText}>Copy</Text>
              </View>
            </Pressable>
          </View>
          <Text style={styles.note}>{PAY_COPY.emailMustMatch}</Text>
        </View>
      )}

      {canJoinWithCredit(pay.creditSpots) ? (
        // Moved up from the waitlist (or joined) with a credit here: spend it, nothing to pay (#454).
        <>
          <Button testID="pay-use-credit" needsConnection="dim" label={REFUND_COPY.useCredit} icon="ticket-outline" onPress={() => { void pay.joinWithCredit() }} />
          <Button testID="pay-open-checkout" needsConnection="dim" label={PAY_COPY.payButton(price)} variant="secondary" icon="open-outline" onPress={() => { void pay.pay() }} />
        </>
      ) : (
        <Button testID="pay-open-checkout" needsConnection="dim" label={PAY_COPY.payButton(price)} icon="open-outline" onPress={() => { void pay.pay() }} />
      )}

      <AltEmail pay={pay} />
    </View>
  )
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, borderRadius: theme.radius.md, paddingVertical: 10, paddingHorizontal: 12 },
  statusText: { flex: 1, fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text },
  countdown: { fontFamily: theme.fonts.display, fontSize: theme.font.size.lg, fontWeight: theme.font.weight.bold, color: theme.colors.text, fontVariant: ['tabular-nums'] },
  label: { fontSize: theme.font.size.sm, color: theme.colors.subtext },
  emailRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, borderRadius: theme.radius.md, backgroundColor: theme.colors.background, paddingLeft: 12, paddingRight: 4, minHeight: 44 },
  email: { minWidth: 0, fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: COPY_HEIGHT, paddingHorizontal: 10, borderRadius: theme.radius.full, backgroundColor: theme.colors.primarySoft },
  altLink: { alignSelf: 'center', minHeight: TAP_MIN, justifyContent: 'center', paddingHorizontal: theme.spacing.sm },
  copyText: { fontSize: theme.font.size.smd, fontWeight: theme.font.weight.semibold, color: theme.colors.primaryText },
  note: { fontSize: theme.font.size.smd, color: theme.colors.subtext },
  link: { fontSize: theme.font.size.smd, color: theme.colors.primaryText, fontWeight: theme.font.weight.semibold },
  input: { minHeight: 44, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, fontSize: theme.font.size.base, color: theme.colors.text, backgroundColor: theme.colors.background },
})

/** " 2 expire Sat, Jan 2." when the soonest credits here run out within 30 days. */
function creditExpiryNote(soonest: { expires_at: string; credits: number } | null): string {
  if (!soonest || !creditExpiresSoon(soonest.expires_at, Date.now())) return ''
  return ` ${REFUND_COPY.creditExpiresSoon(soonest.credits, cityDate(new Date(soonest.expires_at)))}`
}
