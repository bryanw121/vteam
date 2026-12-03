import { View } from 'react-native'
import { Button } from '../Button'
import { Spinner } from './Spinner'
import { theme } from '../../constants'

type Props = {
  hasMore: boolean
  loading: boolean
  onPress: () => void
  label?: string
}

/**
 * The end of a paged list (`usePagedQuery`): a spinner while the next page loads, else a
 * "Show more" button. Lists also call `loadMore` near the bottom; the button is the fallback
 * (keyboard, screen readers, a page too short to scroll). Nothing once the list is complete.
 */
export function LoadMore({ hasMore, loading, onPress, label = 'Show more' }: Props) {
  if (!hasMore) return null
  return (
    <View style={{ paddingVertical: theme.spacing.md, alignItems: 'center' }}>
      {loading
        ? <Spinner label="Loading more" color={theme.colors.primaryText} />
        : <Button label={label} variant="secondary" fullWidth={false} onPress={onPress} testID="load-more" />}
    </View>
  )
}
