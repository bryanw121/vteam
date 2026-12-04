import React, { useEffect, useState } from 'react'
import * as AppleAuthentication from 'expo-apple-authentication'
import { View } from 'react-native'
import { shared } from '../../constants'
import { colorScheme } from '../../constants/theme'
import { Spinner } from '../ui/Spinner'
import type { AppleButtonProps } from '../../types'

/**
 * Sign in with Apple, on iPhone only (App Store guideline 4.8: an app that offers Google sign-in
 * must offer Apple's too, #491). Apple's own button, as its guidelines ask, the same height and
 * shape as the Google pill beside it. Other platforms render nothing (AppleButton.tsx).
 */
export function AppleButton({ loading, onPress }: AppleButtonProps) {
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    void AppleAuthentication.isAvailableAsync().then(setAvailable).catch(() => setAvailable(false))
  }, [])
  if (!available) return null
  if (loading) return <View style={shared.authApple}><Spinner size="small" label="Signing in with Apple" /></View>
  return (
    <AppleAuthentication.AppleAuthenticationButton
      testID="auth-apple"
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={colorScheme === 'dark'
        ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
        : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={26}
      style={shared.authApple}
      onPress={onPress}
    />
  )
}
