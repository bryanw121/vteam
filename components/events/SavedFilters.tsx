import React, { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, TextInput } from '../ui/Text'
import { BottomSheet } from '../ui/BottomSheet'
import { Chip } from '../ui/Chip'
import { Button } from '../Button'
import { Input } from '../Input'
import { NotificationSettingRow } from '../profile/NotificationSettingRow'
import { shared, theme } from '../../constants'
import { SAVED_FILTER_COPY } from '../../constants/copy'
import { searchHostChoices } from '../../utils/feedHosts'
import type { FeedHostRowProps, SavedFilterSheetProps, SavedFiltersRowProps } from '../../types'

/** The Filter sheet's Club or host row (#557): your clubs first, then whoever has games here; a search narrows it. */
export function FeedHostRow({ choices, picked, onToggle }: FeedHostRowProps) {
  const [query, setQuery] = useState('')
  const shown = searchHostChoices(choices, query, picked)
  return (
    <View style={styles.section} testID="feed-host-row">
      <Text style={styles.heading}>{SAVED_FILTER_COPY.hostHeading}</Text>
      {choices.length ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {shown.map(c => (
              <Chip key={c.key} label={c.label} active={picked.includes(c.key)} onPress={() => onToggle(c.key)} testID={`feed-host-${c.key}`} />
            ))}
          </ScrollView>
          <View style={[shared.searchField, styles.search]}>
            <Ionicons name="search" size={16} color={theme.colors.subtext} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={SAVED_FILTER_COPY.hostSearch}
              placeholderTextColor={theme.colors.subtext}
              style={shared.searchFieldInput}
              accessibilityLabel={SAVED_FILTER_COPY.hostSearch}
              testID="feed-host-search"
            />
          </View>
        </>
      ) : (
        <Text style={shared.caption}>{SAVED_FILTER_COPY.noHosts}</Text>
      )}
    </View>
  )
}

/**
 * Saved filters under the Events pills (#557, variant A): shown only once one is saved. Tap one to
 * use it; the one in use reads ✕ to clear it; long-press (or ⋯ on the one in use) to rename,
 * switch alerts or delete.
 */
export function SavedFiltersRow({ list, activeId, onApply, onClear, onManage, inset }: SavedFiltersRowProps) {
  if (!list.length) return null
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.saved, { paddingHorizontal: inset }]} testID="saved-filters-row">
      {list.map(f => {
        const active = f.id === activeId
        return (
          <View key={f.id} style={[styles.savedChip, active && styles.savedChipOn]}>
            <TouchableOpacity
              onPress={() => (active ? onManage(f) : onApply(f))}
              onLongPress={() => onManage(f)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityHint={active ? 'Rename, alerts or delete' : 'Use this filter. Long-press for more.'}
              style={styles.savedTap}
              testID={`saved-filter-${f.id}`}
            >
              {f.notify ? <Ionicons name="notifications" size={13} color={active ? theme.colors.white : theme.colors.primaryText} /> : null}
              <Text style={[styles.savedLabel, active && styles.savedLabelOn]}>{f.name}</Text>
            </TouchableOpacity>
            {active ? (
              <TouchableOpacity onPress={onClear} accessibilityRole="button" accessibilityLabel={SAVED_FILTER_COPY.clear} style={styles.savedClear} testID="saved-filter-clear">
                <Ionicons name="close" size={14} color={theme.colors.white} />
              </TouchableOpacity>
            ) : null}
          </View>
        )
      })}
    </ScrollView>
  )
}

/** Name a filter and choose alerts, when saving one or managing a saved one. */
export function SavedFilterSheet({ visible, mode, initialName, initialNotify, canNotify, onSave, onDelete, onDismiss }: SavedFilterSheetProps) {
  const [name, setName] = useState(initialName)
  const [notify, setNotify] = useState(initialNotify)
  useEffect(() => {
    if (visible) { setName(initialName); setNotify(initialNotify) }
  }, [visible, initialName, initialNotify])
  const clean = name.trim()
  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title={mode === 'new' ? SAVED_FILTER_COPY.saveTitle : SAVED_FILTER_COPY.manageTitle}>
      <View style={{ gap: theme.spacing.md }} testID="saved-filter-sheet">
        <Input label={SAVED_FILTER_COPY.nameLabel} value={name} onChangeText={setName} maxLength={40} testID="saved-filter-name" />
        {canNotify ? (
          <View>
            <NotificationSettingRow
              label={SAVED_FILTER_COPY.notify}
              value={notify}
              onValueChange={setNotify}
              icon="notifications-outline"
              testID="saved-filter-notify"
            />
            <Text style={shared.caption}>{SAVED_FILTER_COPY.notifyNote}</Text>
          </View>
        ) : null}
        <Button
          label={mode === 'new' ? SAVED_FILTER_COPY.saveButton : SAVED_FILTER_COPY.rename}
          disabled={!clean}
          needsConnection="label"
          onPress={() => onSave(clean, canNotify && notify)}
          testID="saved-filter-save"
        />
        {onDelete ? <Button label={SAVED_FILTER_COPY.delete} variant="ghost" onPress={onDelete} needsConnection="dim" testID="saved-filter-delete" /> : null}
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.sm, marginBottom: theme.spacing.md },
  heading: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.sm, color: theme.colors.subtext },
  chips: { gap: theme.spacing.sm, paddingRight: theme.spacing.md },
  search: { marginTop: 0 },
  saved: { gap: theme.spacing.sm, paddingBottom: theme.spacing.sm },
  savedChip: { flexDirection: 'row', alignItems: 'center', borderRadius: theme.radius.full, backgroundColor: theme.colors.card, paddingRight: 4 },
  savedChipOn: { backgroundColor: theme.colors.primary },
  savedTap: { minHeight: 44, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 14, paddingRight: 10, maxWidth: 220 },
  savedLabel: { flexShrink: 1, fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.sm, color: theme.colors.text },
  savedLabelOn: { color: theme.colors.white },
  savedClear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
})
