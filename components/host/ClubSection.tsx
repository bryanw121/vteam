import React from 'react'
import { View } from 'react-native'
import { Chip } from '../ui/Chip'
import { FormField } from '../ui/FormField'
import { shared } from '../../constants'
import type { HostClubSectionProps } from '../../types'

/** A club the host owns, attached to the event (tap again to clear). Hidden when they own none. */
export function ClubSection({ clubs, selectedClubId, onSelect }: HostClubSectionProps) {
  if (clubs.length === 0) return null
  return (
    <FormField label="Club">
      <View style={[shared.chipRowWrap, { marginTop: 8 }]}>
        {clubs.map(club => (
          <Chip key={club.id} label={club.name} active={selectedClubId === club.id} onPress={() => onSelect(selectedClubId === club.id ? null : club.id)} />
        ))}
      </View>
    </FormField>
  )
}
