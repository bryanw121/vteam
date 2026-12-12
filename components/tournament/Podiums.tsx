import React from 'react'
import { PodiumCard } from './PodiumCard'
import { podiumsToShow } from '../../lib/tournamentResults'
import type { TournamentPodiumsProps } from '../../types'

/**
 * The tournament's podium, or one per division once each is decided (#623: Gold, Silver…), the
 * viewer's division first. Overview (once completed) and Results draw the same thing.
 */
export function Podiums({ podium, divisionPodiums, myTeamId, teamName }: TournamentPodiumsProps) {
  if (divisionPodiums.length > 0) {
    return (
      <>
        {podiumsToShow(divisionPodiums, myTeamId).map(d => (
          <PodiumCard key={d.division.id} podium={d.podium!} teamName={teamName} title={d.division.name} testID={`tournament-podium-${d.division.id}`} />
        ))}
      </>
    )
  }
  return podium ? <PodiumCard podium={podium} teamName={teamName} /> : null
}
