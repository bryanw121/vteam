import { useRouter } from 'expo-router'
import { LegalScreen } from '../components/legal/LegalScreen'
import { TERMS_MARKDOWN } from '../constants/legal'
import { routes } from '../utils/routes'
import { navigateBack } from '../lib/backNav'

/** Public: guests, store reviewers and the sign-up form link here. */
export default function TermsScreen() {
  const router = useRouter()
  return (
    <LegalScreen
      title="Terms"
      markdown={TERMS_MARKDOWN}
      onBack={() => (navigateBack(router, routes.events()))}
    />
  )
}
