import React from 'react'
import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { TimePill } from '../ui'
import { IconTile } from '../event/EventSummary'
import { openInMaps } from '../../lib/openInMaps'
import { shared, theme } from '../../constants'
import { tournamentFacts, tournamentWhen, type TournamentFact } from '../../utils/tournamentHero'
import type { IoniconName, MyTournamentResult, Tournament } from '../../types'

/**
 * The top of a tournament's Overview (#623), drawn like the event page's Details: the facts as
 * coloured chips, then When and Where side by side, then the viewer's own team once it has played.
 */

const FACT_LOOK: Record<TournamentFact['tone'], { icon: IoniconName; color: string }> = {
  champion: { icon: 'trophy', color: theme.colors.warning },
  teams: { icon: 'people', color: theme.colors.success },
  price: { icon: 'cash', color: theme.colors.success },
  format: { icon: 'git-network', color: theme.colors.primaryText },
  level: { icon: 'pricetag', color: theme.colors.primaryText },
}

export function TournamentFacts({ tournament, registeredTeams, champion }: { tournament: Tournament; registeredTeams: number; champion: string | null }) {
  return (
    <View style={shared.evChips} testID="tournament-facts">
      {tournamentFacts(tournament, registeredTeams, champion).map(f => {
        const look = FACT_LOOK[f.tone]
        return (
          <View key={f.key} style={[shared.evChip, { backgroundColor: look.color + '1A' }]} testID={`tournament-fact-${f.key}`}>
            <Ionicons name={look.icon} size={14} color={look.color} />
            <Text style={[shared.evChipText, { color: look.color }]}>{f.label}</Text>
          </View>
        )
      })}
    </View>
  )
}

export function TournamentWhenWhere({ tournament, now }: { tournament: Tournament; now: number }) {
  const when = tournamentWhen(tournament, now)
  const place = tournament.location?.trim() || null
  return (
    <View style={shared.evPairRow}>
      <View style={shared.evTile} testID="tournament-when">
        <IconTile icon="calendar" color={theme.colors.primaryText} label="When" />
        <Text style={shared.evTileMain}>{when.day}</Text>
        <TimePill label={when.time} testID="tournament-time" />
        {when.line && <Text style={shared.evTileSub} testID="tournament-when-line">{when.line}</Text>}
      </View>
      <View style={shared.evTile} testID="tournament-where">
        <IconTile icon="location" color={theme.colors.cool} label="Where" />
        <Text style={shared.evTileMain}>{place ?? 'To be announced'}</Text>
        {place && (
          <TouchableOpacity onPress={() => openInMaps(place)} accessibilityRole="link" accessibilityLabel="Directions" hitSlop={8} style={shared.evTileLink}>
            <Ionicons name="navigate" size={15} color={theme.colors.cool} />
            <Text style={[shared.evTileLinkText, { color: theme.colors.cool }]}>Directions</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  )
}

/** How the viewer's team did: place, record, sets, points and its games, latest first. */
export function YourTeamCard({ teamName, result, nameOf }: { teamName: string; result: MyTournamentResult; nameOf: (id: string | null) => string }) {
  if (result.games.length === 0) return null
  const diff = result.pointDiff > 0 ? `+${result.pointDiff}` : `${result.pointDiff}`
  const stats = [
    { label: 'Record', value: `${result.wins}–${result.losses}` },
    { label: 'Sets', value: `${result.setsWon}–${result.setsLost}` },
    { label: 'Points', value: diff },
    ...(result.poolFinish ? [{ label: 'Pool', value: result.poolFinish.split(' · ')[0] }] : []),
  ]
  return (
    <View style={shared.evCard} testID="tournament-your-team">
      <View style={shared.evCardHead}>
        <IconTile icon={result.place ? 'trophy' : 'shield'} color={result.place ? theme.colors.warning : theme.colors.primaryText} label="Your team" />
        <View style={{ flex: 1 }}>
          <Text style={shared.evCardTitle}>{teamName}</Text>
          <Text style={shared.evCardMeta}>{result.place ?? (result.poolFinish ? `Your team · ${result.poolFinish}` : 'Your team')}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.lg }}>
        {stats.map(s => (
          <View key={s.label}>
            <Text style={shared.evCount}>{s.value}</Text>
            <Text style={shared.evCardMeta}>{s.label}</Text>
          </View>
        ))}
      </View>
      {result.games.map(g => (
        <View key={g.id} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text style={[shared.evChipText, { color: g.won === true ? theme.colors.success : g.won === false ? theme.colors.error : theme.colors.subtext, minWidth: 16 }]}>
            {g.won === true ? 'W' : g.won === false ? 'L' : '–'}
          </Text>
          <View style={{ flex: 1 }}>
            <Text style={shared.evCardTitle}>vs {nameOf(g.opponentId)}</Text>
            <Text style={shared.evCardMeta}>{g.stage}{g.score ? ` · ${g.score}` : ''}</Text>
          </View>
        </View>
      ))}
    </View>
  )
}
