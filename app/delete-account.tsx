import { useRouter } from 'expo-router'
import { LegalScreen } from '../components/legal/LegalScreen'
import { DELETE_ACCOUNT_MARKDOWN } from '../constants/legal'
import { routes } from '../utils/routes'
import { navigateBack } from '../lib/backNav'

/** Public: the account-deletion URL for Google Play's listing. Explains in-app and email deletion. */
export default function DeleteAccountInfoScreen() {
  const router = useRouter()
  return (
    <LegalScreen
      title="Delete account"
      markdown={DELETE_ACCOUNT_MARKDOWN}
      onBack={() => (navigateBack(router, routes.events()))}
    />
  )
}
