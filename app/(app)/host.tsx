import React, { useRef, useState } from 'react'
import { Platform, ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { RefreshControl } from '../../components/RefreshControl'
import { useLocalSearchParams, useRouter, Stack } from 'expo-router'
import { insertEventTemplate } from '../../hooks/host/api'
import { Sentry } from '../../lib/sentry'
import { invalidate, queryKey } from '../../lib/query'
import { toast } from '../../lib/toast'
import { HostFormSkeleton } from '../../components/host/HostFormSkeleton'
import { TemplatesView } from '../../components/host/TemplatesView'
import { TypeSection } from '../../components/host/TypeSection'
import { WhereSection } from '../../components/host/WhereSection'
import { WhenSection } from '../../components/host/WhenSection'
import { SurfaceSection } from '../../components/host/SurfaceSection'
import { NameSection } from '../../components/host/NameSection'
import { HostPreview } from '../../components/host/HostPreview'
import { hostStyles as styles } from '../../components/host/hostStyles'
import { PlayersSection, SkillLevelSection } from '../../components/host/PlayersSection'
import { DescriptionSection, PriceSection } from '../../components/host/DetailsSection'
import { MoreOptionsSection } from '../../components/host/MoreOptionsSection'
import { BringItemsSection } from '../../components/host/BringItemsSection'
import { ApprovalSection } from '../../components/host/ApprovalSection'
import { RepeatSection } from '../../components/host/RepeatSection'
import { ClubSection } from '../../components/host/ClubSection'
import { SaveTemplateSection } from '../../components/host/SaveTemplateSection'
import { HostSubmitButton } from '../../components/host/HostSubmitButton'
import { ScreenState } from '../../components/ui'
import { BackButton, ConfirmDialog, FormHeader, KeyboardSpace } from '../../components/ui'
import { shared, theme, GENERIC_ERROR_MESSAGE, HOST_SAVE_FAILED_MESSAGE } from '../../constants'
import { routes } from '../../utils/routes'
import { useSession } from '../../contexts/session'
import { useHostContext } from '../../hooks/host/useHostContext'
import { useHostForm } from '../../hooks/host/useHostForm'
import { useHostBringList } from '../../hooks/host/useHostBringList'
import { useSaveEvent } from '../../hooks/host/useSaveEvent'
import { useHostPayLink } from '../../hooks/host/useHostPayLink'
import { useHostPlace } from '../../hooks/host/useHostPlace'
import { useFieldScroll } from '../../hooks/useFieldScroll'
import { useFieldInView, useKeyboardUp } from '../../hooks/useKeyboardSpace'
import { useLeaveForm } from '../../hooks/useLeaveForm'
import { PAY_FORM_COPY } from '../../constants/payHostCopy'
import { autoTitle, eventDates, formWithTemplate, hostFormProblems, moreOptionsChanged, moreOptionsSummary, titleForSave } from '../../utils/hostForm'
import { draftsFromTemplate, templateBringItems } from '../../utils/bringList'
import { defaultRecurrenceEndDate } from '../../utils/recurrence'
import type { HostFormField, HostSaveOutcome, UserEventTemplate } from '../../types'
import { navigateBack } from '../../lib/backNav'
import { PollVotersSection } from '../../components/host/PollVotersSection'
import { usePollVoters } from '../../hooks/host/usePollVoters'
import { linkPollGame } from '../../hooks/club/api'
import { FORM_COPY, POLL_GAME_COPY } from '../../constants/copy'
import { DISCARD_COPY } from '../../constants/formCopy'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'
import { formatPriceAmount, parsePrice } from '../../utils'
import { DEFAULT_GAME_TYPE, MAX_SERIES_GAMES } from '../../constants/events'

/** Room for the form and what players see beside it. */
const WIDE = 1080
/** On the web the preview and Publish stay in view while the form scrolls. */
const asideStyle = { width: 360, paddingTop: 56, gap: theme.spacing.md, ...(Platform.OS === 'web' ? ({ position: 'sticky', top: 0 } as object) : {}) }

/**
 * Create or edit an event (#188): composition only. The form's state and edit
 * loading are in useHostForm, its reads in useHostContext, What to bring in
 * useHostBringList, the place's coordinates in useHostPlace, the save (one save_event transaction) in useSaveEvent,
 * the pure rules in utils/hostForm and each card in components/host.
 */
export default function HostEventScreen() {
  const router = useRouter()
  function goBack() {
    navigateBack(router, routes.app())
  }
  const {
    mode: modeParam, edit: editParam, again: againParam, maxAttendees, location, surface, clubId: clubIdParam, date, title, pollId: pollIdParam, pollOptionId: pollOptionParam,
  } = useLocalSearchParams<{
    mode?: string; edit?: string; again?: string; maxAttendees?: string; location?: string; surface?: string
    clubId?: string; date?: string; title?: string; pollId?: string; pollOptionId?: string
  }>()
  const editId = typeof editParam === 'string' && editParam ? editParam : null
  const isEdit = !!editId
  const againId = !isEdit && typeof againParam === 'string' && againParam ? againParam : null
  const clubFromLink = typeof clubIdParam === 'string' && clubIdParam ? clubIdParam : null
  const { userId, loading: sessionLoading } = useSession()

  const [view, setView] = useState<'form' | 'templates'>(modeParam === 'templates' ? 'templates' : 'form')
  // A club poll's winning time (#175) or Book a court opens Host with fields filled in (formFromParams).
  const { tags: availableTags, tagsLoading, ownedClubs, recentVenues, lastGame, templatesQuery, refetchAll } = useHostContext(userId, view === 'templates')
  const {
    seed, form, setForm, setField, recurrence, setRecurrence, selectedTagIds, setSelectedTagIds, toggleTag,
    selectedClubId, setSelectedClubId, editState, loadEdit, reloadEdit, reset, changed,
  } = useHostForm({ editId, againId, last: lastGame, params: { maxAttendees, location, surface, date, title }, clubIdParam: clubFromLink, userId, sessionLoading,
    defaultTagId: availableTags.find(t => t.category === 'event_type' && t.name === DEFAULT_GAME_TYPE)?.id ?? null,
  })
  const placed = useHostPlace(form, userId, isEdit)
  const bring = useHostBringList(editId, userId, againId)
  const saveMutation = useSaveEvent()
  // How players pay (#448): Free, a product on the host's Squarespace store, or Venmo.
  const pay = useHostPayLink(editId ?? null, text => setField('priceText', text), form.priceText, againId)

  const insets = useSafeAreaInsets()
  const wide = useWindowDimensions().width >= WIDE
  const [loading, setLoading] = useState(false)
  const [saveAsTemplate, setSaveAsTemplate] = useState(false)
  const [templateName, setTemplateName] = useState('')
  const [hostPullRefreshing, setHostPullRefreshing] = useState(false)
  /** More options: null follows the form (open when anything inside is set), then the host's tap decides. */
  const [moreOpened, setMoreOpened] = useState<boolean | null>(null)
  /** The poll this new event answers; cleared once linked (or if the club changes). */
  const pollIdRef = useRef(!isEdit && typeof pollIdParam === 'string' && pollIdParam ? pollIdParam : null)
  // #673: the members who picked this poll time hear as soon as the game is posted (on by default).
  const pollOptionId = !isEdit && pollIdRef.current && typeof pollOptionParam === 'string' && pollOptionParam ? pollOptionParam : null
  const pollVoters = usePollVoters(pollOptionId, userId)
  const [tellVoters, setTellVoters] = useState(true)

  // A blank name saves as the one the form shows ("Sand open play at Butler Park").
  const typeName = availableTags.find(t => t.category === 'event_type' && selectedTagIds.includes(t.id))?.name ?? null
  const typeCount = availableTags.filter(t => t.category === 'event_type' && t.name !== 'Tournament').length
  const auto = autoTitle(form, typeName)
  const saveForm = { ...placed, title: titleForSave(form.title, auto) }
  const moreOptions = {
    skillNames: availableTags.filter(t => t.category !== 'event_type' && selectedTagIds.includes(t.id)).map(t => t.name),
    description: form.description,
    bringCount: bring.drafts.length,
    requiresApproval: form.requiresApproval,
    repeatCount: isEdit ? null : (recurrence.enabled ? eventDates(form, recurrence).length : 1),
    clubName: ownedClubs.find(c => c.id === selectedClubId)?.name ?? null,
    saveAsTemplate,
  }
  const moreOpen = moreOpened ?? moreOptionsChanged(moreOptions)

  // What stops the save: shown at the fields once the host has tried to publish, then kept up to
  // date as they fix them.
  const [tried, setTried] = useState(false)
  const problems = tried ? findProblems() : []
  const errors = Object.fromEntries(problems.map(p => [p.field, p.message])) as Partial<Record<HostFormField, string>>
  const fields = useFieldScroll<HostFormField>()
  const { scrollProps } = useFieldInView(fields.scrollRef)
  const keyboardUp = useKeyboardUp()
  function findProblems() {
    return hostFormProblems(saveForm, recurrence, { isEdit, nowMs: Date.now(), payMode: pay.mode, hasProduct: !!pay.link })
  }

  const leaving = useLeaveForm({
    changed: changed || pay.changed || bring.changedSinceSaved() || saveAsTemplate,
    leave: goBack,
  })

  // Only the edit row gates the form: tags, clubs and venues fill in when they land.
  const initialLoading = editState === 'loading' || ((isEdit || !!againId) && sessionLoading && !seed)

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
  function showResult(outcome: HostSaveOutcome, message: string, detail?: string) {
    if (outcome === 'failed') {
      toast.show({ title: message, message: HOST_SAVE_FAILED_MESSAGE, variant: 'error', action: { label: 'Try again', onPress: () => void handleSubmit() } })
      return
    }
    toast.show({ title: message, message: detail ?? 'Your changes have been saved.', variant: 'success' })
    goBack()
  }

  async function handleSubmit() {
    if (!userId) return
    const found = findProblems()
    setTried(true)
    if (found.length > 0) {
      if (found[0].field === 'repeat') setMoreOpened(true)
      fields.show(found[0].field, found[0].message)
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

      // Answered a club poll (#175): link the first game to it, so the poll shows "Game posted".
      const pollId = pollIdRef.current
      let told = 0
      if (pollId && selectedClubId && selectedClubId === clubFromLink) {
        try {
          told = await linkPollGame(pollId, ids[0], pollOptionId, tellVoters && pollVoters.voters.length > 0)
          invalidate(queryKey('club', selectedClubId))
        } catch (linkError) {
          Sentry.captureException(linkError)
        }
        pollIdRef.current = null
      }

      if (saveAsTemplate && (templateName.trim() || saveForm.title)) {
        try {
          await insertEventTemplate({
            user_id: userId,
            name: templateName.trim() || saveForm.title,
            title: saveForm.title,
            description: form.description || null,
            location: form.location || null,
            max_attendees: form.maxAttendees,
            // TEMPORARY cast: bring_items isn't in types/database.ts until it is regenerated from live after merge (#256).
            ...({ bring_items: templateBringItems(bring.drafts) } as object),
          })
          invalidate(queryKey('templates'))
        } catch (templateError) {
          Sentry.captureException(templateError)
          toast.error("Game saved, but the template wasn't", templateError)
        }
      }

      // Straight to the game with the share sheet open, in the form's place, so Back goes where the host came from.
      if (ids.length > 1 || told > 0) toast.show({ title: ids.length > 1 ? `${ids.length} games posted` : 'Game posted', message: told > 0 ? POLL_GAME_COPY.told(told) : 'Players can join now.', variant: 'success' })
      invalidate(queryKey('host', 'recent'))
      router.replace(routes.event(ids[0], { posted: true }))
      setTried(false)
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
  const publishLabel = eventCount > 1 && eventCount <= MAX_SERIES_GAMES ? `Publish ${eventCount} games` : 'Publish game'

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
      <BackButton onPress={leaving.back} testID="host-back" />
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

  const submit = (
    <HostSubmitButton
      onPress={handleSubmit}
      disabled={!userId}
      busy={loading}
      label={isEdit ? 'Save changes' : publishLabel}
    />
  )
  const price = pay.mode === 'free' ? null : parsePrice(form.priceText)
  const priceLabel = price ? `$${formatPriceAmount(price)}` : pay.mode === 'free' ? HOST_FORM_COPY.free : '–'

  return (
    <>
      <Stack.Screen options={backHeaderOptions} />

      <KeyboardSpace footer>
      <ScrollView
        {...scrollProps}
        style={shared.screen}
        contentContainerStyle={[shared.scrollContent, { paddingTop: theme.spacing.xs, paddingBottom: theme.spacing.lg }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={hostPullRefreshing} onRefresh={() => void refreshHostContext()} tintColor={theme.colors.primary} />
        }
      >
        <View style={[styles.page, wide && styles.pageWide]}>
        <View style={[styles.column, wide && styles.columnWide]}>
        <FormHeader title={isEdit ? 'Edit game.' : 'New game.'} subtitle={isEdit ? FORM_COPY.editGameSubtitle : undefined} />

        {/* One type today (Open Play), set by itself: the row is back the day there are two. */}
        {typeCount > 1 && <TypeSection loading={tagsLoading} tags={availableTags} selectedTagIds={selectedTagIds} onChangeTags={setSelectedTagIds} />}
        <WhereSection
          form={form}
          userId={userId}
          recentVenues={recentVenues}
          errors={errors}
          field={fields.field}
          onPick={place => {
            setField('location', place.display)
            setField('locationLatitude', place.latitude)
            setField('locationLongitude', place.longitude)
            // Where they last played there says the surface, unless the host already did.
            if (place.surface && !form.surface) setField('surface', place.surface)
          }}
        />
        <WhenSection
          form={form}
          setField={setField}
          errors={errors}
          field={fields.field}
          onChangeDate={d => {
            setField('date', d)
            if (!recurrence.enabled) setRecurrence(prev => ({ ...prev, endDate: defaultRecurrenceEndDate(d) }))
          }}
        />
        {pollOptionId ? (
          <PollVotersSection voters={pollVoters.voters} optionLabel={pollVoters.label} enabled={tellVoters} onToggle={setTellVoters} />
        ) : null}
        <SurfaceSection form={form} setField={setField} />
        <PlayersSection form={form} setField={setField} />
        <PriceSection form={form} setField={setField} pay={pay} errors={errors} field={fields.field} />
        <NameSection value={form.title} auto={auto} onChange={v => setField('title', v)} errors={errors} field={fields.field} />
        <MoreOptionsSection open={moreOpen} onToggle={() => setMoreOpened(!moreOpen)} summary={moreOptionsSummary(moreOptions)}>
          {!isEdit && <RepeatSection recurrence={recurrence} onChange={setRecurrence} eventCount={eventCount} errors={errors} field={fields.field} />}
          <SkillLevelSection tags={availableTags} selectedTagIds={selectedTagIds} onToggleTag={toggleTag} />
          <DescriptionSection form={form} setField={setField} />
          {/* ── What to bring (#256) ── */}
          <BringItemsSection
            drafts={bring.drafts}
            onChange={bring.change}
            surface={form.surface}
            cardStyle={shared.formField}
            labelStyle={shared.formFieldLabel}
          />
          <ApprovalSection value={form.requiresApproval} onChange={v => setField('requiresApproval', v)} />
          <ClubSection clubs={ownedClubs} selectedClubId={selectedClubId} onSelect={setSelectedClubId} />
          {!isEdit && (
            <SaveTemplateSection
              enabled={saveAsTemplate}
              onToggle={setSaveAsTemplate}
              name={templateName}
              onChangeName={setTemplateName}
              placeholder={saveForm.title}
            />
          )}
        </MoreOptionsSection>
        </View>
        {wide && (
          <View style={asideStyle}>
            <HostPreview form={form} title={saveForm.title} price={priceLabel} level={moreOptions.skillNames.join(', ') || 'All'} />
            {submit}
          </View>
        )}
        </View>
      </ScrollView>
      {/* Always on screen: a host never scrolls to find it. */}
      {!wide && (
        <View style={[styles.footer, { paddingBottom: keyboardUp ? 12 : Math.max(insets.bottom, 12) }]} testID="host-footer">
          <View style={styles.footerInner}>{submit}</View>
        </View>
      )}
      </KeyboardSpace>
      <ConfirmDialog
        visible={leaving.asking}
        title={isEdit ? DISCARD_COPY.changes : DISCARD_COPY.game}
        confirmLabel={DISCARD_COPY.confirm}
        cancelLabel={DISCARD_COPY.keep}
        destructive
        onConfirm={leaving.discard}
        onCancel={leaving.keep}
        testIDPrefix="host-discard"
      />
    </>
  )
}
