import React from 'react'
import { Platform, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { shared, theme } from '../../constants'
import type { Tournament } from '../../types'
import { CoverHero } from '../event/EventHero'
import { IconButton } from '../ui'
import { tournamentChip } from '../../utils/tournamentHero'

type Props = {
  tournament: Tournament
  onBack: () => void
  /** Laid over the cover's top right, as white pills (Share, Edit). */
  actions?: React.ReactNode
}

/**
 * The top of the tournament page (#623): the event page's cover (`coverTournament`), with
 * "Tournament · <status>" and the title, and Back / Share / Edit floating over it like on a game.
 * The facts and When / Where sit at the top of Overview, as on the event page's Details. Before,
 * it was the last page header with its own design (stripes, a trophy emoji, countdown pills that
 * read "Started" on a finished tournament).
 */
export function TournamentHero({ tournament, onBack, actions }: Props) {
  const insets = useSafeAreaInsets()
  const topInset = Platform.OS === 'web' ? 0 : insets.top
  return (
    <View style={{ position: 'relative' }}>
      <CoverHero
        color={theme.colors.coverTournament}
        chip={tournamentChip(tournament, Date.now())}
        title={tournament.title}
        topInset={topInset}
        titleTestID="tournament-hero-title"
        chipTestID="tournament-status"
      />
      <View
        pointerEvents="box-none"
        style={[shared.coverActions, { top: Platform.OS === 'web' ? theme.spacing.md : insets.top + 8 }]}
      >
        <IconButton icon="chevron-back" label="Go back" size={44} onPress={onBack} testID="tournament-back-button" />
        <View style={shared.coverActionsRight}>{actions}</View>
      </View>
    </View>
  )
}
