import { ScrollView, TouchableOpacity, View, useWindowDimensions } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text } from '../ui/Text'
import { KeyboardSpace } from '../ui/KeyboardSpace'
import { BackButton } from '../ui/BackButton'
import { AuthButtonRef } from '../../contexts/authButton'
import { useFormInView } from '../../hooks/useKeyboardSpace'
import { VteamMark } from '../brand/VteamMark'
import { shared, theme } from '../../constants'
import { routes, toRoute } from '../../utils/routes'
import { openTab } from '../../lib/openTab'
import { takeGuestReturnPath } from '../../utils/authGate'
import type { AuthScreenProps, AuthTab } from '../../types'
import { APP_NAME } from '../../constants/copy'
import { SHOW_BETA_TAG } from '../../utils/betaTag'

/** Wide enough for the purple panel (480) beside the form (400). */
const PANEL_MIN_WIDTH = 1000

/** Room for a field's label above the field when the keyboard scrolls the form. */
const LABEL_ROOM = 44

/**
 * The frame of every sign-in screen (Nov 2026 redesign): the app's own page,
 * not a gradient, so stepping in from a tab doesn't flash a different world.
 * Phones: Back (keep browsing) top-left, the mark, a heading and the form.
 * Wide web: a purple panel beside the form, and "Keep browsing" under it.
 */
export function AuthScreen({ heading, sub, tab, children }: AuthScreenProps) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const wide = width >= PANEL_MIN_WIDTH
  const { scrollProps, formRef, onFormLayout, buttonRef } = useFormInView(insets.top + LABEL_ROOM)
  const keepBrowsing = () => openTab(router, toRoute(takeGuestReturnPath()), 'replace')

  const form = (
    <View ref={formRef} onLayout={onFormLayout} style={wide ? shared.authFormWide : shared.authForm}>
      <View style={wide ? shared.authIntroWide : shared.authIntro}>
        {!wide && (
          <View style={shared.authBrandRow}>
            <VteamMark size={56} />
            <BetaTag />
          </View>
        )}
        <Text style={wide ? shared.authHeadingWide : shared.authHeading} accessibilityRole="header">{heading}</Text>
        <Text style={wide ? shared.authSubWide : shared.authSub}>{sub}</Text>
      </View>
      {tab && <AuthTabs tab={tab} />}
      <AuthButtonRef.Provider value={buttonRef ?? null}>{children}</AuthButtonRef.Provider>
      {wide && (
        <TouchableOpacity style={shared.authKeepBrowsing} onPress={keepBrowsing} testID="continue-as-guest" accessibilityRole="button">
          <Text style={shared.authLinkSubtle}>Keep browsing without an account</Text>
        </TouchableOpacity>
      )}
    </View>
  )

  return (
    <KeyboardSpace>
      <ScrollView
        {...scrollProps}
        style={shared.authPage}
        contentContainerStyle={[wide ? shared.authPageWide : shared.authPageNarrow, { paddingTop: insets.top + theme.spacing.md, paddingBottom: insets.bottom + theme.spacing.xl }]}
        automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
      >
        {!wide && (
          // Back, not ✕ (Dec 4 2026): this is a page you stepped into, so it reads as going back
          // to where you were. It still returns to the page that asked you to sign in.
          <View style={shared.authBack}>
            <BackButton variant="pill" label="Back" onPress={keepBrowsing} testID="continue-as-guest" />
          </View>
        )}
        {wide ? (
          <View style={shared.authWideRow}>
            <AuthPanel />
            {form}
          </View>
        ) : form}
      </ScrollView>
    </KeyboardSpace>
  )
}

/** Sign in | Sign up. Each is its own route (/login, /register), so links and Back keep working. */
function AuthTabs({ tab }: { tab: AuthTab }) {
  const router = useRouter()
  const options: { key: AuthTab; label: string }[] = [
    { key: 'login', label: 'Sign in' },
    { key: 'register', label: 'Sign up' },
  ]
  return (
    <View style={shared.authTabs} role="tablist">
      {options.map(option => {
        const active = option.key === tab
        return (
          <TouchableOpacity
            key={option.key}
            role="tab"
            accessibilityState={{ selected: active }}
            style={[shared.authTab, active && shared.authTabActive]}
            onPress={() => { if (!active) router.replace(option.key === 'login' ? routes.login() : routes.register()) }}
            testID={`auth-mode-${option.key}`}
          >
            <Text style={[shared.authTabText, active && shared.authTabTextActive]}>{option.label}</Text>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

/** Wide web only: what vteam is, on the brand purple. */
function AuthPanel() {
  return (
    <View style={shared.authPanel}>
      <View pointerEvents="none" style={shared.authPanelRing} />
      <View pointerEvents="none" style={shared.authPanelDot} />
      <View style={shared.authPanelBrand}>
        <VteamMark size={48} inverted />
        <Text style={shared.authPanelWordmark}>{APP_NAME}</Text>
        <BetaTag onPurple />
      </View>
      <View>
        <Text style={shared.authPanelTitle}>Volleyball near you, in one place.</Text>
        <Text style={shared.authPanelBody}>Open play, tournaments and leagues. Save your spot, give cheers, earn points.</Text>
      </View>
    </View>
  )
}

/** The BETA tag that sits beside the vteam name everywhere (loading screen, sidebar). */
function BetaTag({ onPurple = false }: { onPurple?: boolean }) {
  if (!SHOW_BETA_TAG) return null
  return (
    <View style={onPurple ? shared.authBetaOnPurple : shared.authBeta}>
      <Text style={onPurple ? shared.authBetaTextOnPurple : shared.authBetaText} maxFontSizeMultiplier={1.3}>BETA</Text>
    </View>
  )
}
