import React, { useEffect, useState } from 'react'
import * as AppleAuthentication from 'expo-apple-authentication'
import { TouchableOpacity } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { shared } from '../../constants'
import { colorScheme } from '../../constants/theme'
import { Text } from '../ui/Text'
import { Spinner } from '../ui/Spinner'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import type { AppleButtonProps } from '../../types'

/**
 * Sign in with Apple, on iPhone only (App Store guideline 4.8: an app that offers Google sign-in
 * must offer Apple's too, #491). Drawn by us, not Apple's system button (Dec 12 2026: Apple's
 * scales its title with the button's height, so it read far larger than "Continue with Google").
 * Apple's guidelines allow a custom button that keeps the Apple logo, "Continue with Apple" and
 * Apple's colours (white on dark, black on light), with a title matching the app's other buttons:
 * here the Google pill's font, size, height and shape. Other platforms render nothing (AppleButton.tsx).
 */
export function AppleButton({ loading, onPress }: AppleButtonProps) {
  const offline = useNeedsConnection()
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    void AppleAuthentication.isAvailableAsync().then(setAvailable).catch(() => setAvailable(false))
  }, [])
  if (!available) return null
  const dark = colorScheme === 'dark'
  const fill = dark ? shared.authAppleWhite : shared.authAppleBlack
  const ink = dark ? shared.authAppleLabelOnWhite : shared.authAppleLabelOnBlack
  return (
    <TouchableOpacity
      style={[shared.authApple, fill, offline && shared.buttonDisabled]}
      onPress={onPress}
      disabled={loading || offline}
      accessibilityRole="button"
      accessibilityLabel="Continue with Apple"
      testID="auth-apple"
    >
      {loading
        ? <Spinner size="small" color={ink.color} label="Signing in with Apple" />
        : <Ionicons name="logo-apple" size={20} color={ink.color} />}
      <Text style={[shared.authGoogleLabel, ink]}>Continue with Apple</Text>
    </TouchableOpacity>
  )
}
