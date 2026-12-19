import React, { useRef, useState } from 'react'
import { View, ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { TextInput } from '../../../components/ui/Text'
import { toast } from '../../../lib/toast'
import { useRequireSignIn } from '../../../hooks/useRequireSignIn'
import { useRouter } from 'expo-router'
import { createClub } from '../../../hooks/club/api'
import { invalidate } from '../../../lib/query'
import { routes } from '../../../utils/routes'
import { Button } from '../../../components/Button'
import { BackButton, Chip, FormField, FormHeader } from '../../../components/ui'
import { MajorCityAutocomplete } from '../../../components/MajorCityAutocomplete'
import { ClubLocationField } from '../../../components/ClubLocationField'
import { useMajorCities } from '../../../hooks/useMajorCities'
import { useSession } from '../../../contexts/session'
import { shared, theme } from '../../../constants'
import { CLUB_FORM_COPY, FORM_COPY } from '../../../constants/copy'
import { clubLocationFromPicker, matchMajorCity } from '../../../utils/clubLocation'
import type { LocationValue, MajorCity, MembershipType } from '../../../types'
import { navigateBack } from '../../../lib/backNav'

export default function CreateClubScreen() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [majorCity, setMajorCity] = useState<MajorCity | null>(null)
  const [location, setLocation] = useState<LocationValue | null>(null)
  // The metro was filled in from the location (not picked by hand), so a new location may replace it.
  const [metroFromLocation, setMetroFromLocation] = useState(false)
  const cities = useMajorCities()
  const { userId } = useSession()
  const [membershipType, setMembershipType] = useState<MembershipType>('open')
  const [submitting, setSubmitting] = useState(false)
  // Shown under each field (#228: alerts here did nothing on the web).
  const [errors, setErrors] = useState<{ name?: string; metro?: string }>({})
  const nameRef = useRef<TextInput>(null)
  const requireSignIn = useRequireSignIn()
  const insets = useSafeAreaInsets()

  /** Picking a place pre-fills the metro when it's a curated city, unless the host already chose one. */
  function onLocationChange(next: LocationValue | null) {
    setLocation(next?.display ? next : null)
    if (majorCity && !metroFromLocation) return
    const match = next?.display ? matchMajorCity(next.address, cities.data ?? []) : null
    if (match) {
      setMajorCity(match)
      setMetroFromLocation(true)
    } else if (metroFromLocation) {
      setMajorCity(null)
      setMetroFromLocation(false)
    }
  }

  async function handleCreate() {
    const trimmedName = name.trim()
    const found = {
      name: trimmedName ? undefined : 'Enter a club name.',
      metro: majorCity ? undefined : 'Choose a city from the list so players can find your club.',
    }
    setErrors(found)
    if (found.name) { nameRef.current?.focus(); return }
    if (found.metro || !majorCity) return

    if (!userId) { requireSignIn(); return }
    setSubmitting(true)

    let id: string | null
    try {
      id = await createClub({
        name: trimmedName,
        description: description.trim() || null,
        membership_type: membershipType,
        created_by: userId,
        major_city_id: majorCity.id,
        ...clubLocationFromPicker(location),
      })
    } catch (error) {
      setSubmitting(false)
      toast.error("Couldn't create the club", error)
      return
    }

    setSubmitting(false)

    if (id) {
      // The Clubs tab caches its list; the new club (and your ownership) must show up there.
      invalidate('clubs')
      router.replace(routes.club(id))
    }
  }

  return (
    <View style={[shared.screen, { backgroundColor: theme.colors.background }]}>
      {/* The host form's frame (#708): Back, then the form's own title and one card per field. */}
      <View style={[shared.screenHeaderBack, { paddingTop: insets.top }]}>
        <BackButton onPress={() => navigateBack(router, routes.clubs())} testID="screen-header-back" />
      </View>
      <ScrollView
        style={shared.screen}
        contentContainerStyle={[shared.scrollContent, { paddingBottom: theme.spacing.xl * 2 }]}
        automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
      >
        <FormHeader title={CLUB_FORM_COPY.createTitle} subtitle={FORM_COPY.subtitle} />

        <FormField label="Club name" error={errors.name} errorTestID="club-name-error">
          <TextInput
            ref={nameRef}
            value={name}
            onChangeText={v => { setName(v); setErrors(e => ({ ...e, name: undefined })) }}
            placeholder="e.g. Eastside Volleyball"
            placeholderTextColor={theme.colors.subtext}
            autoCapitalize="words"
            accessibilityLabel="Club name"
            style={shared.formFieldInput}
            testID="club-name"
          />
        </FormField>

        <ClubLocationField value={location} onChange={onLocationChange} userId={userId} />

        <FormField label="Metro area" error={errors.metro} errorTestID="club-metro-error">
          <MajorCityAutocomplete
            bare
            value={majorCity}
            onChange={c => { setMajorCity(c); setMetroFromLocation(false); setErrors(e => ({ ...e, metro: undefined })) }}
          />
        </FormField>

        <FormField label="Description (optional)">
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="What makes this club different?"
            placeholderTextColor={theme.colors.subtext}
            multiline
            numberOfLines={4}
            accessibilityLabel="Description"
            style={[shared.formFieldInput, shared.formFieldInputMultiline]}
          />
        </FormField>

        <FormField label="Who can join" hint={CLUB_FORM_COPY.whoCanJoinHint}>
          <View role="radiogroup" aria-label="Who can join" style={shared.chipRowWrap}>
            {([
              { value: 'open' as const, label: 'Open' },
              { value: 'invite' as const, label: 'Invite only' },
            ]).map(opt => (
              <Chip
                key={opt.value}
                label={opt.label}
                active={membershipType === opt.value}
                onPress={() => setMembershipType(opt.value)}
                role="radio"
                testID={`club-membership-${opt.value}`}
              />
            ))}
          </View>
        </FormField>

        <Button label="Create club" needsConnection="label" testID="club-create-submit" onPress={() => void handleCreate()} loading={submitting} style={{ marginTop: theme.spacing.sm }} />
      </ScrollView>
    </View>
  )
}
