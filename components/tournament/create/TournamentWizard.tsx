import React, { useState } from 'react'
import { View, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native'
import { useRouter, Stack } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text } from '../../ui/Text'
import { BackButton, ConfirmDialog, FormHeader, ScreenHeader, ScreenState } from '../../ui'
import { useSession } from '../../../contexts/session'
import { shared, theme } from '../../../constants'
import { FORM_COPY } from '../../../constants/copy'
import { routes } from '../../../utils/routes'
import { toast } from '../../../lib/toast'
import { TOURNAMENT_STEP_LABELS } from '../../../utils/tournamentDraft'
import { useTournamentDraft } from '../../../hooks/tournament/useTournamentDraft'
import { useSaveTournament, useUpdateTournament } from '../../../hooks/tournament/useSaveTournament'
import { useTournamentEdit } from '../../../hooks/tournament/useTournamentEdit'
import { useFieldScroll } from '../../../hooks/useFieldScroll'
import { useLeaveForm } from '../../../hooks/useLeaveForm'
import { DISCARD_COPY } from '../../../constants/formErrors'
import { TOURNAMENT_FORM_COPY, tournamentSavedMessage } from '../../../constants/tournamentCopy'
import { StepIndicator } from './CreateBits'
import { BasicsStep } from './BasicsStep'
import { FormatStep } from './FormatStep'
import { RegistrationStep } from './RegistrationStep'
import { RulesStep } from './RulesStep'
import { PreviewStep } from './PreviewStep'
import type { TournamentFormField, TournamentFormProblem, TournamentSaveStatus, TournamentWizardProps } from '../../../types'
import { navigateBack } from '../../../lib/backNav'

/**
 * The tournament wizard (#325), for a new tournament or, with `editId`, the host
 * changing one (#402). The draft and its rules live in `useTournamentDraft` /
 * `utils/tournamentDraft`, each step is a section in `components/tournament/create`,
 * and saving is one `save_tournament` or `update_tournament` call.
 */
export function TournamentWizard({ editId = null }: TournamentWizardProps) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { userId } = useSession()
  const edit = useTournamentEdit(editId, userId)
  const wizard = useTournamentDraft(userId, edit.seed)
  const { draft, update, step, isLastStep, errors, clubs } = wizard
  const scroll = useFieldScroll<TournamentFormField>()
  const save = useSaveTournament()
  const saveEdit = useUpdateTournament(editId ?? '')
  const [newHostId, setNewHostId] = useState<string | null>(null)

  // On step 1, leaving; on a later one, Back (Android's too) is the step before.
  const { back: goBack, asking, keep, discard } = useLeaveForm({
    changed: wizard.changed || newHostId !== null,
    step: wizard.goBack,
    leave: () => navigateBack(router, editId ? routes.tournament(editId) : routes.app()),
  })

  /** Takes the organizer to what stops them; true when there is something. */
  function stopped(problem: TournamentFormProblem | null): boolean {
    if (problem) scroll.show(problem.field, problem.message)
    return !!problem
  }

  async function handleSave(status: TournamentSaveStatus) {
    if (stopped(wizard.checkAll())) return
    if (!userId) { toast.show({ title: 'Sign in required', message: 'Sign in to create a tournament.', variant: 'info' }); return }
    // A failed save toasts from the hook and leaves nothing written.
    const id = await save.mutate({ draft, status })
    if (id) router.replace(routes.tournament(id))
  }

  async function handleSaveEdit() {
    if (!editId) return
    if (stopped(wizard.checkAll())) return
    const told = await saveEdit.mutate({ id: editId, draft, newHostId })
    if (told === undefined) return
    toast.show({ message: tournamentSavedMessage(told), variant: 'success' })
    // Back to the tournament page the edit was opened from (it refetches); a replace would leave two copies of it.
    navigateBack(router, routes.tournament(editId))
  }

  if (editId && (edit.loading || edit.error || edit.notFound || edit.notHost)) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top }}>
        <Stack.Screen options={{ headerShown: false }} />
        <ScreenHeader title="Edit tournament" onBack={goBack} />
        <ScreenState
          loading={edit.loading}
          error={edit.error ? 'Could not load this tournament.' : edit.notFound ? 'This tournament is gone.' : edit.notHost ? 'Only the host can edit this tournament.' : null}
          ready={false}
          onRetry={edit.error ? edit.retry : undefined}
        >
          {null}
        </ScreenState>
      </View>
    )
  }

  const heading = (
    <FormHeader
      title={editId ? TOURNAMENT_FORM_COPY.editTitle : TOURNAMENT_FORM_COPY.createTitle}
      subtitle={FORM_COPY.step(step + 1, TOURNAMENT_STEP_LABELS.length, TOURNAMENT_STEP_LABELS[step])}
    />
  )

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Stack.Screen options={{ headerShown: false }} />

      {/* Back and the steps stay on top; the form's own title scrolls with the step, like the host form's (#708). */}
      <View style={{
        paddingTop: insets.top, paddingBottom: 4,
        borderBottomWidth: 1, borderBottomColor: theme.colors.border,
        backgroundColor: theme.colors.background,
      }}>
        <View style={shared.screenHeaderBack}>
          <BackButton onPress={goBack} testID="screen-header-back" />
        </View>
        <StepIndicator current={step} />
      </View>

      {step === 0 && (
        <BasicsStep
          draft={draft}
          update={update}
          heading={heading}
          errors={errors}
          scroll={scroll}
          clubs={clubs}
          clubsLoading={wizard.clubsLoading}
          clubsError={wizard.clubsError}
          onRetryClubs={wizard.retryClubs}
        />
      )}
      {step === 1 && <FormatStep draft={draft} update={update} heading={heading} />}
      {step === 2 && <RegistrationStep draft={draft} update={update} heading={heading} errors={errors} scroll={scroll} />}
      {step === 3 && <RulesStep draft={draft} update={update} heading={heading} />}
      {step === 4 && (
        <PreviewStep
          draft={draft}
          heading={heading}
          clubs={clubs}
          onSaveDraft={() => void handleSave('draft')}
          onPublish={() => void handleSave('published')}
          saving={save.isPending || saveEdit.isPending}
          edit={editId ? { players: edit.players, newHostId, setNewHostId, onSave: () => void handleSaveEdit() } : undefined}
        />
      )}

      {/* Bottom nav: hidden on the preview step (it has its own buttons) */}
      {!isLastStep && (
        <View style={{
          paddingHorizontal: 20, paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 16),
          borderTopWidth: 1, borderTopColor: theme.colors.border,
          backgroundColor: theme.colors.background,
          flexDirection: 'row', gap: 12,
        }}>
          <TouchableOpacity
            onPress={goBack}
            style={{ flex: 1, padding: 14, borderRadius: theme.radius.full, backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center' }}
          >
            <Text style={{ fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.lgs, color: theme.colors.text }}>Back</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => stopped(wizard.goNext())}
            testID="tournament-wizard-continue"
            style={{ flex: 2, padding: 14, borderRadius: theme.radius.full, backgroundColor: theme.colors.primary, alignItems: 'center' }}
          >
            <Text style={{ fontFamily: theme.fonts.displaySemiBold, fontSize: theme.font.size.lgs, color: theme.colors.onPrimary }}>Continue</Text>
          </TouchableOpacity>
        </View>
      )}
      <ConfirmDialog
        visible={asking}
        title={editId ? DISCARD_COPY.changes : DISCARD_COPY.tournament}
        confirmLabel={DISCARD_COPY.confirm}
        cancelLabel={DISCARD_COPY.keep}
        destructive
        onConfirm={discard}
        onCancel={keep}
        testIDPrefix="tournament-discard"
      />
    </KeyboardAvoidingView>
  )
}
