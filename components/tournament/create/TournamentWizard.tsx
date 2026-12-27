import React, { useState } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import { useRouter, Stack } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BackButton, ConfirmDialog, FormHeader, KeyboardSpace, ScreenHeader, ScreenState } from '../../ui'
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
import { useFieldInView, useKeyboardUp } from '../../../hooks/useKeyboardSpace'
import { useLeaveForm } from '../../../hooks/useLeaveForm'
import { DISCARD_COPY } from '../../../constants/formCopy'
import { TOURNAMENT_FORM_COPY, tournamentSavedMessage } from '../../../constants/tournamentCopy'
import { useHostRecent } from '../../../hooks/host/useHostRecent'
import { hostStyles as host } from '../../host/hostStyles'
import { BasicsStep } from './BasicsStep'
import { PlaysStep } from './PlaysStep'
import { SaveButtons } from './SaveButtons'
import type { LocationValue, TournamentDraft, TournamentFormField, TournamentFormProblem, TournamentSaveStatus, TournamentWizardProps } from '../../../types'
import { navigateBack } from '../../../lib/backNav'

/** Room for both steps side by side. */
const WIDE = 1080
const NO_VENUES: readonly LocationValue[] = []

/**
 * The tournament form (#325; two steps since Dec 22 2026, one page on a wide window), for a new tournament or, with `editId`, the host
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
  const { draft, update, step, errors, clubs } = wizard
  const scroll = useFieldScroll<TournamentFormField>()
  const { scrollProps } = useFieldInView(scroll.scrollRef)
  const keyboardUp = useKeyboardUp()
  const save = useSaveTournament()
  const saveEdit = useUpdateTournament(editId ?? '')
  const recent = useHostRecent(userId)
  const wide = useWindowDimensions().width >= WIDE
  const toTop = () => scroll.scrollRef.current?.scrollTo({ y: 0, animated: false })
  const [newHostId, setNewHostId] = useState<string | null>(null)

  // On step 1 (or both at once), leaving; on step 2, Back (Android's too) is the step before.
  const { back: goBack, asking, keep, discard } = useLeaveForm({
    changed: wizard.changed || newHostId !== null,
    step: () => { if (wide || !wizard.goBack()) return false; toTop(); return true },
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

  const basics = wide || step === 0
  const plays = wide || step === 1
  /** Side by side, the step follows what was changed last: narrowing the window then keeps that on screen. */
  const updateIn = (at: number) => (patch: Partial<TournamentDraft>) => { update(patch); if (step !== at) wizard.setStep(at) }
  const buttons = (
    <SaveButtons
      saving={save.isPending || saveEdit.isPending}
      telling={editId ? edit.players.length : null}
      onSaveDraft={() => void handleSave('draft')}
      onPublish={() => void handleSave('published')}
      onSave={() => void handleSaveEdit()}
      onNext={wide || step === 1 ? undefined : () => { if (!stopped(wizard.goNext())) toTop() }}
    />
  )

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardSpace footer>
        <View style={{ paddingTop: insets.top, backgroundColor: theme.colors.background }}>
          <View style={shared.screenHeaderBack}>
            <BackButton onPress={goBack} testID="screen-header-back" />
          </View>
        </View>
        <ScrollView
          {...scrollProps}
          style={shared.screen}
          contentContainerStyle={[shared.scrollContent, { paddingTop: theme.spacing.xs }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[host.page, wide && host.pageWide]}>
            <View style={[host.column, wide && host.columnWide]}>
              <FormHeader
                title={editId ? TOURNAMENT_FORM_COPY.editTitle : TOURNAMENT_FORM_COPY.createTitle}
                subtitle={wide ? undefined : FORM_COPY.step(step + 1, TOURNAMENT_STEP_LABELS.length, TOURNAMENT_STEP_LABELS[step])}
              />
              {basics && (
                <BasicsStep
                  draft={draft}
                  update={updateIn(0)}
                  errors={errors}
                  scroll={scroll}
                  userId={userId}
                  recentVenues={recent.data?.venues ?? NO_VENUES}
                  clubs={clubs}
                  clubsLoading={wizard.clubsLoading}
                  clubsError={wizard.clubsError}
                  onRetryClubs={wizard.retryClubs}
                />
              )}
            </View>
            {plays && (
              <View style={wide ? { width: 400, paddingTop: 56 } : host.column}>
                <PlaysStep draft={draft} update={updateIn(1)} errors={errors} scroll={scroll} edit={editId ? { players: edit.players, newHostId, setNewHostId } : undefined} />
                {wide && buttons}
              </View>
            )}
          </View>
        </ScrollView>
        {!wide && (
          <View style={[host.footer, { paddingBottom: keyboardUp ? 12 : Math.max(insets.bottom, 12) }]} testID="tournament-footer">
            <View style={host.footerInner}>{buttons}</View>
          </View>
        )}
      </KeyboardSpace>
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
    </>
  )
}
