import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { BottomSheet } from '../ui'
import { TourTarget } from '../tour/TourTarget'
import { CreateMenuList } from '../CreateMenuList'
import { shared, theme, TOUR_TARGETS } from '../../constants'
import { hitV } from '../../utils/hitArea'
import { useCreateMenu } from '../../hooks/nav/useCreateMenu'

/** 44-pt tap target around the 40-pt pill. */
const HIT = hitV(40)

/** `quiet`: a soft pill beside a guest's Sign in, so Sign in stays the main action. */
type Props = { wide: boolean; quiet?: boolean }

/**
 * Host on the Events header (v2, #470): the one place to create a game, a tournament or
 * book a court. Opens a sheet (phones) or a dialog (wide web) with the create choices.
 */
export function HostButton({ wide, quiet = false }: Props) {
  const menu = useCreateMenu()
  return (
    <>
      <TourTarget id={TOUR_TARGETS.create}>
        <TouchableOpacity
          onPress={menu.show}
          accessibilityRole="button"
          accessibilityLabel={wide ? 'Host a game' : 'Host'}
          accessibilityState={{ expanded: menu.open }}
          testID="create-menu-button"
          style={HIT}
        >
          <View style={[shared.hostButton, quiet && shared.hostButtonQuiet]}>
            <Ionicons name="add" size={18} color={quiet ? theme.colors.primaryText : theme.colors.white} />
            <Text style={[shared.hostButtonText, quiet && shared.hostButtonTextQuiet]}>{wide ? 'Host a game' : 'Host'}</Text>
          </View>
        </TouchableOpacity>
      </TourTarget>
      <BottomSheet visible={menu.open} onDismiss={menu.hide} title="Host" maxWidth={420}>
        <CreateMenuList onSelect={menu.choose} />
      </BottomSheet>
    </>
  )
}
