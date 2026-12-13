import React from 'react'
import { LocationPickerField } from './LocationPickerField'
import { FormField } from './ui/FormField'
import type { LocationValue } from '../types'

type Props = {
  value: LocationValue | null
  onChange: (loc: LocationValue | null) => void
  userId: string | null
}

/**
 * "Home court" on the club create / edit forms (#13): any place from Google
 * Places search, or one of the curated venues as a quick pick. Optional.
 * A FormField like the host form's Location (#708); the hint wraps at any text size.
 */
export function ClubLocationField({ value, onChange, userId }: Props) {
  return (
    <FormField
      label="Home court (optional)"
      hint={value?.address ?? 'Where the club usually plays. Shown on the club page with a map link.'}
      testID="club-location-field"
    >
      <LocationPickerField
        value={value}
        onChange={loc => onChange(loc.display ? loc : null)}
        userId={userId}
        placeholder="Search any gym, park or address"
      />
    </FormField>
  )
}
