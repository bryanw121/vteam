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

/** Title, location, date & time, duration. */
export type HostBasicsSectionProps = HostFieldErrors & {
  form: CreateEventForm
  setField: SetHostField
  userId: string | null
  recentVenues: LocationValue[]
  onChangeDate: (date: Date) => void
  /** Shown in an empty Title: the game type's name, which a blank title saves as. */
  titlePlaceholder?: string
}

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
  surface: Surface | null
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
