import { Text } from '../ui/Text'
import { shared } from '../../constants'
import { APP_NAME } from '../../constants/copy'

type Props = {
  /** What the person is agreeing by doing, e.g. "continuing or creating an account". */
  action: string
  onOpenTerms: () => void
  onOpenPrivacy: () => void
}

/**
 * Passive clickwrap under the sign-up / sign-in buttons: tapping the button is
 * the agreement. Worded like Claude's sign-in (Dec 12 2026): you agree to the Terms (a contract)
 * and acknowledge the Privacy Policy (a notice, not something you sign). Links open the policy pages; navigation is the caller's.
 */
export function AgreementLine({ action, onOpenTerms, onOpenPrivacy }: Props) {
  return (
    <Text style={shared.agreementLine} testID="agreement-line">
      By {action}, you agree to {APP_NAME}'s{' '}
      <Text style={shared.agreementLink} onPress={onOpenTerms} accessibilityRole="link" testID="agreement-terms">
        Terms
      </Text>{' '}
      and acknowledge its{' '}
      <Text style={shared.agreementLink} onPress={onOpenPrivacy} accessibilityRole="link" testID="agreement-privacy">
        Privacy Policy
      </Text>
      .
    </Text>
  )
}
