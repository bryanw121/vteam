import React, { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Text, TextInput } from '../../../../components/ui/Text'
import { Chip, ScreenState, useConfirmDialog } from '../../../../components/ui'
import { Button } from '../../../../components/Button'
import { shared, theme } from '../../../../constants'
import { PAY_HOST_COPY } from '../../../../constants/copy'
import { useSession } from '../../../../contexts/session'
import { usePaymentStores, useUnmatchedPayments } from '../../../../hooks/usePaymentStores'
import { useOwnedClubs } from '../../../../hooks/useOwnedClubs'
import { formatCents } from '../../../../utils/payToJoin'
import { formatDate } from '../../../../utils/dateFormat'

/**
 * Settings → Payments (#448): the host's Squarespace stores (theirs and their clubs'), connecting
 * one with an API key (checked with Squarespace before it's saved; the key is never shown
 * again), removing one, and payments nobody could be matched to.
 */
export default function PaymentsScreen() {
  const { userId } = useSession()
  const { stores, isLoading, error, connect, remove } = usePaymentStores()
  const clubs = useOwnedClubs(userId).data ?? []
  const unmatched = useUnmatchedPayments()
  const confirm = useConfirmDialog()
  const [adding, setAdding] = useState(false)
  const [key, setKey] = useState('')
  const [clubId, setClubId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const submit = async () => {
    if (key.trim().length < 20) { setProblem(PAY_HOST_COPY.keyTooShort); return }
    setBusy(true)
    const err = await connect(key, clubId)
    setBusy(false)
    if (err) { setProblem(err); return }
    setKey(''); setAdding(false); setProblem(null)
  }
  const clubName = (id: string | null) => clubs.find(c => c.id === id)?.name

  return (
    <View style={shared.screen}>
      <ScrollView contentContainerStyle={[shared.scrollContentSubpage, { paddingBottom: 32, gap: theme.spacing.md }]} keyboardShouldPersistTaps="handled">
        <ScreenState loading={isLoading} ready={!isLoading} error={error ? PAY_HOST_COPY.loadError : null}>
          <>
            <Text style={shared.caption}>{PAY_HOST_COPY.intro}</Text>

            {stores.map(s => (
              <View key={s.id} style={[shared.card, styles.store]} testID="payment-store">
                <View style={{ flex: 1 }}>
                  <Text style={styles.storeName}>{s.name}</Text>
                  <Text style={shared.caption}>{[s.domain, s.club_id ? clubName(s.club_id) ?? PAY_HOST_COPY.clubStore : null].filter(Boolean).join(' · ')}</Text>
                </View>
                {s.owner_id === userId && (
                  <Button
                    label="Remove"
                    variant="ghost"
                    size="sm"
                    fullWidth={false}
                    testID="payment-store-remove"
                    onPress={() => confirm.ask({ title: PAY_HOST_COPY.removeTitle(s.name), body: PAY_HOST_COPY.removeBody, confirmLabel: 'Remove', onConfirm: () => { void remove(s.id) } })}
                  />
                )}
              </View>
            ))}

            {adding ? (
              <View style={[shared.card, { gap: theme.spacing.sm }]}>
                <Text style={styles.storeName}>{PAY_HOST_COPY.connectTitle}</Text>
                {PAY_HOST_COPY.steps.map((step, i) => (
                  <Text key={step} style={shared.caption}>{`${i + 1}. ${step}`}</Text>
                ))}
                <TextInput
                  testID="payment-store-key"
                  value={key}
                  onChangeText={v => { setKey(v); setProblem(null) }}
                  placeholder={PAY_HOST_COPY.keyPlaceholder}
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
                <Button testID="payment-store-connect" label="Connect store" loading={busy} onPress={() => { void submit() }} />
                <Button label="Cancel" variant="ghost" onPress={() => { setAdding(false); setProblem(null) }} />
              </View>
            ) : (
              <Button testID="payment-store-add" label={stores.length ? 'Connect another store' : 'Connect a Squarespace store'} icon="add" variant={stores.length ? 'secondary' : 'primary'} onPress={() => setAdding(true)} />
            )}

            {unmatched.items.length > 0 && (
              <View style={{ gap: theme.spacing.sm, marginTop: theme.spacing.md }}>
                <Text style={shared.subpageSectionTitle}>{PAY_HOST_COPY.unmatchedTitle}</Text>
                <Text style={shared.caption}>{PAY_HOST_COPY.unmatchedIntro}</Text>
                {unmatched.items.map(p => (
                  <View key={`${p.order_id}:${p.line_item_id}`} style={[shared.card, styles.store]} testID="payment-unmatched">
                    <View style={{ flex: 1 }}>
                      <Text style={styles.storeName}>{p.email ?? PAY_HOST_COPY.noEmail}</Text>
                      <Text style={shared.caption}>
                        {[p.amount_cents != null ? formatCents(p.amount_cents) : null, p.order_number ? `Order #${p.order_number}` : null, formatDate(new Date(p.created_at), { weekday: 'short', month: 'short', day: 'numeric' })].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Button label="Clear" variant="ghost" size="sm" fullWidth={false} onPress={() => { void unmatched.dismiss(p) }} />
                  </View>
                ))}
              </View>
            )}
          </>
        </ScreenState>
      </ScrollView>
      {confirm.dialog}
    </View>
  )
}

const styles = StyleSheet.create({
  store: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  storeName: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text },
  input: { minHeight: 44, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, fontSize: theme.font.size.base, color: theme.colors.text, backgroundColor: theme.colors.background },
})
