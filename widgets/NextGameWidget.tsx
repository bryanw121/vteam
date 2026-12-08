import { HStack, ProgressView, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui'
import {
  background, containerBackground, shapes, font, foregroundStyle, frame, lineLimit, minimumScaleFactor, padding, tint, widgetURL,
} from '@expo/ui/swift-ui/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import type { NextGameWidgetProps } from '../types/widget'
import { NEXT_GAME_WIDGET, WIDGET_EMPTY_PROPS } from '../constants/widget'

/**
 * The vteam home and lock screen widget (design: "Widget · option A", Dec 7 2026): your next game,
 * else what's on near you today. It draws only the strings the app worked out
 * (utils/widgetSnapshot.ts); nothing here reads the network.
 *
 * The function body runs in the widget's own JavaScript runtime (expo-widgets turns it into a
 * string at build time): no hooks, no imports at run time, no top-level constants. The names
 * imported above are globals there; the imports only give TypeScript their types.
 * `__tests__/widgetSnapshot.test.ts` checks every `props.` path read here exists in the props.
 */
export function NextGameWidget(props: NextGameWidgetProps, env: WidgetEnvironment) {
  'widget'
  // Colours are vteam's theme tokens (constants/theme.ts: text, subtext, primaryText, time,
  // timeInk, card, success, coverOpen, primary) written out, since the widget can't import them.
  const dark = env.colorScheme === 'dark'
  const ink = dark ? '#F4EEFF' : '#1E1033'
  const sub = dark ? '#C9BCE3' : '#6B5B85'
  const purpleText = dark ? '#C4B0FF' : '#6D28D9'
  const pillBg = dark ? '#2C1F4D' : '#EDE6FA'
  const pillInk = dark ? '#E4D9FF' : '#5B21B6'
  const card = dark ? '#1E1534' : '#FFFFFF'
  const green = dark ? '#6EE7A0' : '#166534'
  const cover = '#7C3AED'
  const family = env.widgetFamily ?? 'systemMedium'
  const game = props.hasGame ? props.game : null
  const nearby = props.nearby
  const url = game ? game.url : nearby.url

  if (family === 'accessoryCircular') {
    return (
      <VStack spacing={0} modifiers={[widgetURL(url), containerBackground('clear', 'widget')]}>
        <Text modifiers={[font({ size: 20, weight: 'bold' }), minimumScaleFactor(0.6), lineLimit(1)]}>{game ? game.countdown : props.app.slice(0, 1)}</Text>
        <Text modifiers={[font({ size: 10, weight: 'semibold' }), lineLimit(1)]}>{game ? 'to game' : props.app}</Text>
      </VStack>
    )
  }

  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(url), containerBackground('clear', 'widget')]}>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), lineLimit(1)]}>{game ? `${props.app} · ${game.when}` : props.app}</Text>
        <Text modifiers={[font({ size: 15, weight: 'bold' }), lineLimit(1)]}>{game ? game.title : nearby.headline}</Text>
        <Text modifiers={[font({ size: 13 }), lineLimit(1)]}>{game ? game.goingLabel : nearby.detail}</Text>
      </VStack>
    )
  }

  if (family === 'accessoryInline') {
    return (
      <Text modifiers={[widgetURL(url)]}>{game ? `${game.weekday} ${game.clock} ${game.meridiem} · ${game.title}` : nearby.headline}</Text>
    )
  }

  if (family === 'systemSmall') {
    if (!game) {
      return (
        <VStack alignment="leading" spacing={6} modifiers={[widgetURL(url), containerBackground(card, 'widget'), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(sub), lineLimit(2)]}>{props.label}</Text>
          <Text modifiers={[font({ size: 18, weight: 'heavy' }), foregroundStyle(ink), lineLimit(3), minimumScaleFactor(0.7)]}>{nearby.headline}</Text>
          <Spacer />
          <Text modifiers={[font({ size: 12 }), foregroundStyle(sub), lineLimit(2)]}>{nearby.detail}</Text>
        </VStack>
      )
    }
    return (
      <VStack alignment="leading" spacing={2} modifiers={[widgetURL(url), containerBackground(cover, 'widget'), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle('#FFFFFF')]}>{`${game.weekday} · ${game.soon}`}</Text>
        <Spacer />
        <HStack alignment="firstTextBaseline" spacing={3}>
          <Text modifiers={[font({ size: 34, weight: 'heavy' }), foregroundStyle('#FFFFFF'), minimumScaleFactor(0.6), lineLimit(1)]}>{game.clock}</Text>
          <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle('#FFFFFF')]}>{game.meridiem}</Text>
        </HStack>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle('#FFFFFF'), lineLimit(2)]}>{game.title}</Text>
        <Spacer />
        <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle('#FFFFFF'), padding({ horizontal: 8, vertical: 3 }), background('#1E103338', shapes.capsule())]}>{game.spotsLabel}</Text>
      </VStack>
    )
  }

  // systemMedium (and anything larger)
  if (!game) {
    return (
      <VStack alignment="leading" spacing={6} modifiers={[widgetURL(url), containerBackground(card, 'widget'), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(sub)]}>{props.label}</Text>
        <Text modifiers={[font({ size: 21, weight: 'heavy' }), foregroundStyle(ink), lineLimit(2)]}>{nearby.headline}</Text>
        <Text modifiers={[font({ size: 14 }), foregroundStyle(sub), lineLimit(2)]}>{nearby.detail}</Text>
        <Spacer />
        <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle('#FFFFFF'), padding({ horizontal: 14, vertical: 6 }), background('#7445F7', shapes.capsule())]}>See games</Text>
      </VStack>
    )
  }
  return (
    <VStack alignment="leading" spacing={8} modifiers={[widgetURL(url), containerBackground(card, 'widget'), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
      <HStack>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(sub), lineLimit(1)]}>{props.label}</Text>
        <Spacer />
        <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(purpleText)]}>{game.soon}</Text>
      </HStack>
      <Text modifiers={[font({ size: 20, weight: 'heavy' }), foregroundStyle(ink), lineLimit(2), minimumScaleFactor(0.8)]}>{game.title}</Text>
      <HStack spacing={8}>
        <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(pillInk), padding({ horizontal: 10, vertical: 3 }), background(pillBg, shapes.capsule())]}>{game.when}</Text>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(sub), lineLimit(1)]}>{game.surface ? `${game.surface} · ${game.place}` : game.place}</Text>
      </HStack>
      <Spacer />
      <HStack spacing={8}>
        <ZStack modifiers={[frame({ maxWidth: 10000 })]}>
          <ProgressView value={game.fill} modifiers={[tint(green)]} />
        </ZStack>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(green)]}>{game.goingLabel}</Text>
      </HStack>
    </VStack>
  )
}

/** Registered by name; the name and families are in app.json's expo-widgets entry. */
export const nextGameWidget = createWidget<NextGameWidgetProps>(NEXT_GAME_WIDGET, NextGameWidget, WIDGET_EMPTY_PROPS)
