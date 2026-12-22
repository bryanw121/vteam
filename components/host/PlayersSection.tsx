import React from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Text, TextInput } from '../ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { shared, theme } from '../../constants'
import type { HostPlayersSectionProps, Tag } from '../../types'
import { DEFAULT_MAX_PLAYERS } from '../../constants/events'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'
import { hostStyles as styles } from './hostStyles'
import { Chip } from '../ui/Chip'

/** Skill tags best first, like every level list (#401); the table's own order is D first. Unknown names go last. */
const SKILL_TAG_ORDER = ['Open', 'AA+', 'A', 'BB', 'B', 'C', 'Newbie/D', 'None']
const skillRank = (name: string) => {
  const i = SKILL_TAG_ORDER.indexOf(name)
  return i === -1 ? SKILL_TAG_ORDER.length : i
}

/** How many can play: one fewer, the number itself (typed), one more, or no limit. */
export function PlayersSection({ form, setField }: Pick<HostPlayersSectionProps, 'form' | 'setField'>) {
  const cap = form.maxAttendees
  const step = (by: number) => setField('maxAttendees', Math.max(2, (cap ?? DEFAULT_MAX_PLAYERS) + by))
  return (
    <View style={[shared.formField, styles.inline]}>
      <Text style={[shared.formFieldLabel, styles.inlineLabel]} testID="form-field-label">{HOST_FORM_COPY.players}</Text>
      <View style={styles.row}>
        <TouchableOpacity
          testID="host-no-limit"
          onPress={() => setField('maxAttendees', cap === null ? DEFAULT_MAX_PLAYERS : null)}
          accessibilityRole="button"
          accessibilityState={{ selected: cap === null }}
          aria-pressed={cap === null}
          style={[styles.pill, cap === null && styles.on]}
        >
          <Text style={[styles.pillText, cap === null && styles.onText]}>{HOST_FORM_COPY.noLimit}</Text>
        </TouchableOpacity>
        <View style={styles.stepper}>
          <TouchableOpacity testID="host-players-fewer" onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel="Fewer players" style={styles.step}>
            <Ionicons name="remove" size={22} color={theme.colors.primaryText} />
          </TouchableOpacity>
          <TextInput
            testID="host-players"
            accessibilityLabel="Player limit"
            value={cap != null ? String(cap) : ''}
            onChangeText={v => {
              const n = parseInt(v.replace(/[^0-9]/g, ''), 10)
              setField('maxAttendees', Number.isFinite(n) && n > 0 ? Math.min(n, 999) : null)
            }}
            placeholder="–"
            placeholderTextColor={theme.colors.subtext}
            keyboardType="number-pad"
            style={[shared.formFieldInput, styles.count]}
          />
          <TouchableOpacity testID="host-players-more" onPress={() => step(1)} accessibilityRole="button" accessibilityLabel="More players" style={styles.step}>
            <Ionicons name="add" size={22} color={theme.colors.primaryText} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  )
}

/** A card per non-type tag category (skill level); in More options. */
export function SkillLevelSection({ tags, selectedTagIds, onToggleTag }: Pick<HostPlayersSectionProps, 'tags' | 'selectedTagIds' | 'onToggleTag'>) {
  const byCategory = tags.reduce<Record<string, Tag[]>>((acc, tag) => {
    if (tag.category === 'event_type') return acc
    ;(acc[tag.category] ??= []).push(tag)
    return acc
  }, {})
  return (
    <>
      {/* ── Skill level tags ── */}
      {Object.entries(byCategory).map(([category, categoryTags]) => (
        <View key={category} style={shared.formField}>
          <Text style={shared.formFieldLabel}>
            {category.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {(category === 'skill_level' ? [...categoryTags].sort((x, y) => skillRank(x.name) - skillRank(y.name)) : categoryTags).map(tag => {
              return <Chip key={tag.id} label={tag.name} active={selectedTagIds.includes(tag.id)} onPress={() => onToggleTag(tag.id)} />
            })}
          </View>
        </View>
      ))}
    </>
  )
}
