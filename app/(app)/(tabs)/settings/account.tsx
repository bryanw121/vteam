import { ScrollView, TouchableOpacity, View } from 'react-native'
import { Text, useWrappingRow } from '../../../../components/ui/Text'
import { RefreshControl } from '../../../../components/RefreshControl'
import { useCallback, useState } from 'react'
import { KeyboardSpace, Spinner } from '../../../../components/ui'
import { useSession } from '../../../../contexts/session'
import { useMyProfile } from '../../../../hooks/useMyProfile'
import { obfuscateEmail, sendPasswordReset } from '../../../../lib/passwordReset'
import { useNeedsConnection } from '../../../../hooks/useNeedsConnection'
import { NEEDS_CONNECTION_COPY } from '../../../../constants/copy'
import { shared, theme } from '../../../../constants'

export default function AccountSettingsScreen() {
  const [refreshing, setRefreshing] = useState(false)
  const { session } = useSession()
  const email = session?.user?.email ?? null
  const { profile, refetch } = useMyProfile()
  const offline = useNeedsConnection()
  // The link drops under the words when big text leaves no room beside them (#605).
  const wraps = useWrappingRow(100)
  const [resetState, setResetState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [resetError, setResetError] = useState<string | null>(null)

  async function handleEmailLink() {
    if (!email) return
    setResetError(null)
    setResetState('sending')
    const failure = await sendPasswordReset(email)
    if (failure) {
      setResetState('idle')
      setResetError("Couldn't send the email. Check your connection and try again.")
    } else {
      setResetState('sent')
    }
  }

  const handleRefresh = useCallback(() => {
    setRefreshing(true)
    void (async () => {
      try {
        await refetch({ force: true })
      } finally {
        setRefreshing(false)
      }
    })()
  }, [refetch])

  return (
    <KeyboardSpace>
      <ScrollView
        style={shared.screen}
        contentContainerStyle={[shared.scrollContentSubpage, { flexGrow: 1 }]}
        automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.colors.primary} />
        }
      >
        <View style={shared.card} testID="account-details">
          <View style={{ gap: 2 }}>
            <Text style={shared.captionStrong}>Username</Text>
            <Text style={shared.body} testID="account-username">{profile ? `@${profile.username}` : '…'}</Text>
          </View>
          <View style={shared.divider} />
          <View style={{ gap: 2 }}>
            <Text style={shared.captionStrong}>Email</Text>
            <Text style={shared.body}>{email ? obfuscateEmail(email) : '—'}</Text>
          </View>
          <View style={shared.divider} />
          <View style={[{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }, wraps.row]}>
            <View style={[{ gap: 2 }, wraps.words]}>
              <Text style={shared.captionStrong}>Password</Text>
              <Text style={shared.body}>
                {resetState === 'sent' ? 'Check your email for the link' : 'Set a new one by email'}
              </Text>
            </View>
            {email && resetState !== 'sent' && (
              <TouchableOpacity
                onPress={() => void handleEmailLink()}
                disabled={resetState === 'sending' || offline}
                accessibilityRole="button"
                accessibilityLabel="Email me a password reset link"
                style={{ minHeight: 44, minWidth: 44, marginLeft: 'auto', justifyContent: 'center', paddingHorizontal: theme.spacing.sm }}
                testID="account-password-email-link"
              >
                {resetState === 'sending'
                  ? <Spinner size="small" label="Sending" />
                  : <Text style={[shared.authLinkText, { color: theme.colors.primaryText }, offline && shared.buttonDisabled]}>{offline ? NEEDS_CONNECTION_COPY.action : 'Email link'}</Text>}
              </TouchableOpacity>
            )}
          </View>
          {resetError && <Text style={[shared.errorText, { marginTop: theme.spacing.sm }]}>{resetError}</Text>}
        </View>

      </ScrollView>
    </KeyboardSpace>
  )
}
