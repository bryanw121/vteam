/**
 * The host form's state (#188 part 4): the form, Repeat, picked tags and club,
 * and, when editing, loading the event into the form. The cached detail row
 * seeds the form at once (#104); the edit fetch then refreshes it, but only
 * while the host hasn't touched anything, so a background refresh never
 * overwrites what they started typing. Moved as is from `app/(app)/host.tsx`.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { getQueryData } from '../../lib/query'
import { EVENT_EDIT_SELECT } from '../../constants'
import { eventKeys } from '../event/keys'
import { emptyForm, formAgain, formFromEvent, formFromLast, formFromParams } from '../../utils/hostForm'
import { defaultRecurrenceEndDate } from '../../utils/recurrence'
import type { CreateEventForm, EventEditSource, EventWithDetails, HostFormParams, HostLastGame, HostRecurrence } from '../../types'

const freshRecurrence = (start: Date): HostRecurrence => ({ enabled: false, days: [], cadence: 'weekly', endDate: defaultRecurrenceEndDate(start) })

/** What the host could lose by leaving, part by part: the parts are filled in by separate reads. */
const snapshot = (form: CreateEventForm, tags: readonly string[], club: string | null) => ({ form: JSON.stringify(form), tags: [...tags].sort().join(), club })

/**
 * The event detail page caches EVENT_DETAIL_SELECT under `event:<id>`, which
 * carries every field the edit form needs. Coming from that page the form can
 * paint at once; the edit fetch still runs and refreshes it (see loadEventForEdit).
 */
function cachedEditSource(editId: string | null): EventEditSource | null {
  if (!editId) return null
  const row = getQueryData<EventWithDetails | null>(eventKeys.root(editId))
  if (!row || !('latitude' in row) || !('venmo_handle' in row)) return null
  return row as unknown as EventEditSource
}

export function useHostForm({ editId, againId = null, params, clubIdParam, userId, sessionLoading, defaultTagId = null, last = null }: {
  editId: string | null
  /** Post again: a new game filled in from this one. */
  againId?: string | null
  params: HostFormParams
  clubIdParam: string | null
  userId: string | null
  sessionLoading: boolean
  /** The type a new game starts as (Open Play), once the tags have loaded. */
  defaultTagId?: string | null
  /** The host's latest game, once it has loaded: a blank new game starts at its weekday, time, length and limit. */
  last?: HostLastGame | null
}) {
  /** The game the form is filled in from: the one being edited, or the one being posted again. */
  const sourceId = editId ?? againId
  const fromSource = (data: EventEditSource) => (againId && !editId ? formAgain(data) : formFromEvent(data))
  // Read once on mount: the cached detail row seeds the form's initial state.
  const [seed] = useState(() => cachedEditSource(sourceId))
  const [form, setForm] = useState<CreateEventForm>(() => seed ? fromSource(seed) : formFromParams(last && !sourceId ? formFromLast(emptyForm(), last) : emptyForm(), params))
  const [recurrence, setRecurrence] = useState<HostRecurrence>(() => freshRecurrence(form.date))
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(() => seed ? seed.event_tags.map(et => et.tag_id) : [])
  const [selectedClubId, setSelectedClubId] = useState<string | null>(seed?.club_id ?? clubIdParam)
  const formRef = useRef(form)
  formRef.current = form
  const selectedTagIdsRef = useRef(selectedTagIds)
  selectedTagIdsRef.current = selectedTagIds
  const selectedClubIdRef = useRef(selectedClubId)
  selectedClubIdRef.current = selectedClubId

  // Editing: the event being edited is loaded into the form once
  const [editState, setEditState] = useState<'idle' | 'loading' | 'loaded' | 'error'>(seed ? 'loaded' : sourceId ? 'loading' : 'idle')
  /** The form before the host touched it: `changed` compares with this. */
  const [unchanged, setUnchanged] = useState(() => snapshot(form, selectedTagIds, selectedClubId))
  const unchangedRef = useRef(unchanged)
  unchangedRef.current = unchanged
  const current = snapshot(form, selectedTagIds, selectedClubId)
  const changed = recurrence.enabled || current.form !== unchanged.form || current.tags !== unchanged.tags || current.club !== unchanged.club

  // A new game starts as Open Play, so it can be posted with just a place and a time. Once: the
  // host can still turn it off.
  const typed = useRef(!!sourceId)
  useEffect(() => {
    if (typed.current || !defaultTagId) return
    typed.current = true
    const before = selectedTagIdsRef.current
    const next = before.includes(defaultTagId) ? before : [...before, defaultTagId]
    setSelectedTagIds(next)
    if (before.length === 0) setUnchanged(u => ({ ...u, tags: next.join() }))
  }, [defaultTagId])

  // The last game landed after the form opened: start from it, unless the host already changed something.
  const started = useRef(!!sourceId || !!last)
  useEffect(() => {
    if (started.current || !last) return
    started.current = true
    if (JSON.stringify(formRef.current) !== unchangedRef.current.form) return
    const next = formFromParams(formFromLast(emptyForm(), last), params)
    setForm(next)
    setRecurrence(freshRecurrence(next.date))
    setUnchanged(u => ({ ...u, form: JSON.stringify(next) }))
  }, [last]) // eslint-disable-line react-hooks/exhaustive-deps -- once, with the params the form opened with

  /** What the form showed when last filled from the server (seed or fetch). */
  const filledRef = useRef<{ form: CreateEventForm; tags: string[]; club: string | null } | null>(
    seed ? { form, tags: selectedTagIds, club: selectedClubId } : null,
  )

  const loadEventForEdit = useCallback(async (id: string, opts?: { force?: boolean }): Promise<boolean> => {
    const { data, error } = await supabase
      .from('events')
      .select(EVENT_EDIT_SELECT)
      .eq('id', id)
      .single()
    if (error || !data) return false

    const loadedTagIds = (data.event_tags ?? []).map((et: { tag_id: string }) => et.tag_id)
    const filled = filledRef.current
    const untouched = !filled || (
      formRef.current === filled.form
      && selectedTagIdsRef.current === filled.tags
      && selectedClubIdRef.current === filled.club
    )
    if (!untouched && !opts?.force) return true

    const nextForm = fromSource(data)
    const nextClub = data.club_id ?? null
    setForm(nextForm)
    if (!editId) setRecurrence(freshRecurrence(nextForm.date))
    setSelectedTagIds(loadedTagIds)
    setSelectedClubId(nextClub)
    setUnchanged(snapshot(nextForm, loadedTagIds, nextClub))
    filledRef.current = { form: nextForm, tags: loadedTagIds, club: nextClub }
    return true
  }, [editId, againId]) // eslint-disable-line react-hooks/exhaustive-deps -- fromSource depends only on these

  const loadEdit = useCallback(async () => {
    if (!sourceId) return
    // Seeded from the cache: the form is already up; refresh it quietly.
    if (filledRef.current) {
      await loadEventForEdit(sourceId)
      return
    }
    setEditState('loading')
    setEditState((await loadEventForEdit(sourceId)) ? 'loaded' : 'error')
  }, [sourceId, loadEventForEdit])

  useEffect(() => {
    if (!sourceId || sessionLoading) return
    if (!userId) { setEditState('idle'); return }
    void loadEdit()
  }, [sourceId, userId, sessionLoading, loadEdit])

  /** Pull to refresh: the server's copy, even over the host's changes. */
  const reloadEdit = useCallback(
    () => (editId && userId ? loadEventForEdit(editId, { force: true }) : Promise.resolve(true)),
    [editId, userId, loadEventForEdit],
  )

  const setField = useCallback(<K extends keyof CreateEventForm>(key: K, value: CreateEventForm[K]) => {
    setForm(prev => ({ ...prev, [key]: value }))
  }, [])

  const toggleTag = useCallback((id: string) => {
    setSelectedTagIds(prev => prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id])
  }, [])

  /** After a create: a blank form for the next game. */
  const reset = useCallback(() => {
    const blank = emptyForm()
    const tags = defaultTagId ? [defaultTagId] : []
    setForm(blank)
    setRecurrence(freshRecurrence(blank.date))
    setSelectedTagIds(tags)
    setSelectedClubId(null)
    setUnchanged(snapshot(blank, tags, null))
  }, [defaultTagId])

  return {
    seed, form, setForm, setField, recurrence, setRecurrence,
    selectedTagIds, setSelectedTagIds, toggleTag, selectedClubId, setSelectedClubId,
    editState, loadEdit, reloadEdit, reset, changed,
  }
}
