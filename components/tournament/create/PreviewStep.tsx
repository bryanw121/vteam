import React from 'react'
import { View, ScrollView, TouchableOpacity } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../../ui/Text'
import { theme, shared } from '../../../constants'
import { TIEBREAKER_LABELS, TOURNAMENT_EDIT_NOTE, TOURNAMENT_STATUS_COPY, tournamentSaveLabel } from '../../../constants/tournamentCopy'
import { CoverHero } from '../../event/EventHero'
import { TOURNAMENT_FACT_LOOK as FACT_LOOK } from '../../../constants/tournamentFactLook'
import { FormField } from '../../ui/FormField'
import { Chip } from '../../ui'
import { Spinner } from '../../ui/Spinner'
import { TOURNAMENT_FORMAT_LABELS } from '../../../utils/tournamentDraft'
import { useNeedsConnection } from '../../../hooks/useNeedsConnection'
import { NEEDS_CONNECTION_COPY } from '../../../constants/copy'
import { PreviewRow } from './CreateBits'
import type { IoniconName, TournamentPreviewStepProps } from '../../../types'
import { formatDate } from '../../../utils/dateFormat'
import { formatPrice, parsePrice } from '../../../utils'

/** Wizard step 5: how the tournament will look, then Publish or Save as Draft; when editing (#402), the host and one Save that tells the players. */
export function PreviewStep({ draft, heading, clubs, onSaveDraft, onPublish, saving, edit }: TournamentPreviewStepProps) {
  const offline = useNeedsConnection()
  const price = parsePrice(draft.priceText)
  const clubNames = draft.clubIds.map(id => clubs.find(c => c.id === id)?.name).filter(Boolean).join(', ')
  const fmtDate = (d: Date | null) => d ? formatDate(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—' // wall clock: the wizard's picker values
  const previewFacts: { key: string; icon: IoniconName; label: string; color: string }[] = [
    { key: 'when', icon: 'calendar', label: draft.startDate ? fmtDate(draft.startDate) : 'Date to be set', color: theme.colors.primaryText },
    ...(draft.location ? [{ key: 'where', icon: 'location' as IoniconName, label: draft.location, color: theme.colors.cool }] : []),
    { key: 'teams', icon: FACT_LOOK.teams.icon, label: draft.teamMode === 'solo' ? `Solo sign-up · teams of ${draft.teamSize}` : draft.maxTeams ? `Up to ${draft.maxTeams} teams` : 'Any number of teams', color: FACT_LOOK.teams.color },
    { key: 'price', icon: FACT_LOOK.price.icon, label: price ? `${formatPrice(price)} entry${draft.teamMode === 'solo' ? ' each' : ''}` : 'Free', color: FACT_LOOK.price.color },
    { key: 'format', icon: FACT_LOOK.format.icon, label: TOURNAMENT_FORMAT_LABELS[draft.format], color: FACT_LOOK.format.color },
  ]

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={shared.scrollContent} showsVerticalScrollIndicator={false}>
      {heading}
      {/* The cover players will see (#623): the tournament page's own cover and fact chips, not a look of its own. */}
      <View style={{ borderRadius: theme.radius.lg, overflow: 'hidden', marginBottom: theme.spacing.md }} testID="tournament-preview-cover">
        <CoverHero
          color={theme.colors.coverTournament}
          chip={`Tournament · ${TOURNAMENT_STATUS_COPY.published}`}
          title={draft.title || 'Untitled tournament'}
        />
      </View>
      <View style={[shared.evChips, { marginBottom: theme.spacing.lg }]} testID="tournament-preview-facts">
        {previewFacts.map(f => (
          <View key={f.key} style={[shared.evChip, { backgroundColor: f.color + '1A' }]}>
            <Ionicons name={f.icon} size={14} color={f.color} />
            <Text style={[shared.evChipText, { color: f.color }]}>{f.label}</Text>
          </View>
        ))}
      </View>

      <FormField label="Details">
        <PreviewRow icon="people-outline"      label="Clubs"              value={draft.clubIds.length ? (clubNames || `${draft.clubIds.length} linked`) : 'Open to everyone'} />
        <PreviewRow icon="calendar-outline"    label="Registration closes" value={fmtDate(draft.registrationDeadline)} />
        <PreviewRow icon="git-network-outline" label="Bracket"            value={draft.bracketType === 'double' ? 'Double elimination' : 'Single elimination'} />
        {draft.teamMode === 'solo'
          ? <PreviewRow icon="shuffle-outline" label="Teams" value={`You make teams of ${draft.teamSize} from solo sign-ups`} />
          : <PreviewRow icon="people-outline"  label="Roster size" value={`${draft.minRosterSize}–${draft.maxRosterSize} players`} />}
        <PreviewRow icon="flag-outline"        label="Refs"               value={draft.hasRefs ? 'Rotation enabled' : 'No refs'} />
      </FormField>

      <FormField label="Scoring rules" style={{ marginBottom: theme.spacing.lg }}>
        <PreviewRow icon="remove-outline"       label="Starting score"  value={`${draft.startingScore}–${draft.startingScore}`} />
        <PreviewRow icon="flag-outline"         label="Win a set"       value={`${draft.winningScore} pts (win by ${draft.winByMargin})`} />
        <PreviewRow icon="star-outline"         label="Deciding set"    value={`${draft.decidingSetScore} pts`} />
        <PreviewRow icon="trophy-outline"       label="Match format"    value={`Best of ${draft.setsToWin * 2 - 1}`} />
        <PreviewRow icon="podium-outline"       label="Tiebreakers"     value={draft.tiebreakers.map(k => TIEBREAKER_LABELS[k]).join(' → ')} />
        {draft.pointCap !== null && (
          <PreviewRow icon="close-circle-outline" label="Point cap"     value={`${draft.pointCap} pts`} />
        )}
      </FormField>

      {edit ? (
        <View style={{ gap: 10 }}>
          {edit.players.length > 0 && (
            <FormField label="Host">
              <Text style={[shared.formFieldHint, { marginTop: 0, marginBottom: 8 }]}>
                Hand the tournament to a player who's signed up. They can edit it after you save.
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="You" role="radio" active={edit.newHostId === null} onPress={() => edit.setNewHostId(null)} testID="tournament-host-me" />
                {edit.players.map(p => (
                  <Chip key={p.id} label={p.name} role="radio" active={edit.newHostId === p.id} onPress={() => edit.setNewHostId(p.id)} testID="tournament-host-option" />
                ))}
              </View>
            </FormField>
          )}
          <TouchableOpacity
            testID="tournament-edit-save"
            onPress={edit.onSave}
            disabled={saving || offline}
            style={{ backgroundColor: theme.colors.primary, borderRadius: theme.radius.full, padding: 16, alignItems: 'center', opacity: offline ? 0.5 : 1 }}
          >
            {saving
              ? <Spinner color={theme.colors.onPrimary} />
              : <Text style={{ fontFamily: theme.fonts.displaySemiBold, fontSize: theme.font.size.lgs, color: theme.colors.onPrimary }}>{offline ? NEEDS_CONNECTION_COPY.action : tournamentSaveLabel(edit.players.length)}</Text>
            }
          </TouchableOpacity>
          {edit.players.length > 0 && (
            <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtext, textAlign: 'center', paddingHorizontal: 20 }}>
              {TOURNAMENT_EDIT_NOTE}
            </Text>
          )}
        </View>
      ) : (
      <View style={{ gap: 10 }}>
        <TouchableOpacity
          onPress={onPublish}
          disabled={saving || offline}
          testID="tournament-publish"
          style={{ backgroundColor: theme.colors.primary, borderRadius: theme.radius.full, padding: 16, alignItems: 'center', opacity: offline ? 0.5 : 1 }}
        >
          {saving
            ? <Spinner color={theme.colors.onPrimary} />
            : <Text style={{ fontFamily: theme.fonts.displaySemiBold, fontSize: theme.font.size.lgs, color: theme.colors.onPrimary }}>{offline ? NEEDS_CONNECTION_COPY.action : 'Publish tournament'}</Text>
          }
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onSaveDraft}
          disabled={saving || offline}
          style={{ backgroundColor: theme.colors.card, borderRadius: theme.radius.full, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: theme.colors.border, opacity: offline ? 0.5 : 1 }}
        >
          <Text style={{ fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.lgs, color: theme.colors.text }}>Save as draft</Text>
        </TouchableOpacity>
        <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtext, textAlign: 'center', paddingHorizontal: 20 }}>
          Drafts are only visible to you. You can publish any time from the tournament page.
        </Text>
      </View>
      )}
    </ScrollView>
  )
}
