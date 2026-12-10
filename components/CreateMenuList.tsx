import { TouchableOpacity, View } from 'react-native'
import { Text } from './ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { CREATE_MENU, shared, theme } from '../constants'
import type { CreateMenuOption } from '../constants'
import { courtRegions } from '../constants/feedRegions'
import { useFeedRegion } from '../hooks/useFeedCity'
import { createMenuFor } from '../utils/navShell'

type Props = {
  onSelect: (option: CreateMenuOption) => void
}

/**
 * The Host sheet's choices, grouped: "Book at a venue" (browse court time, book on the
 * venue's site) above "Create on vteam" (needs an account). `HostButton` owns the sheet
 * and what selecting does.
 */
export function CreateMenuList({ onSelect }: Props) {
  const region = useFeedRegion()
  const sections = createMenuFor(CREATE_MENU, courtRegions().some(r => r.id === region))
  return (
    <View style={shared.createMenuSheet} testID="create-menu">
      {sections.map(section => (
        <View key={section.key} style={shared.createMenuSection}>
          <Text style={shared.createMenuCaption} accessibilityRole="header">{section.title}</Text>
          {section.options.map(opt => (
            <TouchableOpacity
              key={opt.label}
              onPress={() => onSelect(opt)}
              accessibilityRole="button"
              accessibilityLabel={opt.label}
              testID={`create-menu-${section.key}-${opt.label.toLowerCase().replace(/\s+/g, '-')}`}
              style={shared.createMenuPill}
            >
              <Ionicons name={opt.icon} size={20} color={section.key === 'venue' ? theme.colors.accent : theme.colors.primaryText} />
              <Text style={shared.createMenuLabel}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ))}
    </View>
  )
}
