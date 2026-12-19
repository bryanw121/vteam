import { View } from 'react-native'
import { TextInput } from '../ui/Text'
import { FormField, FormHeader } from '../ui/FormField'
import { Button } from '../Button'
import { MajorCityAutocomplete } from '../MajorCityAutocomplete'
import { ClubLocationField } from '../ClubLocationField'
import { shared, theme } from '../../constants'
import { CLUB_FORM_COPY } from '../../constants/copy'
import type { ClubEditFormProps } from '../../types'

/**
 * The owner's edit form: name, description, home court and metro, with errors under the fields.
 * The host form's look (#708): its title style, then one FormField card per field.
 */
export function ClubEditForm({ form, errors, saving, userId, nameRef, onChange, onSave }: ClubEditFormProps) {
  return (
    <View style={{ marginBottom: theme.spacing.md }}>
      <FormHeader title={CLUB_FORM_COPY.editTitle} testID="club-edit-title" />
      <FormField label="Name" error={errors.name}>
        <TextInput
          ref={nameRef}
          value={form.name}
          onChangeText={name => onChange({ name })}
          style={shared.formFieldInput}
          placeholder="Club name"
          placeholderTextColor={theme.colors.subtext}
          accessibilityLabel="Club name"
          testID="club-edit-name"
        />
      </FormField>
      <FormField label="Description">
        <TextInput
          value={form.description}
          onChangeText={description => onChange({ description })}
          style={[shared.formFieldInput, shared.formFieldInputMultiline]}
          placeholder="What is this club about?"
          placeholderTextColor={theme.colors.subtext}
          accessibilityLabel="Description"
          multiline
          numberOfLines={4}
        />
      </FormField>
      <ClubLocationField value={form.location} onChange={location => onChange({ location })} userId={userId} />
      <FormField label="Metro area" error={errors.metro}>
        <MajorCityAutocomplete bare value={form.majorCity} onChange={majorCity => onChange({ majorCity })} />
      </FormField>
      <Button label="Save changes" onPress={onSave} loading={saving} disabled={saving} needsConnection="label" style={{ marginTop: theme.spacing.sm }} testID="club-edit-save" />
    </View>
  )
}
