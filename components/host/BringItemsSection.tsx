import React, { useState } from 'react'
import { Pressable, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import { Text, TextInput, useScaledFontSize } from '../ui/Text'
import { Chip, IconButton } from '../ui'
import { Button } from '../Button'
import { shared, theme } from '../../constants'
import { BRING_COPY, BRING_LIMITS } from '../../constants/bringItems'
import { bringSuggestions, clampBringQuantity, newBringDraft } from '../../utils/bringList'
import type { BringItemDraft, Surface } from '../../types'

type Props = {
  drafts: BringItemDraft[]
  onChange: (next: BringItemDraft[]) => void
  surface: Surface | null
  /** The host form's card and label styles, so the section matches its neighbours. */
  cardStyle: StyleProp<ViewStyle>
  labelStyle: StyleProp<TextStyle>
}

/**
 * Host form: "What to bring" (#256). Suggestion chips by court surface, a
 * free-text item, and per item a quantity, "Needed for the game" and "I'm
 * bringing it". Saved by the host screen after the event row.
 *
 * Closed to one row until the host taps it or the game already has items (Dec 2 2026: most
 * games, indoor ones above all, need nothing brought, and the open section filled half a screen).
 */
export function BringItemsSection({ drafts, onChange, surface, cardStyle, labelStyle }: Props) {
  const [text, setText] = useState('')
  const [opened, setOpened] = useState(false)
  const labelRoom = useScaledFontSize(96)
  const full = drafts.length >= BRING_LIMITS.items
  const suggestions = full ? [] : bringSuggestions(surface, drafts)

  const add = (label: string) => {
    const d = newBringDraft(label, drafts)
    if (d) onChange([...drafts, d])
  }
  const update = (i: number, patch: Partial<BringItemDraft>) =>
    onChange(drafts.map((d, j) => (j === i ? { ...d, ...patch } : d)))
  const remove = (i: number) => onChange(drafts.filter((_, j) => j !== i))
  const submitText = () => {
    if (!text.trim()) return
    add(text)
    setText('')
  }

  if (!opened && drafts.length === 0) {
    return (
      <View style={cardStyle} testID="host-bring-section">
        <Pressable
          onPress={() => setOpened(true)}
          accessibilityRole="button"
          accessibilityLabel={BRING_COPY.open}
          testID="host-bring-open"
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
        >
          <Ionicons name="add" size={20} color={theme.colors.primaryText} />
          <Text style={[labelStyle, { flex: 1, marginBottom: 0 }]}>{BRING_COPY.title}</Text>
          <Text style={shared.caption}>{BRING_COPY.openHint}</Text>
        </Pressable>
      </View>
    )
  }

  return (
    <View style={cardStyle} testID="host-bring-section">
      <Text style={labelStyle}>{BRING_COPY.title}</Text>
      <Text style={shared.caption}>{BRING_COPY.hostHint}</Text>
      {suggestions.length > 0 && (
        <View style={shared.chipRowWrap}>
          {suggestions.map(s => (
            <Chip key={s} label={`+ ${s}`} onPress={() => add(s)} variant="tint" testID={`host-bring-suggest-${s}`} />
          ))}
        </View>
      )}
      {drafts.map((d, i) => (
        <View key={d.id ?? d.label} style={{ borderTopWidth: 1, borderTopColor: theme.colors.borderSoft, paddingVertical: theme.spacing.xs }} testID="host-bring-item">
          <View style={shared.bringDraftRow}>
            <Text style={[shared.bringLabel, shared.bringDraftLabel, { flexBasis: labelRoom }]}>{d.label}</Text>
            <View style={shared.bringDraftControls}>
            <View style={shared.bringStepper}>
              <IconButton icon="remove" size={44} label={`Fewer ${d.label}`} onPress={() => update(i, { quantity: clampBringQuantity(d.quantity - 1) })} />
              <Text style={shared.bringStepperValue} accessibilityLabel={`Quantity ${d.quantity}`}>{d.quantity}</Text>
              <IconButton icon="add" size={44} label={`More ${d.label}`} onPress={() => update(i, { quantity: clampBringQuantity(d.quantity + 1) })} />
            </View>
            <IconButton icon="close" size={44} label={`Remove ${d.label}`} onPress={() => remove(i)} testID="host-bring-remove" />
            </View>
          </View>
          <View style={shared.bringToggleRow}>
            {/* Each chip stays inside the card at the largest text sizes: its words wrap instead of spilling (#605). */}
            <View style={shared.bringToggleCell}>
              <Chip label={BRING_COPY.required} active={d.required} variant="tint" onPress={() => update(i, { required: !d.required })} testID="host-bring-required" />
            </View>
            <View style={shared.bringToggleCell}>
              <Chip label={BRING_COPY.mine} active={d.mine} variant="tint" onPress={() => update(i, { mine: !d.mine })} testID="host-bring-mine" />
            </View>
          </View>
        </View>
      ))}
      {!full && (
        <View style={shared.bringAddRow}>
          <TextInput
            value={text}
            onChangeText={v => setText(v.slice(0, BRING_LIMITS.label))}
            onSubmitEditing={submitText}
            placeholder={BRING_COPY.addPlaceholder}
            placeholderTextColor={theme.colors.subtext}
            accessibilityLabel="Add an item to bring"
            returnKeyType="done"
            maxLength={BRING_LIMITS.label}
            style={[shared.input, shared.bringAddInput, { fontSize: theme.font.size.base, marginBottom: 0 }]}
            testID="host-bring-input"
          />
          <Button label="Add" size="touch" variant="secondary" fullWidth={false} onPress={submitText} disabled={!text.trim()} testID="host-bring-add" />
        </View>
      )}
      <Text style={[shared.caption, { marginTop: theme.spacing.xs }]}>
        {full ? `That's the most a game can list (${BRING_LIMITS.items}).` : `Up to ${BRING_LIMITS.items} items.`}
      </Text>
    </View>
  )
}
