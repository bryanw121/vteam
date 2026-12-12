import React, { useEffect, useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Text } from '../../components/ui/Text'
import { RefreshControl } from '../../components/RefreshControl'
import { useLocalSearchParams, useRouter, Stack } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { Sentry } from '../../lib/sentry'
import { invalidate, queryKey } from '../../lib/query'
import { toast } from '../../lib/toast'
import { HostFormSkeleton } from '../../components/host/HostFormSkeleton'
import { TemplatesView } from '../../components/host/TemplatesView'
import { TypeSection } from '../../components/host/TypeSection'
import { BasicsSection } from '../../components/host/BasicsSection'
import { PlayersSection, SkillLevelSection } from '../../components/host/PlayersSection'
import { DescriptionSection, PriceSection, SurfaceSection } from '../../components/host/DetailsSection'
import { MoreOptionsSection } from '../../components/host/MoreOptionsSection'
import { BringItemsSection } from '../../components/host/BringItemsSection'
import { ApprovalSection } from '../../components/host/ApprovalSection'
import { RepeatSection } from '../../components/host/RepeatSection'
import { ClubSection } from '../../components/host/ClubSection'
import { PollVotersSection } from '../../components/host/PollVotersSection'
import { SaveTemplateSection } from '../../components/host/SaveTemplateSection'
import { HostSubmitButton } from '../../components/host/HostSubmitButton'
import { ScreenState } from '../../components/ui'
import { BackButton } from '../../components/ui'
import { shared, theme, GENERIC_ERROR_MESSAGE, HOST_SAVE_FAILED_MESSAGE } from '../../constants'
import { routes } from '../../utils/routes'
import { useSession } from '../../contexts/session'
import { useHostContext } from '../../hooks/host/useHostContext'
import { useHostForm } from '../../hooks/host/useHostForm'
import { useHostBringList } from '../../hooks/host/useHostBringList'
import { useSaveEvent } from '../../hooks/host/useSaveEvent'
import { useHostPayLink } from '../../hooks/host/useHostPayLink'
import { usePollVoters } from '../../hooks/host/usePollVoters'
import { linkPollEvent } from '../../hooks/host/api'
import { pollGameTitle } from '../../utils/clubPoll'
import { POLL_GAME_COPY } from '../../constants/copy'
import { PAY_FORM_COPY } from '../../constants/payHostCopy'
import { eventDates, formWithTemplate, moreOptionsChanged, moreOptionsSummary, titleForSave } from '../../utils/hostForm'
import { draftsFromTemplate, templateBringItems } from '../../utils/bringList'
import { defaultRecurrenceEndDate } from '../../utils/recurrence'
import type { HostSaveOutcome, UserEventTemplate } from '../../types'
import { navigateBack } from '../../lib/backNav'

/**
 * Create or edit an event (#188): composition only. The form's state and edit
 * loading are in useHostForm, its reads in useHostContext, What to bring in
 * useHostBringList, the save (one save_event transaction) in useSaveEvent,
 * the pure rules in utils/hostForm and each card in components/host.
 */
export default function HostEventScreen() {
  const router = useRouter()
  function goBack() {
    navigateBack(router, routes.app())
  }
  const {
    mode: modeParam, edit: editParam, maxAttendees, location, surface, clubId: clubIdParam, date, title, pollId: pollIdParam, pollOptionId: pollOptionParam,
  } = useLocalSearchParams<{
    mode?: string; edit?: string; maxAttendees?: string; location?: string; surface?: string
    clubId?: string; date?: string; title?: string; pollId?: string; pollOptionId?: string
  }>()
  const editId = typeof editParam === 'string' && editParam ? editParam : null
  const isEdit = !!editId
  const clubFromLink = typeof clubIdParam === 'string' && clubIdParam ? clubIdParam : null
  const { userId, loading: sessionLoading } = useSession()

  const [view, setView] = useState<'form' | 'templates'>(modeParam === 'templates' ? 'templates' : 'form')
  // A club poll's winning time (#175) or Book a court opens Host with fields filled in (formFromParams).
  const {
    seed, form, setForm, setField, recurrence, setRecurrence, selectedTagIds, setSelectedTagIds, toggleTag,
    selectedClubId, setSelectedClubId, editState, loadEdit, reloadEdit, reset,
  } = useHostForm({ editId, params: { maxAttendees, location, surface, date, title }, clubIdParam: clubFromLink, userId, sessionLoading })
  const bring = useHostBringList(editId, userId)
  const { tags: availableTags, tagsLoading, ownedClubs, recentVenues, templatesQuery, refetchAll } = useHostContext(userId, view === 'templates')
  const saveMutation = useSaveEvent()
  // How players pay (#448): Free, a product on the host's Squarespace store, or Venmo.
  const pay = useHostPayLink(editId ?? null, text => setField('priceText', text), form.priceText)

  const [loading, setLoading] = useState(false)
  const [saveAsTemplate, setSaveAsTemplate] = useState(false)
  const [templateName, setTemplateName] = useState('')
  const [hostPullRefreshing, setHostPullRefreshing] = useState(false)
  /** More options: null follows the form (open when anything inside is set), then the host's tap decides. */
  const [moreOpened, setMoreOpened] = useState<boolean | null>(null)
  /** The poll this new event answers; cleared once linked (or if the club changes). */
  const pollIdRef = useRef(!isEdit && typeof pollIdParam === 'string' && pollIdParam ? pollIdParam : null)
  // The poll's winning time (#673): its voters hear first once the game is posted.
  const pollOptionId = !isEdit && pollIdRef.current && typeof pollOptionParam === 'string' && pollOptionParam ? pollOptionParam : null
  const pollVoters = usePollVoters(pollOptionId, userId)
  const [tellVoters, setTellVoters] = useState(true)
  const fromPoll = !!pollIdRef.current && !!selectedClubId && selectedClubId === clubFromLink
  // Named after the club and day ("Eastside Sand Social: Sat sand"), and kept in step with the
  // surface until the host types their own title.
  const pollClubName = fromPoll ? ownedClubs.find(c => c.id === selectedClubId)?.name ?? null : null
  const autoTitleRef = useRef<string | null>(null)
  useEffect(() => {
    if (!pollClubName) return
    if (form.title && form.title !== autoTitleRef.current) return
    const next = pollGameTitle(pollClubName, typeof date === 'string' ? date : null, form.surface)
    if (next === form.title) return
    autoTitleRef.current = next
    setField('title', next)
  }, [pollClubName, date, form.surface, form.title, setField])

  // A blank title saves as the game type's name ("Open Play"), so a host can publish with just the basics.
  const typeName = availableTags.find(t => t.category === 'event_type' && selectedTagIds.includes(t.id))?.name ?? null
  const saveForm = { ...form, title: titleForSave(form.title, typeName) }
  const moreOptions = {
    surface: form.surface,
    skillNames: availableTags.filter(t => t.category !== 'event_type' && selectedTagIds.includes(t.id)).map(t => t.name),
    description: form.description,
    bringCount: bring.drafts.length,
    requiresApproval: form.requiresApproval,
    repeatCount: isEdit ? null : (recurrence.enabled ? eventDates(form, recurrence).length : 1),
    clubName: ownedClubs.find(c => c.id === selectedClubId)?.name ?? null,
    saveAsTemplate,
  }
  const moreOpen = moreOpened ?? moreOptionsChanged(moreOptions)

  // Only the edit row gates the form: tags, clubs and venues fill in when they land.
  const initialLoading = editState === 'loading' || (isEdit && sessionLoading && !seed)

  async function refreshHostContext() {
    setHostPullRefreshing(true)
    try {
      // Pull to refresh is an explicit ask for the server's copy.
      await Promise.all([refetchAll(), reloadEdit()])
    } finally {
      setHostPullRefreshing(false)
    }
  }

  function applyUserTemplate(t: UserEventTemplate) {
    setForm(prev => formWithTemplate(prev, t))
    bring.change(draftsFromTemplate(t.bring_items))
    setView('form')
  }

  /**
   * What happened to a save, as a toast (#389): saved goes straight back to where the
   * host came from with the toast on top; failed stays on the form with Try again.
   * save_event is one transaction, so it is all or nothing.
   */
  function showResult(outcome: HostSaveOutcome, message: string) {
    if (outcome === 'failed') {
      toast.show({ title: message, message: HOST_SAVE_FAILED_MESSAGE, variant: 'error', action: { label: 'Try again', onPress: () => void handleSubmit() } })
      return
    }
    toast.show({ title: message, message: isEdit ? 'Your changes have been saved.' : 'Your game is live for players to join.', variant: 'success' })
    goBack()
  }

  async function handleSubmit() {
    if (!userId || !saveForm.title) return
    if (!isEdit && eventDates(form, recurrence).length === 0) {
      toast.show({ title: "Couldn't create these games", message: 'The repeat settings give no dates. Check the end date.', variant: 'error' })
      return
    }
    setLoading(true)
    try {
      // One transaction (save_event): the event rows, their tags and any waitlist
      // promotion either all land or none do.
      const ids = await saveMutation.mutate({ editId, form: saveForm, recurrence, tagIds: selectedTagIds, clubId: selectedClubId })
      if (!ids || ids.length === 0) {
        showResult('failed', GENERIC_ERROR_MESSAGE)
        return
      }

      // Squarespace: link each saved game to the product (or unlink an edit that left it).
      const payIds = editId ? [editId] : ids
      if (!(await pay.save(payIds))) toast.show({ message: PAY_FORM_COPY.linkFailed, variant: 'warning' })
      // The Team pass sits beside the product, so it saves after it (Dec 5 2026).
      else if (!(await pay.saveTeam(payIds))) toast.show({ message: PAY_FORM_COPY.teamFailed, variant: 'warning' })

      // What to bring, the poll link and the template are conveniences: each
      // reports its own failure and never undoes the game.
      if (editId) {
        if (bring.changedSinceSaved()) await bring.save([editId], true, form.surface)
        showResult('saved', 'Game updated')
        return
      }

      if (bring.drafts.length > 0) await bring.save(ids, false, form.surface)
      let postedMessage: string | null = null

      // Answered a club poll (#175): link the first game to it, so the poll shows "Game posted".
      const pollId = pollIdRef.current
      if (pollId && selectedClubId && selectedClubId === clubFromLink) {
        // With the winning option, its voters hear at once (#673); the count goes in the toast.
        try {
          const told = await linkPollEvent(pollId, ids[0], pollOptionId, tellVoters && pollVoters.voters.length > 0)
          invalidate(queryKey('club', selectedClubId))
          if (told > 0) postedMessage = POLL_GAME_COPY.posted(told)
        } catch (linkError) {
          Sentry.captureException(linkError)
        }
        pollIdRef.current = null
      }

      if (saveAsTemplate && (templateName.trim() || saveForm.title)) {
        const { error: templateError } = await supabase.from('user_event_templates').insert({
          user_id: userId,
          name: templateName.trim() || saveForm.title,
          title: saveForm.title,
          description: form.description || null,
          location: form.location || null,
          max_attendees: form.maxAttendees,
          // TEMPORARY cast: bring_items isn't in types/database.ts until it is regenerated from live after merge (#256).
          ...({ bring_items: templateBringItems(bring.drafts) } as object),
        })
        if (templateError) {
          Sentry.captureException(templateError)
          toast.error("Game saved, but the template wasn't", templateError)
        } else {
          invalidate(queryKey('templates'))
        }
      }

      showResult('saved', postedMessage ?? (ids.length > 1 ? `${ids.length} games created` : 'Game created'))
      reset()
      bring.reset()
      pay.reset()
      setSaveAsTemplate(false)
      setTemplateName('')
    } finally {
      setLoading(false)
    }
  }

  const eventCount = recurrence.enabled ? eventDates(form, recurrence).length : 1

  // ── Templates view ────────────────────────────────────────────────────────
  if (view === 'templates') {
    return (
      <TemplatesView
        templates={templatesQuery.data}
        loading={templatesQuery.isLoading}
        error={templatesQuery.error ? 'Could not load your templates. Check your connection and try again.' : null}
        refreshing={hostPullRefreshing}
        onRefresh={() => void refreshHostContext()}
        onRetry={() => void templatesQuery.refetch({ force: true })}
        onPick={applyUserTemplate}
      />
    )
  }

  // ── Form view ─────────────────────────────────────────────────────────────
  if (editState === 'error') {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        <View style={[shared.screen, shared.centered]}>
          <ScreenState error="Couldn't load this game. Check your connection and try again." onRetry={() => void loadEdit()} />
        </View>
      </>
    )
  }

  const backHeaderOptions = {
    title: '',
    headerLeft: () => (
      <BackButton onPress={goBack} testID="host-back" />
    ),
  }

  if (initialLoading) {
    return (
      <>
        <Stack.Screen options={backHeaderOptions} />
        <HostFormSkeleton />
      </>
    )
  }

  return (
    <>
      <Stack.Screen options={backHeaderOptions} />

      <ScrollView
        style={shared.screen}
        contentContainerStyle={[shared.scrollContent, { paddingBottom: 48 }]}
        automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={hostPullRefreshing} onRefresh={() => void refreshHostContext()} tintColor={theme.colors.primary} />
        }
      >
        {/* Header */}
        <View style={{ marginBottom: 20 }}>
          <Text style={{ fontFamily: theme.fonts.display, fontWeight: '700', fontSize: theme.font.size.xxl, letterSpacing: -1.1, color: theme.colors.text }}>
            {isEdit ? 'Edit game.' : 'New game.'}
          </Text>
          <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.smd, color: theme.colors.subtext, marginTop: 3 }}>
            Fill in the basics — you can edit later.
          </Text>
        </View>

        <TypeSection loading={tagsLoading} tags={availableTags} selectedTagIds={selectedTagIds} onChangeTags={setSelectedTagIds} />
        <BasicsSection
          form={form}
          setField={setField}
          userId={userId}
          recentVenues={recentVenues}
          titlePlaceholder={typeName ?? undefined}
          onChangeDate={d => {
            setField('date', d)
            if (!recurrence.enabled) setRecurrence(prev => ({ ...prev, endDate: defaultRecurrenceEndDate(d) }))
          }}
        />
        <PlayersSection form={form} setField={setField} />
        <PriceSection form={form} setField={setField} pay={pay} />
        <MoreOptionsSection open={moreOpen} onToggle={() => setMoreOpened(!moreOpen)} summary={moreOptionsSummary(moreOptions)}>
          <SurfaceSection form={form} setField={setField} />
          <SkillLevelSection tags={availableTags} selectedTagIds={selectedTagIds} onToggleTag={toggleTag} />
          <DescriptionSection form={form} setField={setField} />
          {/* ── What to bring (#256) ── */}
          <BringItemsSection
            drafts={bring.drafts}
            onChange={bring.change}
            surface={form.surface}
            cardStyle={shared.hostFieldCard}
            labelStyle={shared.hostFieldLabel}
          />
          <ApprovalSection value={form.requiresApproval} onChange={v => setField('requiresApproval', v)} />
          {!isEdit && <RepeatSection recurrence={recurrence} onChange={setRecurrence} eventCount={eventCount} />}
          <ClubSection clubs={ownedClubs} selectedClubId={selectedClubId} onSelect={setSelectedClubId} />
          {/* Opened from a club poll (#673): the club is set, so More options is already open. */}
          {fromPoll && pollVoters.option ? (
            <PollVotersSection label={pollVoters.option.label} voters={pollVoters.voters} value={tellVoters} onChange={setTellVoters} />
          ) : null}
          {!isEdit && (
            <SaveTemplateSection
              enabled={saveAsTemplate}
              onToggle={setSaveAsTemplate}
              name={templateName}
              onChangeName={setTemplateName}
              placeholder={saveForm.title || 'Template name'}
            />
          )}
        </MoreOptionsSection>

        <HostSubmitButton
          onPress={handleSubmit}
          disabled={!saveForm.title || !userId}
          busy={loading}
          label={isEdit ? 'Save changes' : (eventCount > 1 ? `Publish ${eventCount} games` : 'Publish game')}
        />
      </ScrollView>
    </>
  )
}
