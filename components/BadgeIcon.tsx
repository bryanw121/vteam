import React from 'react'
import { View, Image } from 'react-native'
import { Text, useScaledFontSize } from './ui/Text'
import { LinearGradient } from 'expo-linear-gradient'
import Ionicons from '@expo/vector-icons/Ionicons'
import { badgeTierLabel, BADGE_CATEGORY_GRADIENTS, type BadgeDef } from '../constants/badges'
import { BADGE_ARTWORK } from '../constants/badgeArtwork'
import { theme } from '../constants/theme'
import { TITLE_TEXT_SCALE } from '../constants/textSize'
import { useBadgeArt } from '../hooks/useBadgeArt'

type Props = {
  def: BadgeDef
  /** Current earned tier (1–5); 0 or undefined = locked. */
  tier?: number
  size?: 'sm' | 'lg'
  showLabel?: boolean
  /** Slot number (1–3) shown as a pip top-right. */
  slotNumber?: number
}

// ─── Fixed dimensions ─────────────────────────────────────────────────────────
const FRAME: Record<'sm' | 'lg', number> = { sm: 58, lg: 96 }
const ICON:  Record<'sm' | 'lg', number> = { sm: 24, lg: 42 }
const GAP:   Record<'sm' | 'lg', number> = { sm: 9,  lg: 12 }
const LABEL_LINE = 14
/** Room for the longest word of a badge's name ("Tournament") at Default, so it never splits (#605). */
const LABEL_W = 64
const LABEL_H    = LABEL_LINE * 2

/** A labelled badge's width at the text size in use; the grids that draw them count on it. */
export const useBadgeLabelWidth = () => useScaledFontSize(LABEL_W, TITLE_TEXT_SCALE)

// ─── BadgeIcon ────────────────────────────────────────────────────────────────
export function BadgeIcon({ def, tier, size = 'sm', showLabel = false, slotNumber }: Props) {
  const earned   = (tier ?? 0) > 0
  const fs       = FRAME[size]
  const iconSize = ICON[size]
  const gap      = GAP[size]
  const labelWidth = useBadgeLabelWidth()
  const r        = fs / 2

  const [topColor, bottomColor] = BADGE_CATEGORY_GRADIENTS[def.type] ?? [theme.colors.subtext, theme.colors.subtextStrong]
  const label = earned ? badgeTierLabel(def, tier!) : def.tiers[0].label

  // Resolve the image: generated art for the earned tier (badge_art, #10), then the
  // bundled artwork (constants/badgeArtwork), then a definition URL, else the gradient icon.
  const art = useBadgeArt()
  const generatedUri = earned ? art[def.type]?.[tier!] : undefined
  const resolvedImageUri = (earned && def.tierImageUris?.[tier!]) || def.imageUri
  const bundledArtwork = BADGE_ARTWORK[def.type]?.[earned ? tier! : def.tiers[0].tier]
  const resolvedImageSource = generatedUri
    ? { uri: generatedUri }
    : bundledArtwork ?? (resolvedImageUri ? { uri: resolvedImageUri } : undefined)
  // The art sits on a round plate (theme.colors.badgePlate) so dark and light pieces both read
  // in either theme; the bundled PNGs share a padded canvas, so they fill the plate.
  const imageScale = generatedUri ? 1.2 : bundledArtwork ? 1.0 : def.tierImageUris ? 1.2 : 1.05

  return (
    <View style={{ alignItems: 'center', gap }}>

      {/* ── Icon area ── */}
      <View style={{ width: fs, height: fs, alignItems: 'center', justifyContent: 'center' }}>

        {resolvedImageSource ? (
          // Image badge: the artwork on a round plate, light in both themes.
          <View
            testID={`badge-plate-${def.type}`}
            style={{
              width: fs, height: fs, borderRadius: r,
              backgroundColor: theme.colors.badgePlate,
              borderWidth: 1, borderColor: theme.colors.badgePlateBorder,
              alignItems: 'center', justifyContent: 'center',
              opacity: earned ? 1 : 0.45,
            }}
          >
            <Image
              source={resolvedImageSource}
              testID={`badge-artwork-${def.type}`}
              accessibilityLabel={earned ? label : `${label} (locked)`}
              style={{ width: fs * imageScale, height: fs * imageScale, opacity: earned ? 1 : 0.5 }}
              resizeMode="contain"
            />
          </View>
        ) : (
          // Standard badge — gradient circle
          <View style={{ width: fs, height: fs, borderRadius: r, overflow: 'hidden', opacity: earned ? 1 : 0.35 }}>
            {earned ? (
              <LinearGradient
                colors={[topColor, bottomColor] as [string, string]}
                start={{ x: 0.15, y: 0 }}
                end={{ x: 0.85, y: 1 }}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
              >
                <View style={{
                  position: 'absolute', top: 0, left: 0, right: 0,
                  height: fs * 0.45,
                  backgroundColor: theme.colors.white + '2E',
                  borderTopLeftRadius: r, borderTopRightRadius: r,
                }} />
                <Ionicons name={def.icon as any} size={iconSize} color={theme.colors.white} />
              </LinearGradient>
            ) : (
              <View style={{ flex: 1, backgroundColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="lock-closed-outline" size={iconSize - 2} color={theme.colors.subtext} />
              </View>
            )}
          </View>
        )}

        {/* Slot number pip */}
        {slotNumber != null && earned && (
          <View style={{
            position: 'absolute', top: -2, right: -2,
            width: 19, height: 19, borderRadius: 10,
            backgroundColor: theme.colors.primary,
            alignItems: 'center', justifyContent: 'center',
            borderWidth: 2, borderColor: theme.colors.card,
          }}>
            <Text style={{ fontSize: theme.font.size.xs, fontWeight: '800', color: theme.colors.white, lineHeight: 13 }}>
              {slotNumber}
            </Text>
          </View>
        )}
      </View>


      {/* ── Label ── */}
      {showLabel && (
        <Text
          maxFontSizeMultiplier={TITLE_TEXT_SCALE}
          style={{
            minHeight: LABEL_H,
            fontSize: theme.font.size.xs,
            fontWeight: earned ? theme.font.weight.semibold : theme.font.weight.regular,
            color: earned ? theme.colors.text : theme.colors.subtext,
            textAlign: 'center',
            lineHeight: LABEL_LINE,
            width: labelWidth,
          }}
        >
          {label}
        </Text>
      )}
    </View>
  )
}
