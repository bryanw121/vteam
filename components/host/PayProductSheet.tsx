import React, { useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Text, TextInput } from '../ui/Text'
import { BottomSheet, Chip, ScreenState } from '../ui'
import { shared, theme } from '../../constants'
import { PAY_FORM_COPY } from '../../constants/payHostCopy'
import { useStoreProducts } from '../../hooks/host/useStoreProducts'
import { formatCents } from '../../utils/price'
import { activeStoreId, productChoices, productFromLink } from '../../utils/payProducts'
import type { HostPayLink, PaymentStore } from '../../types'

type Props = {
  visible: boolean
  stores: PaymentStore[]
  current: HostPayLink | null
  onPick: (link: HostPayLink) => void
  onDismiss: () => void
  /** The sheet's title (the Team pass picker asks what a team buys). */
  title?: string
  /** A product not to offer (the Team pass can't be the game's own product). */
  exclude?: HostPayLink | null
}

/**
 * Pick what players buy (#448): the store (when there's more than one), then a product or one
 * of its date options, read from Squarespace; or paste the product's link.
 */
export function PayProductSheet({ visible, stores, current, onPick, onDismiss, title = PAY_FORM_COPY.pickerTitle, exclude = null }: Props) {
  const [picked, setStoreId] = useState<string | null>(null)
  const storeId = activeStoreId(picked, current?.storeId, stores)
  const products = useStoreProducts(visible ? storeId : null)
  const choices = useMemo(
    () => productChoices(products.data ?? []).filter(c => !exclude || c.productId !== exclude.productId || (c.variantId ?? null) !== (exclude.variantId ?? null)),
    [products.data, exclude],
  )
  const [pasted, setPasted] = useState('')
  const [pasteError, setPasteError] = useState(false)

  const choose = (c: (typeof choices)[number]) => {
    if (!storeId || c.priceCents == null || !c.url) return
    onPick({ storeId, productId: c.productId, variantId: c.variantId, productUrl: c.url, productTitle: c.title, priceCents: c.priceCents })
    onDismiss()
  }
  const paste = () => {
    const hit = productFromLink(choices, pasted)
    if (!hit) { setPasteError(true); return }
    choose(hit)
  }

  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title={title}>
      <View style={{ gap: theme.spacing.sm }}>
        {stores.length > 1 && (
          <View style={shared.chipRowWrap}>
            {stores.map(s => <Chip key={s.id} label={s.name} active={s.id === storeId} onPress={() => setStoreId(s.id)} />)}
          </View>
        )}
        <ScreenState loading={products.isLoading} ready={!products.isLoading} error={products.error ? PAY_FORM_COPY.productsError : null} onRetry={() => void products.refetch({ force: true })}>
          <View style={{ gap: theme.spacing.xs }}>
            {choices.length === 0 && <Text style={shared.caption}>{PAY_FORM_COPY.noProducts}</Text>}
            {choices.map(c => {
              const picked = current?.productId === c.productId && (current?.variantId ?? null) === c.variantId
              return (
                <Pressable
                  key={`${c.productId}:${c.variantId ?? ''}`}
                  testID="pay-product-option"
                  onPress={() => choose(c)}
                  disabled={c.priceCents == null}
                  accessibilityRole="button"
                  accessibilityState={{ selected: picked }}
                  style={[styles.row, picked && styles.rowPicked]}
                >
                  <Text style={styles.rowTitle} numberOfLines={2}>{c.title}</Text>
                  <Text style={styles.rowPrice}>{c.priceCents != null ? formatCents(c.priceCents) : '–'}</Text>
                </Pressable>
              )
            })}
          </View>
        </ScreenState>
        <Text style={[shared.caption, { marginTop: theme.spacing.sm }]}>{PAY_FORM_COPY.pasteLink}</Text>
        <TextInput
          testID="pay-product-link"
          value={pasted}
          onChangeText={v => { setPasted(v); setPasteError(false) }}
          onSubmitEditing={paste}
          placeholder="https://yourstore.com/shop/drop-in"
          placeholderTextColor={theme.colors.subtext}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={styles.input}
        />
        {pasteError && <Text style={[shared.caption, { color: theme.colors.error }]}>{PAY_FORM_COPY.pasteNoMatch}</Text>}
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: 48, paddingHorizontal: 12, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border },
  rowPicked: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
  rowTitle: { flex: 1, fontSize: theme.font.size.md, color: theme.colors.text },
  rowPrice: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text },
  input: { minHeight: 44, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, fontSize: theme.font.size.base, color: theme.colors.text, backgroundColor: theme.colors.background },
})
