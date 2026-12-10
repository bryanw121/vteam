import React from 'react'
import { View } from 'react-native'
import { Text } from '../ui/Text'
import { HOSTED_ON_VTEAM, shared, theme } from '../../constants'
import type { EventHeroProps } from '../../types'
import { ClubPaint } from '../club/ClubPaint'
import { clubStyleOf } from '../../utils/clubStyle'

const EVENT_HOSTED_BY = (club: string) => `Hosted by ${club}`

/** Room above the chip for the back / share buttons that float over the cover. */
export const EVENT_HERO_TOP = 72

/**
 * The event page cover (Party invite): one colour block per kind of game, edge to
 * edge, with "Hosted on vteam · <type>" and the title. When, where and who are on
 * the Details tab right under it (EventSummary).
 */
export function EventHero({ event, topInset = 0 }: EventHeroProps) {
  const typeTags = (event.event_tags ?? [])
    .filter(et => et.tags.category === 'event_type')
    .sort((a, b) => a.tags.display_order - b.tags.display_order)
  const isTournament = typeTags.some(et => et.tags.name.trim().toLowerCase() === 'tournament')
  // A club's colors (Dec 5 2026) replace the kind-of-game colour; the chip still names the type.
  const club = clubStyleOf(event.clubs)
  const cover = club ? club.colors[0] : isTournament ? theme.colors.coverTournament : theme.colors.coverOpen
  const host = club && event.clubs ? EVENT_HOSTED_BY(event.clubs.name) : HOSTED_ON_VTEAM
  const label = [host, ...typeTags.map(et => et.tags.name)].join(' · ')

  return (
    <CoverHero color={cover} chip={label} title={event.title} topInset={topInset} titleTestID="event-hero-title">
      {club ? <ClubPaint colors={club.colors} layout={club.layout} /> : null}
    </CoverHero>
  )
}

/**
 * The Party invite cover, edge to edge: a colour block with rings, a white chip and the title.
 * The event page and the tournament page (#623) both open on it, so the two read as one app.
 * `children` draws under the rings (a club's paint).
 */
export function CoverHero({ color, chip, title, topInset = 0, titleTestID, chipTestID, children }: {
  color: string
  chip: string
  chipTestID?: string
  title: string
  topInset?: number
  titleTestID?: string
  children?: React.ReactNode
}) {
  return (
    <View testID="event-hero" style={[shared.eventHero, { backgroundColor: color, paddingTop: topInset + EVENT_HERO_TOP }]}>
      {children}
      <View pointerEvents="none" style={shared.eventHeroRing} />
      <View pointerEvents="none" style={shared.eventHeroDot} />
      <View style={shared.eventHeroChip}>
        <Text testID={chipTestID} style={[shared.eventHeroChipText, { color }]} numberOfLines={1}>{chip}</Text>
      </View>
      <Text testID={titleTestID} style={shared.eventHeroTitle} numberOfLines={3}>{title}</Text>
    </View>
  )
}
