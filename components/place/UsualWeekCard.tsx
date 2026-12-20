import { View } from 'react-native'
import { Text, useScaledFontSize } from '../ui/Text'
import { shared } from '../../constants'
import { placeStyles } from './placeStyles'
import { PLACE_COPY } from '../../constants/placeCopy'
import type { UsualSession } from '../../types'

type Props = { week: UsualSession[] }

/** What repeats at a place, a line each: "Tue · Coed net · 8:30 PM · $12" (#724). */
export function UsualWeekCard({ week }: Props) {
  const dayWidth = useScaledFontSize(44)
  if (!week.length) return null
  return (
    <View style={placeStyles.placeWeek} testID="place-week">
      <Text style={shared.subheading} accessibilityRole="header">{PLACE_COPY.week}</Text>
      {week.map(s => (
        <View key={s.key} style={placeStyles.placeWeekRow} accessible accessibilityLabel={[s.day, s.title, s.time, s.price].filter(Boolean).join(', ')}>
          <Text style={[shared.labelStrong, placeStyles.placeWeekDay, { width: dayWidth }]}>{s.day}</Text>
          <View style={{ flex: 1 }}>
            <Text style={shared.body}>{s.title}</Text>
            <Text style={shared.caption}>{[s.time, s.price].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>
      ))}
    </View>
  )
}
