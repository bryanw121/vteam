import React from 'react'
import { View } from 'react-native'
import { Text } from '../../ui/Text'
import { Button } from '../../Button'
import { shared, theme } from '../../../constants'
import { TOURNAMENT_EDIT_NOTE, tournamentSaveLabel } from '../../../constants/tournamentCopy'
import { TOURNAMENT_FORM_WORDS as W } from '../../../constants/tournamentFormErrors'
import type { TournamentSaveButtonsProps } from '../../../types'

/**
 * What the footer offers. Both steps can publish (or save an edit): how it plays is filled in
 * already, so nobody has to open step 2. Step 2 saves a draft instead of going on.
 */
export function SaveButtons({ saving, telling, onSaveDraft, onPublish, onSave, onNext }: TournamentSaveButtonsProps) {
  const editing = telling !== null
  const save = editing
    ? <Button label={tournamentSaveLabel(telling)} variant={onNext ? 'secondary' : 'primary'} onPress={onSave} loading={saving} needsConnection="label" style={{ flex: 1 }} testID="tournament-edit-save" />
    : <Button label={W.publish} variant={onNext ? 'secondary' : 'primary'} onPress={onPublish} loading={saving} needsConnection="label" style={{ flex: 1 }} testID="tournament-publish" />
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        {!onNext && !editing && <Button label={W.saveDraft} variant="secondary" onPress={onSaveDraft} disabled={saving} needsConnection="dim" style={{ flex: 1 }} testID="tournament-save-draft" />}
        {save}
        {onNext && <Button label={W.next} onPress={onNext} disabled={saving} style={{ flex: 1 }} testID="tournament-wizard-continue" />}
      </View>
      {editing && telling > 0 && !onNext && <Text style={[shared.caption, { textAlign: 'center' }]}>{TOURNAMENT_EDIT_NOTE}</Text>}
    </View>
  )
}
