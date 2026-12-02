import React, { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Text, TextInput } from '../ui/Text'
import { Chip } from '../ui'
import { SURFACE_OPTIONS, shared, theme } from '../../constants'
import { normalizePriceText, parsePrice, sanitizePriceInput } from '../../utils'
import { Button } from '../Button'
import { PayProductSheet } from './PayProductSheet'
import { PAY_FORM_COPY } from '../../constants/payHostCopy'
import { useStoreList } from '../../hooks/paymentStoreList'
import { formatCents } from '../../utils/price'
import { routes } from '../../utils/routes'
import type { HostDetailsSectionProps } from '../../types'

/** Description (in More options). */
export function DescriptionSection({ form, setField }: Pick<HostDetailsSectionProps, 'form' | 'setField'>) {
  return (
    <>
      {/* ── Description ── */}
      <View style={shared.hostFieldCard}>
        <Text style={shared.hostFieldLabel}>Description (optional)</Text>
        <TextInput
          value={form.description}
          onChangeText={v => setField('description', v)}
          placeholder="What's this event about?"
          placeholderTextColor={theme.colors.subtext}
          multiline
          numberOfLines={3}
          style={[shared.hostFieldInput, { minHeight: 64, textAlignVertical: 'top' }]}
        />
      </View>
    </>
  )
}

/** Price and how players pay (Free | Squarespace | Venmo, #448): on the main form. */
export function PriceSection({ form, setField, pay }: HostDetailsSectionProps) {
  const router = useRouter()
  const storeList = useStoreList()
  const stores = storeList.data ?? []
  const storesLoading = storeList.isLoading
  const [picking, setPicking] = useState(false)
  return (
    <>
      {/* ── Price: Free | Squarespace | Venmo (#448) ── */}
      <View style={shared.hostFieldCard}>
        <Text style={shared.hostFieldLabel}>{PAY_FORM_COPY.priceHeading}</Text>
        <View style={[shared.segments, { marginTop: 4 }]} accessibilityRole="radiogroup" aria-label={PAY_FORM_COPY.priceHeading}>
          {(['free', 'squarespace', 'venmo'] as const).map(m => (
            <Pressable
              key={m}
              testID={`event-pay-${m}`}
              onPress={() => pay.setMode(m)}
              accessibilityRole="radio"
              aria-checked={pay.mode === m}
              style={[shared.segment, pay.mode === m && shared.segmentOn]}
            >
              <Text style={[shared.segmentText, pay.mode === m && shared.segmentTextOn]}>{PAY_FORM_COPY.modes[m]}</Text>
            </Pressable>
          ))}
        </View>

        {pay.mode === 'squarespace' && (
          stores.length === 0 && !storesLoading ? (
            <View style={{ gap: theme.spacing.sm, marginTop: 12 }}>
              <Text style={shared.caption}>{PAY_FORM_COPY.connectFirst}</Text>
              <Button testID="event-pay-connect" label={PAY_FORM_COPY.connect} variant="secondary" onPress={() => router.push(routes.settings('payments'))} />
            </View>
          ) : pay.link ? (
            <View style={styles.picked} testID="event-pay-product">
              <View style={{ flex: 1 }}>
                <Text style={styles.pickedTitle} numberOfLines={2}>{pay.link.productTitle}</Text>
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
                style={[shared.hostFieldInput, { flex: 1 }]}
              />
            </View>
            {(parsePrice(form.priceText) ?? 0) > 0 && (
              <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 12 }}>
                <Text style={shared.hostFieldLabel}>Venmo handle (optional)</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                  <Text style={{ fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.lgs, color: theme.colors.subtext }}>@</Text>
                  <TextInput
                    value={form.venmoHandle}
                    onChangeText={v => setField('venmoHandle', v.replace(/^@/, ''))}
                    placeholder="your-venmo-username"
                    placeholderTextColor={theme.colors.subtext}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[shared.hostFieldInput, { flex: 1 }]}
                  />
                </View>
              </View>
            )}
          </>
        )}
      </View>
      <PayProductSheet visible={picking} stores={stores} current={pay.link} onPick={pay.pick} onDismiss={() => setPicking(false)} />
    </>
  )
}

/** Surface (in More options). */
export function SurfaceSection({ form, setField }: Pick<HostDetailsSectionProps, 'form' | 'setField'>) {
  return (
    <>
      {/* ── Surface ── optional; lets the Events feed's surface filter include this event. */}
      <View style={shared.hostFieldCard}>
        <Text style={shared.hostFieldLabel}>Surface</Text>
        <View style={shared.chipRowWrap}>
          {SURFACE_OPTIONS.map(opt => (
            <Chip
              key={opt.id}
              testID={`event-surface-${opt.id}`}
              label={opt.label}
              active={form.surface === opt.id}
              // Tap the selected surface again to clear it.
              onPress={() => setField('surface', form.surface === opt.id ? null : opt.id)}
            />
          ))}
        </View>
        <Text style={shared.caption}>Players can filter the Events feed by surface.</Text>
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  picked: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginTop: 12 },
  pickedTitle: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text },
})
