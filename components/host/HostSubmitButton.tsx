import React from 'react'
import { TouchableOpacity } from 'react-native'
import { Text } from '../ui/Text'
import { Spinner } from '../ui/Spinner'
import { theme } from '../../constants'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import { NEEDS_CONNECTION_COPY } from '../../constants/copy'
import type { HostSubmitButtonProps } from '../../types'

/** Publish / Save changes at the bottom of the host form. Greyed while it can't save; a spinner while saving; offline it waits and what was filled in stays (#556). */
export function HostSubmitButton({ disabled: cantSave, busy, label, onPress }: HostSubmitButtonProps) {
  const offline = useNeedsConnection()
  const disabled = cantSave || offline
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || busy}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityHint={offline ? NEEDS_CONNECTION_COPY.hint : undefined}
      testID={offline ? 'host-needs-connection' : 'host-submit'}
      style={{
        marginTop: 8,
        padding: 15, borderRadius: theme.radius.full,
        backgroundColor: disabled ? theme.colors.border : theme.colors.text,
        alignItems: 'center',
      }}
    >
      {busy
        ? <Spinner color={theme.colors.background} />
        : <Text style={{ fontFamily: theme.fonts.display, fontWeight: '700', fontSize: theme.font.size.lgs, letterSpacing: 0.2, color: offline ? theme.colors.subtextStrong : theme.colors.background }}>
            {offline ? NEEDS_CONNECTION_COPY.action : label}
          </Text>
      }
    </TouchableOpacity>
  )
}
