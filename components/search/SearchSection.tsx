import { useState, type ReactNode } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Text } from '../ui/Text'
import { DayHeader } from '../ui'
import { shared, theme } from '../../constants'
import { SEARCH_COPY } from '../../constants/copy'
import type { SearchSectionProps } from '../../types'

/** Rows of a kind shown before "See all". */
const FIRST = 3

/**
 * One kind of result on Search (#730): its title and first three rows, then "See all N". `title`
 * is left out when the rows bring their own headers (games, under their days).
 */
export function SearchSection<T>({ title, items, children, testID }: SearchSectionProps<T>): ReactNode {
  const [all, setAll] = useState(false)
  if (!items.length) return null
  return (
    <View testID={testID} style={{ marginTop: theme.spacing.md }}>
      {title ? <DayHeader label={title} /> : null}
      {children(all ? items : items.slice(0, FIRST))}
      {!all && items.length > FIRST ? (
        <TouchableOpacity onPress={() => setAll(true)} style={shared.searchSeeAll} accessibilityRole="button" testID={`${testID}-all`}>
          <Text style={shared.emptyStateAction}>{SEARCH_COPY.seeAll(items.length)}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  )
}
