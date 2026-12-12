import React from 'react'
import { View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { theme } from '../../constants'
import { PODIUM_LABELS } from '../../constants/tournamentCopy'
import type { Podium } from '../../types'
import { ts } from './tournamentStyles'

/** Champion, runner-up and third place: on Results, and at the top of Overview once a tournament is finished (#623). */
const MEDALS = [theme.colors.medalGold, theme.colors.medalSilver, theme.colors.medalBronze]

/** `title`: the division's name when the tournament has divisions (#623); else "Podium". */
export function PodiumCard({ podium, teamName, title, testID = 'tournament-podium' }: { podium: Podium; teamName: (id: string | null) => string; title?: string; testID?: string }) {
  const places: { label: string; ids: string[] }[] = [
    { label: PODIUM_LABELS[0], ids: podium.first ? [podium.first] : [] },
    { label: PODIUM_LABELS[1], ids: podium.second ? [podium.second] : [] },
    { label: PODIUM_LABELS[2], ids: podium.thirds },
  ]
  return (
    <View style={ts.card} testID={testID}>
      <Text style={[ts.sectionTitle, { marginBottom: theme.spacing.sm }]}>{title ? `Podium · ${title}` : 'Podium'}</Text>
      {places.filter(p => p.ids.length > 0).map((p, i) => (
        <View key={p.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: MEDALS[i] }}>
            <Ionicons name="trophy" size={18} color={theme.colors.black} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.xs, color: theme.colors.subtext, textTransform: 'uppercase', letterSpacing: 0.6 }}>
              {p.label}{p.ids.length > 1 ? ' (tied)' : ''}
            </Text>
            <Text style={{ fontFamily: theme.fonts.display, fontSize: theme.font.size.lgs, color: theme.colors.text }}>{p.ids.map(id => teamName(id)).join(' & ')}</Text>
          </View>
        </View>
      ))}
    </View>
  )
}

