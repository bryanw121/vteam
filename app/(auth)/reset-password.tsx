import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { Text, TextInput } from '../../components/ui/Text'
import { useRouter } from 'expo-router'
import { recoveryLinkAtStart, setNewPassword, watchRecoverySession } from '../../hooks/accounts/api'
import { sendPasswordReset } from '../../lib/passwordReset'
import { Sentry } from '../../lib/sentry'
import { Input } from '../../components/Input'
import { Spinner } from '../../components/ui'
import { shared } from '../../constants'
import { AuthScreen } from '../../components/auth/AuthScreen'
import { AuthCta, AuthLink } from '../../components/auth/AuthBits'
import { routes } from '../../utils/routes'
import { openTab } from '../../lib/openTab'

/** How long to wait for a reset link to sign in before calling it expired (#223). */
const VERIFY_TIMEOUT_MS = 10_000

type Stage = 'verifying' | 'form' | 'expired' | 'done'

/**
 * Where reset emails land (#223). A good link signs in (the client reads the
 * tokens from the URL) and shows the new-password form; an expired or used one,
 * or a link that never signs in within 10 s, shows the expired state with a
 * resend. Setting the password signs out every other device.
 */
export default function ResetPassword() {
  const router = useRouter()
  const confirmRef = useRef<TextInput>(null)

  const [stage, setStage] = useState<Stage>(recoveryLinkAtStart === 'expired' ? 'expired' : 'verifying')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [email, setEmail] = useState('')
  const [resendSent, setResendSent] = useState(false)
  const [resendError, setResendError] = useState<string | null>(null)
  const [resending, setResending] = useState(false)

  useEffect(() => {
    if (stage !== 'verifying') return
    const toForm = () => setStage(s => (s === 'verifying' ? 'form' : s))
    const stop = watchRecoverySession(toForm)
    const timer = setTimeout(() => setStage(s => (s === 'verifying' ? 'expired' : s)), VERIFY_TIMEOUT_MS)
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [stage])

  async function handleReset() {
    setError(null)
    if (!password) { setError('Enter a new password'); return }
    if (password.length < 6) { setError('Password must be at least 6 characters'); return }
    if (password !== confirm) { setError('Passwords do not match'); return }

    setLoading(true)
    try {
      await setNewPassword(password)
      setStage('done')
      setTimeout(() => openTab(router, routes.app(), 'replace'), 2000)
    } catch (e: unknown) {
      Sentry.captureException(e)
      setError('Could not reset password. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function handleResend() {
    if (!email.trim()) { setResendError('Enter your email address'); return }
    setResendError(null)
    setResending(true)
    try {
      const failure = await sendPasswordReset(email)
      if (failure) setResendError(failure)
      else setResendSent(true)
    } finally {
      setResending(false)
    }
  }

  const backToSignIn = <AuthLink label="Back to sign in" onPress={() => router.replace(routes.login())} />
  const copy = {
    done: { heading: 'Password updated', sub: "You're signed out on your other devices. Taking you back to the app…" },
    verifying: { heading: 'Checking your link', sub: 'One moment.' },
    expired: { heading: 'This link has expired', sub: "Reset links work once and expire. Enter your email and we'll send a new one." },
    form: { heading: 'Set a new password', sub: 'At least 6 characters. Your other devices get signed out.' },
  }[stage]

  return (
    <AuthScreen heading={copy.heading} sub={copy.sub}>
      {stage === 'done' ? null : stage === 'verifying' ? (
        <>
          <Spinner label="Checking your reset link" />
          {backToSignIn}
        </>
      ) : stage === 'expired' ? (
        <View testID="reset-expired" style={shared.authStack}>
          {resendSent ? (
            <Text style={shared.authNote} testID="reset-resent">
              If that email has an account, a new link is on its way.
            </Text>
          ) : (
            <>
              <Input
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                returnKeyType="send"
                onSubmitEditing={() => void handleResend()}
                error={resendError ?? undefined}
                testID="reset-resend-email"
                containerStyle={shared.authField}
              />
              <AuthCta label="Email a new link" onPress={() => void handleResend()} loading={resending} disabled={!email.trim()} />
            </>
          )}
          {backToSignIn}
        </View>
      ) : (
        <>
          <Input
            label="New password"
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
            autoCapitalize="none"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => confirmRef.current?.focus()}
            containerStyle={shared.authField}
          />
          <Input
            ref={confirmRef}
            label="Confirm password"
            value={confirm}
            onChangeText={setConfirm}
            placeholder="••••••••"
            secureTextEntry
            autoCapitalize="none"
            returnKeyType="go"
            onSubmitEditing={handleReset}
            containerStyle={shared.authField}
          />
          {error && <Text style={shared.authError}>{error}</Text>}
          <AuthCta label="Update password" onPress={handleReset} loading={loading} disabled={!password || !confirm} />
          {backToSignIn}
        </>
      )}
    </AuthScreen>
  )
}
