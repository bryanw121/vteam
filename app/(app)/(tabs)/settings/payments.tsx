import React, { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, TextInput, useWrappingRow } from '../../../../components/ui/Text'
import { Chip, KeyboardSpace, ScreenState, useConfirmDialog } from '../../../../components/ui'
import { Button } from '../../../../components/Button'
import { shared, theme } from '../../../../constants'
import { PAY_SETTINGS_COPY } from '../../../../constants/paySettingsCopy'
import { useSession } from '../../../../contexts/session'
import { usePaymentStores, useUnmatchedPayments } from '../../../../hooks/usePaymentStores'
import { useMyCredits, useRefundRequests, useStoreOpenCredits } from '../../../../hooks/useRefunds'
import { creditExpiresSoon } from '../../../../utils/creditExpiry'
import { cityDate } from '../../../../utils/cityTime'
import { creditLabel } from '../../../../utils/creditLabel'
import { fetchOwnedClubs } from '../../../../hooks/club/api'
import { queryKey, useQuery } from '../../../../lib/query'
import { STALE } from '../../../../constants'
import type { OwnedClubOption } from '../../../../types'
import { formatCents } from '../../../../utils/price'

/**
 * Settings → Payments (#448): the host's Squarespace stores (theirs and their clubs'), connecting
 * one with an API key (checked with Squarespace before it's saved; the key is never shown
 * again), removing one, and payments nobody could be matched to.
 */
export default function PaymentsScreen() {
  const { userId } = useSession()
  // Remove drops under the store when big text leaves no room beside it (#605).
  const wraps = useWrappingRow(110)
  const { stores, isLoading, error, connect, remove, refetch } = usePaymentStores()
  // Clubs the host runs (a club can have its own store). Same key as the host form's read.
  const clubs = useQuery<OwnedClubOption[]>(
    userId ? queryKey('clubs', 'owned', userId) : null,
    () => fetchOwnedClubs(userId as string),
    { staleMs: STALE.feed },
  ).data ?? []
  const unmatched = useUnmatchedPayments()
  const credits = useMyCredits()
  const refunds = useRefundRequests(stores.map(s => s.id))
  const confirm = useConfirmDialog()
  const [adding, setAdding] = useState(false)
  const [key, setKey] = useState('')
  const [clubId, setClubId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const submit = async () => {
    if (key.trim().length < 20) { setProblem(PAY_SETTINGS_COPY.keyTooShort); return }
    setBusy(true)
    const err = await connect(key, clubId)
    setBusy(false)
    if (err) { setProblem(err); return }
    setKey(''); setAdding(false); setProblem(null)
  }
  const clubName = (id: string | null) => clubs.find(c => c.id === id)?.name

  return (
    <View style={shared.screen}>
      <KeyboardSpace>
        <ScrollView contentContainerStyle={[shared.scrollContentSubpage, { paddingBottom: 32, gap: theme.spacing.md }]} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
          <ScreenState loading={isLoading} ready={!isLoading && !error} error={error ? PAY_SETTINGS_COPY.loadError : null} onRetry={() => void refetch({ force: true })}>
            <>
              {credits.length > 0 && (
                <View style={{ gap: theme.spacing.sm }} testID="payment-credits">
                  <Text style={shared.subpageSectionTitle}>{PAY_SETTINGS_COPY.creditTitle}</Text>
                  {credits.map(c => (
                    <View key={c.store_id} style={[shared.card, styles.store]} testID="payment-credit">
                      <View style={{ flex: 1 }}>
                        <Text style={styles.storeName}>{creditLabel(c.spots)}</Text>
                        <Text style={shared.caption}>{PAY_SETTINGS_COPY.creditAt(c.store_name)}</Text>
                        {(c.expiries ?? []).map(x => (
                          <Text key={x.expires_at} testID="payment-credit-expiry" style={[shared.caption, creditExpiresSoon(x.expires_at, Date.now()) && styles.soon]}>
                            {PAY_SETTINGS_COPY.expireOn(x.credits, cityDate(new Date(x.expires_at), EXPIRY_DATE))}
                          </Text>
                        ))}
                      </View>
                      <Text style={styles.amount}>{`×${c.spots}`}</Text>
                    </View>
                  ))}
                </View>
              )}

              {stores.map(s => <OpenCreditsCard key={s.id} storeId={s.id} storeName={s.name} />)}

              {refunds.items.length > 0 && (
                <View style={{ gap: theme.spacing.sm }} testID="payment-refunds">
                  <Text style={shared.subpageSectionTitle}>{PAY_SETTINGS_COPY.refundsTitle}</Text>
                  <Text style={shared.caption}>{stores.length && stores.every(s => s.can_read_refunds) ? PAY_SETTINGS_COPY.refundsIntroAuto : PAY_SETTINGS_COPY.refundsIntro}</Text>
                  {refunds.items.map(r => (
                    <View key={r.id} style={[shared.card, { gap: theme.spacing.sm }]} testID="payment-refund">
                      <View style={styles.store}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.storeName}>{[r.profiles?.first_name, r.profiles?.last_name].filter(Boolean).join(' ') || r.profiles?.username || PAY_SETTINGS_COPY.aPlayer}</Text>
                          <Text style={shared.caption}>
                            {[r.event_title, r.tournament ? PAY_SETTINGS_COPY.tournament : null, r.order_number ? `Order #${r.order_number}` : null, r.late ? PAY_SETTINGS_COPY.late : null].filter(Boolean).join(' · ')}
                          </Text>
                        </View>
                        <Text style={styles.amount}>{formatCents(r.amount_cents)}</Text>
                      </View>
                      <View style={shared.chipRowWrap}>
                        <Button label={PAY_SETTINGS_COPY.refunded} size="sm" fullWidth={false} needsConnection="dim" testID="payment-refund-refunded" onPress={() => { void refunds.resolve(r, 'refunded') }} />
                        {!r.tournament && <Button label={PAY_SETTINGS_COPY.giveCredit} variant="secondary" size="sm" fullWidth={false} needsConnection="dim" testID="payment-refund-credit" onPress={() => { void refunds.resolve(r, 'credited') }} />}
                        <Button label={PAY_SETTINGS_COPY.decline} variant="ghost" size="sm" fullWidth={false} needsConnection="dim" testID="payment-refund-decline" onPress={() => { void refunds.resolve(r, 'declined') }} />
                      </View>
                    </View>
                  ))}
                </View>
              )}

              <Text style={shared.caption}>{PAY_SETTINGS_COPY.intro}</Text>

              {stores.map(s => (
                <View key={s.id} style={[shared.card, styles.store, wraps.row]} testID="payment-store">
                  <View style={[{ minWidth: 0 }, wraps.words]}>
                    <Text style={styles.storeName}>{s.name}</Text>
                    <View style={styles.storeFor} testID="payment-store-for">
                      <Ionicons name={s.club_id ? 'people' : 'person'} size={14} color={theme.colors.primaryText} />
                      <Text style={styles.storeForText}>
                        {s.club_id ? PAY_SETTINGS_COPY.storeForClub(s.clubs?.name ?? clubName(s.club_id) ?? PAY_SETTINGS_COPY.clubStore) : PAY_SETTINGS_COPY.storeForYou}
                      </Text>
                    </View>
                    <Text style={shared.caption}>{s.domain}</Text>
                    <Text style={shared.caption} testID={s.can_read_refunds ? 'payment-store-refunds-on' : 'payment-store-refunds-off'}>
                      {s.can_read_refunds ? PAY_SETTINGS_COPY.seesRefunds : PAY_SETTINGS_COPY.noRefunds}
                    </Text>
                  </View>
                  {s.owner_id === userId && (
                    <Button
                      label="Remove"
                      variant="ghost"
                      size="sm"
                      fullWidth={false}
                      needsConnection="dim"
                      testID="payment-store-remove"
                      style={{ marginLeft: 'auto' }}
                      onPress={() => confirm.ask({ title: PAY_SETTINGS_COPY.removeTitle(s.name), body: PAY_SETTINGS_COPY.removeBody, confirmLabel: 'Remove', onConfirm: () => { void remove(s.id) } })}
                    />
                  )}
                </View>
              ))}

              {adding ? (
                <View style={[shared.card, { gap: theme.spacing.sm }]}>
                  <Text style={styles.storeName}>{PAY_SETTINGS_COPY.connectTitle}</Text>
                  {PAY_SETTINGS_COPY.steps.map((step, i) => (
                    <Text key={step} style={shared.caption}>{`${i + 1}. ${step}`}</Text>
                  ))}
                  <Text style={shared.caption} testID="payment-store-refunds-step">{PAY_SETTINGS_COPY.refundsStep}</Text>
                  <Text style={shared.caption}>{PAY_SETTINGS_COPY.plan}</Text>
                  <TextInput
                    testID="payment-store-key"
                    value={key}
                    onChangeText={v => { setKey(v); setProblem(null) }}
                    placeholder={PAY_SETTINGS_COPY.keyPlaceholder}
                    placeholderTextColor={theme.colors.subtext}
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                    style={styles.input}
                  />
                  {clubs.length > 0 && (
                    <View style={shared.chipRowWrap}>
                      <Chip label="Just me" active={clubId === null} onPress={() => setClubId(null)} />
                      {clubs.map(c => <Chip key={c.id} label={c.name} active={clubId === c.id} onPress={() => setClubId(c.id)} />)}
                    </View>
                  )}
                  {problem && <Text style={[shared.caption, { color: theme.colors.error }]}>{problem}</Text>}
                  <Button testID="payment-store-connect" label="Connect store" loading={busy} needsConnection="label" onPress={() => { void submit() }} />
                  <Button label="Cancel" variant="ghost" onPress={() => { setAdding(false); setProblem(null) }} />
                </View>
              ) : (
                <Button testID="payment-store-add" label={stores.length ? 'Connect another store' : 'Connect a Squarespace store'} icon="add" variant={stores.length ? 'secondary' : 'primary'} onPress={() => setAdding(true)} />
              )}

              {unmatched.items.length > 0 && (
                <View style={{ gap: theme.spacing.sm, marginTop: theme.spacing.md }}>
                  <Text style={shared.subpageSectionTitle}>{PAY_SETTINGS_COPY.unmatchedTitle}</Text>
                  <Text style={shared.caption}>{PAY_SETTINGS_COPY.unmatchedIntro}</Text>
                  {unmatched.items.map(p => (
                    <View key={`${p.order_id}:${p.line_item_id}`} style={[shared.card, styles.store]} testID="payment-unmatched">
                      <View style={{ flex: 1 }}>
                        <Text style={styles.storeName}>{p.email ?? PAY_SETTINGS_COPY.noEmail}</Text>
                        <Text style={shared.caption}>
                          {[p.amount_cents != null ? formatCents(p.amount_cents) : null, p.order_number ? `Order #${p.order_number}` : null, cityDate(new Date(p.created_at), { weekday: 'short', month: 'short', day: 'numeric' })].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <Button label="Clear" variant="ghost" size="sm" fullWidth={false} needsConnection="dim" onPress={() => { void unmatched.dismiss(p) }} />
                    </View>
                  ))}
                </View>
              )}
            </>
          </ScreenState>
        </ScrollView>
      </KeyboardSpace>
      {confirm.dialog}
    </View>
  )
}

const EXPIRY_DATE: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }

/**
 * Open credits at one of the host's stores (Dec 5 2026): how many, what they'd cost at today's
 * price and what was paid for them, then each player, soonest expiry first. Hidden when none.
 */
function OpenCreditsCard({ storeId, storeName }: { storeId: string; storeName: string }) {
  const data = useStoreOpenCredits(storeId)
  if (!data || data.players.length === 0) return null
  const total = data.players.reduce((n, p) => n + p.credits, 0)
  const paid = data.players.reduce((n, p) => n + p.value_cents, 0)
  const soon = data.players.reduce((n, p) => n + p.expiring_soon, 0)
  return (
    <View style={{ gap: theme.spacing.sm }} testID="payment-open-credits">
      <Text style={shared.subpageSectionTitle}>{`${PAY_SETTINGS_COPY.openCreditsTitle} · ${storeName}`}</Text>
      <Text style={shared.caption}>{PAY_SETTINGS_COPY.openCreditsIntro}</Text>
      <View style={[shared.card, { gap: theme.spacing.sm }]}>
        <View style={styles.tiles}>
          <View style={styles.tile}>
            <Text style={shared.caption}>{PAY_SETTINGS_COPY.openCredits}</Text>
            <Text style={styles.big} testID="payment-open-credits-total">{String(total)}</Text>
            <Text style={shared.caption}>{PAY_SETTINGS_COPY.players(data.players.length)}</Text>
          </View>
          {data.price_cents != null && (
            <View style={styles.tile}>
              <Text style={shared.caption}>{PAY_SETTINGS_COPY.worthToday}</Text>
              <Text style={styles.big}>{formatCents(total * data.price_cents)}</Text>
              <Text style={shared.caption}>{PAY_SETTINGS_COPY.worthNote(total, formatCents(data.price_cents))}</Text>
            </View>
          )}
        </View>
        <Text style={shared.caption}>{PAY_SETTINGS_COPY.paidWith(formatCents(paid))}</Text>
        {soon > 0 && <Text style={[shared.caption, styles.soon]}>{PAY_SETTINGS_COPY.expiringSoon(soon)}</Text>}
        {data.players.map(p => (
          <View key={p.user_id} style={styles.holder} testID="payment-open-credit-holder">
            <Text style={styles.storeName}>{p.name}</Text>
            <Text style={[shared.caption, p.expiring_soon > 0 && styles.soon]}>
              {PAY_SETTINGS_COPY.holder(p.credits, cityDate(new Date(p.next_expires_at), EXPIRY_DATE))}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  soon: { color: theme.colors.warning },
  tiles: { flexDirection: 'row', gap: theme.spacing.sm },
  tile: { flex: 1, minWidth: 0, padding: theme.spacing.sm, borderRadius: theme.radius.sm, backgroundColor: theme.colors.background },
  big: { fontSize: theme.font.size.xl, fontWeight: theme.font.weight.bold, color: theme.colors.text },
  holder: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm, minHeight: 36, borderTopWidth: 1, borderTopColor: theme.colors.border },
  store: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  amount: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text, fontVariant: ['tabular-nums'] },
  storeFor: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginVertical: 4,
    paddingHorizontal: 10, paddingVertical: 3, borderRadius: theme.radius.full, backgroundColor: theme.colors.primarySoft,
  },
  storeForText: { fontSize: theme.font.size.sm, fontWeight: theme.font.weight.semibold, color: theme.colors.primaryText },
  storeName: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text },
  input: { minHeight: 44, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, fontSize: theme.font.size.base, color: theme.colors.text, backgroundColor: theme.colors.background },
})
