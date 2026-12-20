import { View } from 'react-native'
import { Text } from '../ui/Text'
import { Button } from '../Button'
import { InitialsTile } from '../club/ClubListParts'
import { shared, theme, TIGHT_TEXT_SCALE } from '../../constants'
import { placeStyles } from './placeStyles'
import { PLACE_COPY } from '../../constants/placeCopy'
import { venueColor } from '../../utils/venueColor'
import type { PlaceHeaderProps } from '../../types'

const TILE = 64

/** A place's name on its colour (the one its games' time tiles have), where it is, and Directions (#724). */
export function PlaceHeader({ name, line, onDirections }: PlaceHeaderProps) {
  return (
    <View testID="place-header">
      <View style={placeStyles.placeHeaderRow}>
        <InitialsTile name={name} uri={null} size={TILE} radius={theme.radius.lg} color={venueColor(name)} initialsSize={theme.font.heading.md} />
        <View style={{ flex: 1 }}>
          <Text maxFontSizeMultiplier={TIGHT_TEXT_SCALE} style={placeStyles.placeName} accessibilityRole="header" testID="screen-title">{name}</Text>
          {line ? <Text style={shared.caption}>{line}</Text> : null}
        </View>
      </View>
      <Button label={PLACE_COPY.directions} icon="navigate-outline" variant="secondary" onPress={onDirections} style={{ marginTop: theme.spacing.md }} testID="place-directions" />
    </View>
  )
}
