import React from 'react'
import { View } from 'react-native'
import { theme } from '../../../constants'
import { TOURNAMENT_FORMAT_OPTIONS, formatHasBracket } from '../../../utils/tournamentDraft'
import type { IoniconName, TournamentFormat, TournamentStepProps } from '../../../types'
import { PickRow, StepperRow, Toggle } from './CreateBits'

const PICTURES: Record<TournamentFormat, IoniconName> = {
  pool_bracket: 'git-merge-outline', bracket: 'trophy-outline', pool_play: 'grid-outline', round_robin: 'sync-outline',
}

/** How it is played: the format, who goes on from the pools, and how the bracket knocks teams out. */
export function FormatSheet({ draft, update }: TournamentStepProps) {
  const bracket = formatHasBracket(draft.format)
  return (
    <View style={{ gap: theme.spacing.md, marginBottom: theme.spacing.md }}>
      <View style={{ gap: theme.spacing.sm }} accessibilityRole="radiogroup" aria-label="Format">
        {TOURNAMENT_FORMAT_OPTIONS.map(o => (
          <PickRow key={o.id} icon={PICTURES[o.id]} label={o.label} sub={o.description} on={draft.format === o.id} onPress={() => update({ format: o.id })} testID={`tournament-format-${o.id}`} />
        ))}
      </View>
      {/* #403: pools can just set the seeds, with every team playing the bracket. */}
      {draft.format === 'pool_bracket' && (
        <View>
          <Toggle value={draft.teamsAdvancePerPool === 0} onChange={all => update({ teamsAdvancePerPool: all ? 0 : 2 })} label="Every team plays the bracket" sub="Pool results set the seeds" />
          {draft.teamsAdvancePerPool > 0 && (
            <StepperRow label="Teams on from each pool" value={draft.teamsAdvancePerPool} onChange={v => update({ teamsAdvancePerPool: v })} min={1} max={8} />
          )}
        </View>
      )}
      {bracket && (
        <View>
          <Toggle value={draft.bracketType === 'double'} onChange={two => update({ bracketType: two ? 'double' : 'single' })} label="Second chance bracket" sub="Out after two losses, not one" />
          {draft.bracketType === 'single' && (
            <Toggle value={draft.thirdPlaceMatch} onChange={v => update({ thirdPlaceMatch: v })} label="Match for third place" />
          )}
        </View>
      )}
    </View>
  )
}
