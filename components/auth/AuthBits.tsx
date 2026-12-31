import { useContext } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Text } from '../ui/Text'
import { Spinner } from '../ui/Spinner'
import { GoogleLogo } from '../GoogleLogo'
import { shared, theme } from '../../constants'
import { NEEDS_CONNECTION_COPY } from '../../constants/copy'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import type { AuthCtaProps, GoogleButtonProps } from '../../types'
import { AuthButtonRef } from '../../contexts/authButton'
import { isBetaSite } from '../BetaSiteBadge'

/** The form's one big action: an ink pill ("Sign in", "Create account", "Send code"). Each one asks the server, so offline it waits (#556). */
export function AuthCta({ label, onPress, loading, disabled, testID }: AuthCtaProps) {
  const offline = useNeedsConnection()
  const buttonRef = useContext(AuthButtonRef)
  const inactive = !!(disabled || loading || offline)
  return (
    <TouchableOpacity
      ref={buttonRef}
      style={[shared.authCta, inactive && shared.buttonDisabled]}
      onPress={onPress}
      disabled={inactive}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: !!loading }}
    >
      {loading ? <Spinner color={theme.colors.background} label={label} /> : <Text style={shared.authCtaLabel}>{offline ? NEEDS_CONNECTION_COPY.action : label}</Text>}
    </TouchableOpacity>
  )
}

export function GoogleButton({ loading, onPress, disabled }: GoogleButtonProps) {
  const offline = useNeedsConnection()
  // The beta site has no Google sign-in (#542): friends there sign in with a username.
  if (isBetaSite()) return null
  return (
    <TouchableOpacity style={[shared.authGoogle, offline && shared.buttonDisabled]} onPress={onPress} disabled={disabled || loading || offline} accessibilityRole="button" testID="auth-google">
      {loading ? <Spinner size="small" color={theme.colors.subtext} /> : <GoogleLogo size={18} />}
      <Text style={shared.authGoogleLabel}>Continue with Google</Text>
    </TouchableOpacity>
  )
}

export function OrWithEmail() {
  if (isBetaSite()) return null
  return (
    <View style={shared.authOr}>
      <View style={shared.authOrLine} />
      <Text style={shared.authOrText}>or with email</Text>
      <View style={shared.authOrLine} />
    </View>
  )
}

/** A purple text link under the form ("Email me a sign-in code instead", "Back to sign in"). */
export function AuthLink({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  return (
    <TouchableOpacity style={shared.authTextLink} onPress={onPress} accessibilityRole="button" testID={testID}>
      <Text style={shared.authLinkText}>{label}</Text>
    </TouchableOpacity>
  )
}
