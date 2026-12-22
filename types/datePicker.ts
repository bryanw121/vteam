/** Props of the date field (components/DatePickerField, .android and .web). */
export type DatePickerFieldProps = {
  /** A city-wall Date (utils/cityTime); null = not set, and shown as not set. */
  value: Date | null
  onChange: (date: Date) => void
  /** An optional date: offers Clear while it is set. */
  onClear?: () => void
  /** What an unset field says. */
  placeholder?: string
  /** The field's label; null when the form already labels the section (the host form, #526). */
  label?: string | null
  /** Only a day matters (Repeat's Until): no time control. */
  dayOnly?: boolean
}

export type DatePickerFieldClearProps = { onClear: () => void }
