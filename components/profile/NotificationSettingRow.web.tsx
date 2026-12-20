import React from 'react'
import { Pressable, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, useWrappingRow } from '../ui/Text'
import { shared, theme } from '../../constants'
import type { NotificationSettingRowProps } from '../../types'

const TRACK_W = 44
const TRACK_H = 26
const KNOB = 20

/**
 * The web side of NotificationSettingRow: the whole row is the switch (role="switch"), so a tap
 * anywhere on it toggles, and the target is the row (56 pt), not react-native-web's 40×20 switch,
 * which failed the 44-pt tap rule (Dec 6 2026, UI consistency `tap-target-44`). The track drawn on
 * the right is a picture of the state, the same purple-and-white as the native switch.
 */
export function NotificationSettingRow({ label, subtitle, value, disabled, onValueChange, testID, icon, iconColor = theme.colors.primaryText }: NotificationSettingRowProps) {
  // The switch drops under the words when big text leaves no room beside them (#605).
  const wraps = useWrappingRow(100, icon ? 40 + theme.spacing.md : 0)
  return (
    <Pressable
      style={[shared.settingRow, wraps.row, disabled ? { opacity: 0.5 } : null]}
      onPress={() => onValueChange(!value)}
      // Pressable sets aria-disabled from this; an aria-disabled of our own was dropped (#556).
      disabled={disabled}
      role="switch"
      aria-checked={value}
      aria-label={label}
      testID={testID}
    >
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, minWidth: 0 }, wraps.words]}>
        {icon ? (
          <View style={[shared.settingRowIcon, { backgroundColor: iconColor + '1F' }]}>
            <Ionicons name={icon} size={18} color={iconColor} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={shared.settingRowLabel}>{label}</Text>
          {subtitle ? <Text style={[shared.captionStrong, { marginTop: 2 }]}>{subtitle}</Text> : null}
        </View>
      </View>
      <View
        aria-hidden
        style={{
          marginLeft: 'auto', width: TRACK_W, height: TRACK_H, borderRadius: TRACK_H / 2, padding: (TRACK_H - KNOB) / 2,
          backgroundColor: value ? theme.colors.primary : theme.colors.border,
          alignItems: value ? 'flex-end' : 'flex-start',
        }}
      >
        <View style={{ width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: theme.colors.white }} />
      </View>
    </Pressable>
  )
}
