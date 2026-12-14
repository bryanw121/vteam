import { HStack, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui'
import { background, containerBackground, font, foregroundStyle, frame, lineLimit, padding, shapes, widgetURL } from '@expo/ui/swift-ui/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import type { WidgetSnapshot } from '../types'

/**
 * VTeam's home screen widget (Dec 12 2026, mock "Widget · home screen"). Small: your next game,
 * or how many games are on near you today. Medium: your next game beside the games near you today.
 * Tapping a game opens it; "Find a game" opens Events. The app writes the content
 * (hooks/useWidgetSync, from utils/widgetData); this only draws it.
 *
 * Widget code runs in its own runtime: no hooks, no module-level values, so the colours live in here.
 */
function NextGame(props: WidgetSnapshot, env: WidgetEnvironment) {
  'widget'
  const PURPLE = '#7445F7'
  const COVER = '#7C3AED'
  const INK = env.colorScheme === 'dark' ? '#F4EEFF' : '#1E1033'
  const SUB = env.colorScheme === 'dark' ? '#B8ACD0' : '#4E3F66'
  const ACCENT = env.colorScheme === 'dark' ? '#C4B0FF' : '#6D28D9'
  const CARD = env.colorScheme === 'dark' ? '#21173A' : '#FFFFFF'
  const WHITE = '#FFFFFF'
  const next = props.next
  const nearby = props.nearby ?? []
  const count = props.nearbyCount ?? 0
  const findUrl = props.findUrl ?? 'vteam:///'
  const noneLine = count === 1 ? '1 game near you today' : count > 1 ? `${count} games near you today` : 'Games near you'

  const nextBlock = next ? (
    <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: 9999, maxHeight: 9999, alignment: 'topLeading' })]}>
      <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(WHITE), lineLimit(1)]}>{next.day.toUpperCase()}</Text>
      <Spacer />
      <Text modifiers={[font({ size: 16, weight: 'bold' }), foregroundStyle(WHITE), lineLimit(2)]}>{next.title}</Text>
      <Text modifiers={[font({ size: 12 }), foregroundStyle(WHITE), lineLimit(1)]}>{next.place ? `${next.time} · ${next.place}` : next.time}</Text>
    </VStack>
  ) : (
    <VStack alignment="leading" spacing={4} modifiers={[frame({ maxWidth: 9999, maxHeight: 9999, alignment: 'topLeading' })]}>
      <Text modifiers={[font({ size: 13, weight: 'heavy' }), foregroundStyle(PURPLE)]}>VTeam</Text>
      <Spacer />
      <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(INK), lineLimit(2)]}>{noneLine}</Text>
      <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(ACCENT)]}>Find a game</Text>
    </VStack>
  )

  if (env.widgetFamily !== 'systemMedium') {
    return (
      <VStack modifiers={[containerBackground(next ? COVER : CARD, 'widget'), widgetURL(next ? next.url : findUrl)]}>
        {nextBlock}
      </VStack>
    )
  }

  return (
    <HStack spacing={12} modifiers={[containerBackground(CARD, 'widget')]}>
      {next ? (
        <Link destination={next.url} modifiers={[frame({ maxWidth: 9999, maxHeight: 9999 })]}>
          <VStack modifiers={[padding({ all: 10 }), frame({ maxWidth: 9999, maxHeight: 9999 }), background(COVER, shapes.roundedRectangle({ cornerRadius: 14 }))]}>
            {nextBlock}
          </VStack>
        </Link>
      ) : (
        <Link destination={findUrl} modifiers={[frame({ maxWidth: 9999, maxHeight: 9999 })]}>{nextBlock}</Link>
      )}
      <VStack alignment="leading" spacing={6} modifiers={[frame({ maxWidth: 9999, maxHeight: 9999, alignment: 'topLeading' })]}>
        <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(SUB)]}>TODAY NEAR YOU</Text>
        {nearby.length === 0 ? (
          <Link destination={findUrl}>
            <Text modifiers={[font({ size: 13 }), foregroundStyle(SUB)]}>Nothing else today</Text>
          </Link>
        ) : (
          nearby.map(g => (
            <Link key={g.url} destination={g.url}>
              <VStack alignment="leading" spacing={1}>
                <HStack>
                  <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(INK), lineLimit(1)]}>{g.title}</Text>
                  <Spacer />
                  <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(ACCENT)]}>{g.time}</Text>
                </HStack>
                <Text modifiers={[font({ size: 11 }), foregroundStyle(SUB)]}>{g.spots}</Text>
              </VStack>
            </Link>
          ))
        )}
        <Spacer />
      </VStack>
    </HStack>
  )
}

// No `next: null` here: the native side rejects null ("Cannot cast null to non-optional 'Any'"), and this
// runs when the module loads, so on Dec 14 2026 it stopped every iPhone open of build 23.
const EMPTY: WidgetSnapshot = { nearby: [], nearbyCount: 0, findUrl: 'vteam:///' }

export default createWidget<WidgetSnapshot>('VTeamNextGame', NextGame, EMPTY)
