import { Text } from './Text'
import { shared } from '../../constants'
import { NEEDS_CONNECTION_COPY } from '../../constants/copy'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import type { NeedsConnectionNoteProps } from '../../types'

/** One line above switches, swatches and pills that are dimmed offline (#556), saying why. Nothing while online. */
export function NeedsConnectionNote({ style }: NeedsConnectionNoteProps) {
  if (!useNeedsConnection()) return null
  return <Text style={[shared.captionStrong, style]} testID="needs-connection-note">{NEEDS_CONNECTION_COPY.changes}</Text>
}
