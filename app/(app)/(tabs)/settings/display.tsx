import { useCallback, useState } from 'react'
import { Platform, Pressable, ScrollView, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../../../../components/ui/Text'
import { TimePill } from '../../../../components/ui'
import { TextScalePreview, useTextScale } from '../../../../contexts/textScale'
import { TextSizeSlider, textSizeCaption } from '../../../../components/settings/TextSizeSlider'
import { useTabsShell } from '../../../../contexts/tabs'
import { shared, theme } from '../../../../constants'
import { APPEARANCE_OPTIONS } from '../../../../constants/colorScheme'
import { ANALYTICS_EVENTS } from '../../../../constants/analytics'
import { applyAppearance } from '../../../../lib/appearance'
import { readAppearancePref } from '../../../../lib/appearanceStore'
import { track } from '../../../../lib/analytics'
import type { AppearancePref, TextSizeId } from '../../../../types'
import { APP_NAME } from '../../../../constants/copy'

const OS_NOTE = Platform.select({
  ios: 'This adds to the text size in your iPhone settings.',
  android: 'This adds to the font size in your Android settings.',
  default: "This adds to your browser's font size setting.",
})

const APPEARANCE_ICONS: Record<AppearancePref, 'phone-portrait-outline' | 'sunny-outline' | 'moon-outline'> = {
  system: 'phone-portrait-outline',
  light: 'sunny-outline',
  dark: 'moon-outline',
}

const SYSTEM_NOTE = Platform.select({
  web: 'Match device follows your browser and computer settings.',
  default: 'Match device follows your phone\'s light or dark setting.',
})

/** Settings → Display: light or dark, and the text size setting (#43), with a live preview. */
export default function DisplaySettingsScreen() {
  const { size, setSize } = useTextScale()
  // While the finger is on the slider: the size the preview shows, before the app takes it.
  const [preview, setPreview] = useState<TextSizeId | null>(null)
  const pickSize = useCallback((next: TextSizeId) => { setPreview(null); setSize(next) }, [setSize])
  // The mobile tab bar floats over the bottom of the screen; keep the preview clear of it.
  const { tabBarHeight } = useTabsShell()
  const [appearance, setAppearance] = useState<AppearancePref>(() => readAppearancePref())
  // Native reads the choice at startup, so a new scheme waits for the next launch.
  const [waitsForLaunch, setWaitsForLaunch] = useState(false)

  const pickAppearance = (pref: AppearancePref) => {
    if (pref === appearance) return
    setAppearance(pref)
    const applied = applyAppearance(pref)
    track(ANALYTICS_EVENTS.appearanceChanged, { to: pref, applied })
    setWaitsForLaunch(applied === 'next-launch')
  }

  return (
    <View style={shared.screen}>
      <ScrollView contentContainerStyle={[shared.scrollContentSubpage, { paddingBottom: tabBarHeight + theme.spacing.xl }]}>
        <Text style={[shared.label, { marginBottom: theme.spacing.sm }]}>Appearance</Text>
        <View role="radiogroup" aria-label="Appearance" style={[shared.card, { padding: 0, gap: 0, overflow: 'hidden' }]}>
          {APPEARANCE_OPTIONS.map((opt, idx) => {
            const selected = opt.id === appearance
            return (
              <Pressable
                key={opt.id}
                onPress={() => pickAppearance(opt.id)}
                role="radio"
                aria-checked={selected}
                aria-label={opt.label}
                testID={`appearance-${opt.id}`}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  shared.settingsOptionRow,
                  idx < APPEARANCE_OPTIONS.length - 1 && shared.settingsOptionRowBorder,
                  (pressed || hovered) && { backgroundColor: theme.colors.background },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, flex: 1 }}>
                  <Ionicons name={APPEARANCE_ICONS[opt.id]} size={20} color={selected ? theme.colors.primaryText : theme.colors.subtext} />
                  <Text style={[shared.settingsOptionLabel, selected && { color: theme.colors.text, fontFamily: theme.fonts.bodySemiBold }]}>
                    {opt.label}
                  </Text>
                </View>
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={22}
                  color={selected ? theme.colors.primaryText : theme.colors.subtext}
                />
              </Pressable>
            )
          })}
        </View>
        <Text style={[shared.caption, { marginTop: theme.spacing.sm }]} testID="appearance-note">
          {waitsForLaunch ? `Your choice starts the next time you open ${APP_NAME}.` : SYSTEM_NOTE}
        </Text>

        <Text style={[shared.label, { marginTop: theme.spacing.lg, marginBottom: theme.spacing.sm }]}>Text size</Text>
        <View role="radiogroup" aria-label="Text size" style={shared.card}>
          <TextSizeSlider value={size} onPreview={setPreview} onChange={pickSize} />
          <Text style={[shared.caption, { textAlign: 'center' }]} testID="text-size-name">{textSizeCaption(preview ?? size)}</Text>
        </View>
        {/* #605: the preview sits under the slider (so growing text never pushes the slider from under the finger) and follows it; the app takes the size on release. */}
        <TextScalePreview size={preview ?? size}>
          <View testID="text-size-preview" style={[shared.card, { gap: theme.spacing.sm, marginTop: theme.spacing.md }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
              <TimePill label="6:30 PM" />
              <Text style={shared.caption}>Sat, Nov 1 · Roots Volleyball</Text>
            </View>
            <Text style={shared.subheading}>Saturday Sand Open Play</Text>
            <Text style={shared.body}>
              Two courts, all levels. Bring water; we rotate teams every 15 minutes.
            </Text>
            <View style={shared.settingsPreviewBubble}>
              <Text style={shared.settingsPreviewBubbleText}>Running 5 minutes late, save me a spot!</Text>
            </View>
            <Text style={shared.caption}>8 of 12 going</Text>
          </View>
        </TextScalePreview>
        <Text style={[shared.caption, { marginTop: theme.spacing.sm }]}>
          Changes text across the app on this device. {OS_NOTE}
        </Text>
      </ScrollView>
    </View>
  )
}
