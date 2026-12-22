import React, { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Text, TextInput } from '../ui/Text'
import { FormField } from '../ui/FormField'
import { IconButton } from '../ui'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'
import { hostStyles as host } from './hostStyles'
import { shared, theme } from '../../constants'
import { normalizePriceText, parsePrice, sanitizePriceInput } from '../../utils'
import { Button } from '../Button'
import { PayProductSheet } from './PayProductSheet'
import { PAY_FORM_COPY } from '../../constants/payHostCopy'
import { useStoreList } from '../../hooks/paymentStoreList'
import { usePayProductPicker } from '../../hooks/host/useStoreProducts'
import { formatCents } from '../../utils/price'
import { routes } from '../../utils/routes'
import type { HostDetailsSectionProps } from '../../types'

/** Description (in More options). */
export function DescriptionSection({ form, setField }: Pick<HostDetailsSectionProps, 'form' | 'setField'>) {
  return (
    <>
      {/* ── Description ── */}
      <FormField label="Note to players">
        <TextInput
          value={form.description}
          onChangeText={v => setField('description', v)}
          placeholder="Parking, net height, what to expect"
          placeholderTextColor={theme.colors.subtext}
          multiline
          numberOfLines={3}
          style={[shared.formFieldInput, { minHeight: 64, textAlignVertical: 'top' }]}
        />
      </FormField>
    </>
  )
}

/** Price and how players pay: Free, or Paid through Venmo or Squarespace (#448). */
export function PriceSection({ form, setField, pay, errors, field }: HostDetailsSectionProps) {
  const router = useRouter()
  const storeList = useStoreList()
  const stores = storeList.data ?? []
  const storesLoading = storeList.isLoading
  const [picking, setPicking] = useState(false)
  const [pickingTeam, setPickingTeam] = useState(false)
  const teamStores = stores.filter(st => st.id === pay.link?.storeId)
  const gamePicker = usePayProductPicker(picking, pay.link, stores)
  const teamPicker = usePayProductPicker(pickingTeam, pay.team, teamStores)
  return (
    <>
      {/* ── Price: Free or Paid, and Paid through Venmo or Squarespace (#448) ── */}
      <View ref={field?.('price')} style={shared.formField}>
        <View style={host.inline}>
          <Text style={[shared.formFieldLabel, host.inlineLabel]} testID="form-field-label">{PAY_FORM_COPY.priceHeading}</Text>
          <View style={host.row} accessibilityRole="radiogroup" aria-label={PAY_FORM_COPY.priceHeading}>
            {([['free', HOST_FORM_COPY.free], ['paid', HOST_FORM_COPY.paid]] as const).map(([key, words]) => {
              const on = (key === 'free') === (pay.mode === 'free')
              return (
                <Pressable
                  key={key}
                  testID={`event-pay-${key}`}
                  onPress={() => { if (!on) pay.setMode(key === 'free' ? 'free' : stores.length > 0 ? 'squarespace' : 'venmo') }}
                  accessibilityRole="radio"
                  aria-checked={on}
                  style={[host.pill, on && host.on]}
                >
                  <Text style={[host.pillText, on && host.onText]}>{words}</Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        {pay.mode !== 'free' && (
          <View style={[host.surfaces, { marginTop: theme.spacing.sm }]} accessibilityRole="radiogroup" aria-label={PAY_FORM_COPY.howHeading}>
            {(['venmo', 'squarespace'] as const).map(m => (
              <Pressable
                key={m}
                testID={`event-pay-${m}`}
                onPress={() => pay.setMode(m)}
                accessibilityRole="radio"
                aria-checked={pay.mode === m}
                style={[host.surface, pay.mode === m && host.surfaceOn]}
              >
                <Text style={host.pillText}>{PAY_FORM_COPY.modes[m]}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {pay.mode === 'squarespace' && (
          stores.length === 0 && !storesLoading ? (
            <View style={{ gap: theme.spacing.sm, marginTop: 12 }}>
              <Text style={shared.caption}>{PAY_FORM_COPY.connectFirst}</Text>
              <Button testID="event-pay-connect" label={PAY_FORM_COPY.connect} variant="secondary" onPress={() => router.push(routes.settings('payments'))} />
            </View>
          ) : pay.link ? (
            <View style={styles.picked} testID="event-pay-product">
              <View style={{ flex: 1 }}>
                <Text style={styles.pickedTitle}>{pay.link.productTitle}</Text>
                <Text style={shared.caption}>{`${formatCents(pay.link.priceCents)} · ${stores.find(st => st.id === pay.link?.storeId)?.name ?? 'Squarespace'}`}</Text>
              </View>
              <Button label={PAY_FORM_COPY.change} variant="ghost" size="sm" fullWidth={false} onPress={() => setPicking(true)} testID="event-pay-change" />
            </View>
          ) : (
            <View style={{ marginTop: 12 }}>
              <Button testID="event-pay-pick" label={PAY_FORM_COPY.pickProduct} variant="secondary" onPress={() => setPicking(true)} />
            </View>
          )
        )}

        {pay.mode === 'squarespace' && pay.link && <TeamPassBlock pay={pay} storeName={stores.find(st => st.id === pay.link?.storeId)?.name} onPick={() => setPickingTeam(true)} />}

        {pay.mode === 'venmo' && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}>
              <Text style={{ fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.lgs, color: theme.colors.subtext }}>$</Text>
              <TextInput
                testID="event-price-input"
                // Bound to raw text. Never round-trip through parseFloat on
                // keystroke — that erases a trailing "." and any trailing zero,
                // which is why "5.50" was impossible to type.
                value={form.priceText}
                onChangeText={v => setField('priceText', sanitizePriceInput(v))}
                onBlur={() => setField('priceText', normalizePriceText(form.priceText))}
                placeholder="0.00"
                placeholderTextColor={theme.colors.subtext}
                keyboardType="decimal-pad"
                inputMode="decimal"
                style={[shared.formFieldInput, { flex: 1 }]}
              />
            </View>
            {(parsePrice(form.priceText) ?? 0) > 0 && (
              <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 12 }}>
                <Text style={shared.formFieldLabel}>Venmo handle (optional)</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                  <Text style={{ fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.lgs, color: theme.colors.subtext }}>@</Text>
                  <TextInput
                    value={form.venmoHandle}
                    onChangeText={v => setField('venmoHandle', v.replace(/^@/, ''))}
                    placeholder="your-venmo-username"
                    placeholderTextColor={theme.colors.subtext}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[shared.formFieldInput, { flex: 1 }]}
                  />
                </View>
              </View>
            )}
          </>
        )}
        {errors?.price ? <Text style={host.error} testID="host-price-error">{errors.price}</Text> : null}
      </View>
      <PayProductSheet {...gamePicker} visible={picking} stores={stores} current={pay.link} onPick={pay.pick} onDismiss={() => setPicking(false)} />
      <PayProductSheet
        {...teamPicker}
        visible={pickingTeam}
        stores={teamStores}
        current={pay.team}
        exclude={pay.link}
        title={PAY_FORM_COPY.teamPickerTitle}
        onPick={pay.pickTeam}
        onDismiss={() => setPickingTeam(false)}
      />
    </>
  )
}

/**
 * The optional Team pass (Dec 5 2026): a second product from the same store that pays for a
 * whole team, and how many spots it covers.
 */
function TeamPassBlock({ pay, storeName, onPick }: { pay: HostDetailsSectionProps['pay']; storeName?: string; onPick: () => void }) {
  const team = pay.team
  return (
    <View style={styles.team} testID="event-pay-team">
      <Text style={shared.formFieldLabel}>{PAY_FORM_COPY.teamHeading}</Text>
      {team ? (
        <>
          <View style={styles.picked}>
            <View style={{ flex: 1 }}>
              <Text style={styles.pickedTitle}>{team.productTitle}</Text>
              <Text style={shared.caption}>{`${formatCents(team.priceCents)} · ${storeName ?? 'Squarespace'}`}</Text>
            </View>
            <Button label={PAY_FORM_COPY.change} variant="ghost" size="sm" fullWidth={false} onPress={onPick} testID="event-pay-team-change" />
            <Button label={PAY_FORM_COPY.remove} variant="ghost" size="sm" fullWidth={false} onPress={pay.clearTeam} testID="event-pay-team-remove" />
          </View>
          <View style={styles.spotsRow}>
            <Text style={styles.pickedTitle}>{PAY_FORM_COPY.teamSpots}</Text>
            <View style={styles.stepper}>
              <IconButton icon="remove" label="One spot fewer" size={44} onPress={() => pay.setTeamSpots(team.spots - 1)} testID="event-pay-team-fewer" />
              <Text style={styles.spots} testID="event-pay-team-spots">{team.spots}</Text>
              <IconButton icon="add" label="One spot more" size={44} onPress={() => pay.setTeamSpots(team.spots + 1)} testID="event-pay-team-more" />
            </View>
          </View>
        </>
      ) : (
        <>
          <Text style={shared.caption}>{PAY_FORM_COPY.teamNote}</Text>
          <Button testID="event-pay-team-add" label={PAY_FORM_COPY.addTeam} variant="secondary" icon="people-outline" onPress={onPick} />
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  picked: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginTop: 12 },
  pickedTitle: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text },
  team: { gap: theme.spacing.sm, marginTop: 12, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 12 },
  spotsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  spots: { minWidth: 28, textAlign: 'center', fontSize: theme.font.size.lg, fontWeight: theme.font.weight.bold, color: theme.colors.text, fontVariant: ['tabular-nums'] },
})
