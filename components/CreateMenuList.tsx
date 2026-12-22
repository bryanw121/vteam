import { TouchableOpacity, View } from 'react-native'
import { Text } from './ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { CREATE_MENU, shared, theme } from '../constants'
import type { CreateMenuOption } from '../constants'
import { courtRegions } from '../constants/feedRegions'
import { useFeedRegion } from '../hooks/useFeedCity'
import { createMenuFor } from '../utils/navShell'
import { useSession } from '../contexts/session'
import { useHostRecent } from '../hooks/host/useHostRecent'
import { HOST_FORM_COPY } from '../constants/hostFormErrors'
import { cityDate, cityTime, fromCityWall } from '../utils/cityTime'
import { sameSlotNext } from '../utils/hostForm'
import { routes } from '../utils/routes'

type Props = {
  onSelect: (option: CreateMenuOption) => void
}

/**
 * The Host sheet's choices: Post again first for someone who has hosted (their last game, a week
 * or more on), then a new game, a tournament, a court to book and their templates. `HostButton`
 * owns the sheet and what selecting does.
 */
export function CreateMenuList({ onSelect }: Props) {
  const region = useFeedRegion()
  const { userId } = useSession()
  const last = useHostRecent(userId).data?.last ?? null
  const options = createMenuFor(CREATE_MENU, courtRegions().some(r => r.id === region))
  const next = last ? fromCityWall(sameSlotNext(last.event_date)) : null
  return (
    <View style={shared.createMenuSection} testID="create-menu">
      {last && next ? (
        <TouchableOpacity
          onPress={() => onSelect({ label: HOST_FORM_COPY.postAgain, path: routes.host({ again: last.id }), icon: 'repeat', requiresAuth: true })}
          accessibilityRole="button"
          accessibilityLabel={`${HOST_FORM_COPY.postAgain}: ${last.title}, ${cityDate(next)}, ${cityTime(next)}`}
          testID="create-menu-post-again"
          style={[shared.createMenuPill, { backgroundColor: theme.colors.primarySoft, paddingVertical: theme.spacing.sm }]}
        >
          <Ionicons name="repeat" size={20} color={theme.colors.primaryText} />
          <View style={{ flex: 1 }}>
            <Text style={shared.createMenuLabel}>{HOST_FORM_COPY.postAgain}</Text>
            <Text style={shared.caption}>{`${last.title} · ${cityDate(next)}, ${cityTime(next)}`}</Text>
          </View>
        </TouchableOpacity>
      ) : null}
      {options.map(opt => (
        <TouchableOpacity
          key={opt.label}
          onPress={() => onSelect(opt)}
          accessibilityRole="button"
          accessibilityLabel={opt.label}
          testID={`create-menu-${opt.label.toLowerCase().replace(/\s+/g, '-')}`}
          style={shared.createMenuPill}
        >
          <Ionicons name={opt.icon} size={20} color={theme.colors.primaryText} />
          <Text style={shared.createMenuLabel}>{opt.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  )
}
