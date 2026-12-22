/** Props of the host form's sections (#188 part 3; components/host/*Section). */
import type { CreateEventForm, FieldScroll, HostFormField, HostRecurrence, LocationValue, OwnedClubOption, Tag, HostPayApi, Surface } from './index'
import type { PollVoter } from './club'

export type SetHostField = <K extends keyof CreateEventForm>(key: K, value: CreateEventForm[K]) => void

/** Why a field can't be saved, and the ref that scrolls it into view. Only sections with a checked field take them. */
export type HostFieldErrors = {
  errors?: Partial<Record<HostFormField, string>>
  field?: FieldScroll<HostFormField>['field']
}

/** Open Play (and later types): one type at a time, tap again to clear. */
export type HostTypeSectionProps = {
  loading: boolean
  tags: Tag[]
  selectedTagIds: string[]
  onChangeTags: (update: (prev: string[]) => string[]) => void
}

/** A place the host has used, with the surface of their last game there. */
export type HostVenue = LocationValue & { surface: Surface | null }

/** The host's latest game: what a new one starts from, and what Post again repeats. */
export type HostLastGame = {
  id: string
  title: string
  event_date: string
  duration_minutes: number | null
  max_attendees: number | null
  venmo_handle: string | null
}
export type HostRecent = { venues: HostVenue[]; last: HostLastGame | null }

export type HostWhereSectionProps = HostFieldErrors & {
  form: CreateEventForm
  userId: string | null
  recentVenues: HostVenue[]
  onPick: (place: LocationValue & { surface?: Surface | null }) => void
}

export type HostWhenSectionProps = HostFieldErrors & {
  form: CreateEventForm
  setField: SetHostField
  onChangeDate: (date: Date) => void
}

export type HostNameSectionProps = HostFieldErrors & {
  value: string
  /** What the game is called when the host types nothing ("Sand open play at Butler Park"). */
  auto: string
  onChange: (title: string) => void
}

/** The day and time controls of the When block (components/host/WhenPickers, .android and .web). */
export type WhenPickerProps = { value: Date; onChange: (date: Date) => void }

/** A day or a time that may not be picked yet: the box says `placeholder` until it is. */
export type WhenFieldProps = { value: Date | null; onChange: (date: Date) => void; placeholder: string; testID: string }

/** What players will see, beside the form on a wide window. */
export type HostPreviewProps = { form: CreateEventForm; title: string; price: string; level: string }

/** Max players and the skill-level (non-type) tags. */
export type HostPlayersSectionProps = {
  form: CreateEventForm
  setField: SetHostField
  tags: Tag[]
  selectedTagIds: string[]
  onToggleTag: (id: string) => void
}

/** Description, price + how players pay, surface. */
export type HostDetailsSectionProps = HostFieldErrors & {
  form: CreateEventForm
  setField: SetHostField
  /** Free | Squarespace | Venmo (#448). */
  pay: HostPayApi
}

export type HostApprovalSectionProps = {
  value: boolean
  onChange: (value: boolean) => void
}

/** Repeat (create only): cadence, weekdays, until, how many games it makes. */
export type HostRepeatSectionProps = HostFieldErrors & {
  recurrence: HostRecurrence
  onChange: (update: (prev: HostRecurrence) => HostRecurrence) => void
  eventCount: number
}

export type HostClubSectionProps = {
  clubs: OwnedClubOption[]
  selectedClubId: string | null
  onSelect: (clubId: string | null) => void
}

export type HostSaveTemplateSectionProps = {
  enabled: boolean
  onToggle: (enabled: boolean) => void
  name: string
  onChangeName: (name: string) => void
  placeholder: string
}

/** Since save_event (#188 part 4) a save either fully lands or writes nothing. */
export type HostSaveOutcome = 'saved' | 'failed'

/** What `saveEvent` sends: the form, the series settings (create), the picked tags and club. */
export type SaveEventInput = {
  editId: string | null
  form: CreateEventForm
  recurrence: HostRecurrence
  tagIds: string[]
  clubId: string | null
}

export type HostSubmitButtonProps = {
  disabled: boolean
  busy: boolean
  label: string
  onPress: () => void
}

/** What the host form's More options card holds, for its summary line and whether it starts open. */
export type HostMoreOptions = {
  /** Picked skill tags' names, best first. */
  skillNames: string[]
  description: string
  bringCount: number
  requiresApproval: boolean
  /** How many games Repeat makes; null on an edit (no Repeat there). */
  repeatCount: number | null
  clubName: string | null
  saveAsTemplate: boolean
}

/** "Tell the N who picked <time>" on a game made from a club poll (#673). */
export type HostPollVotersSectionProps = {
  voters: PollVoter[]
  optionLabel: string
  enabled: boolean
  onToggle: (enabled: boolean) => void
}
