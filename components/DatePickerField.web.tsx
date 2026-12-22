import { useRef } from 'react'
import { View } from 'react-native'
import { Text } from './ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { DatePickerFieldClear } from './DatePickerFieldClear'
import { shared, theme } from '../constants'
import { dateInputValue, earliestPick, nextFullHour } from '../utils/datePicker'
import type { DatePickerFieldProps } from '../types/datePicker'

const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]
const HOURS12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]

const css = `
  .vteam-field-wrap {
    font-family: '${theme.fonts.bodyMedium}', sans-serif; /* plain HTML: nothing above sets Outfit (#385) */
    display: flex;
    align-items: center;
    gap: ${theme.spacing.sm}px;
    background: ${theme.colors.card};
    border: 1.5px solid ${theme.colors.border};
    border-radius: ${theme.radius.md}px;
    padding: ${theme.spacing.sm + 4}px ${theme.spacing.md}px;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
    cursor: pointer;
  }
  .vteam-field-wrap:hover {
    border-color: ${theme.colors.primaryText}80;
  }
  .vteam-field-wrap:focus-within {
    border-color: ${theme.colors.primaryText};
    box-shadow: 0 0 0 3px ${theme.colors.primary}28;
  }
  .vteam-date-input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    outline: none;
    cursor: pointer;
    font-family: inherit !important;
    font-size: max(16px, ${theme.font.size.md}px) !important;
    color: ${theme.colors.text} !important;
  }
  .vteam-date-input::-webkit-calendar-picker-indicator {
    cursor: pointer;
    opacity: 0.45;
    transition: opacity 0.15s;
  }
  .vteam-date-input::-webkit-calendar-picker-indicator:hover {
    opacity: 1;
  }
  .vteam-time-select {
    background: transparent;
    border: none;
    outline: none;
    cursor: pointer;
    font-family: inherit !important;
    font-size: max(16px, ${theme.font.size.md}px) !important;
    color: ${theme.colors.text} !important;
    padding: 0;
    appearance: none;
    -webkit-appearance: none;
    text-align: center;
  }
  .vteam-time-sep {
    font-size: ${theme.font.size.md}px;
    color: ${theme.colors.subtext};
    user-select: none;
  }
`

/**
 * Open the browser's calendar. A date input otherwise opens it only from its small icon, and a tap
 * on the month, day or year starts typing into that part instead (#401). `showPicker` needs a tap
 * and may throw (older browsers, cross-origin frames): then the input behaves as before.
 */
function openPicker(input: HTMLInputElement | null) {
  try {
    (input as (HTMLInputElement & { showPicker?: () => void }) | null)?.showPicker?.()
  } catch {
    // Not allowed here: the browser's own handling stays.
  }
}

export function DatePickerField({ value: date, onChange, onClear, placeholder, label, dayOnly }: DatePickerFieldProps) {
  const dateInput = useRef<HTMLInputElement | null>(null)
  // What the controls start from while nothing is set; onChange fires on the first pick.
  const effective = date ?? nextFullHour()

  const hours24 = effective.getHours() // wall clock: the picker's own value
  const period  = hours24 >= 12 ? 'PM' : 'AM'
  const hours12 = hours24 % 12 || 12
  const minutes = Math.round(effective.getMinutes() / 5) * 5 % 60 // wall clock: the picker's own value

  function handleDateChange(e: React.ChangeEvent<HTMLInputElement>) {
    // Emptied with the browser's own control: an optional date is cleared, a required one stays.
    if (!e.target.value) { onClear?.(); return }
    const [y, m, d] = e.target.value.split('-').map(Number)
    const updated = new Date(effective)
    updated.setFullYear(y, m - 1, d)
    onChange(updated)
  }

  function handleHourChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const h12 = Number(e.target.value)
    const h24 = (h12 % 12) + (period === 'PM' ? 12 : 0)
    const updated = new Date(effective)
    updated.setHours(h24, minutes)
    onChange(updated)
  }

  function handleMinuteChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const updated = new Date(effective)
    updated.setHours(hours24, Number(e.target.value))
    onChange(updated)
  }

  function handlePeriodChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const p = e.target.value as 'AM' | 'PM'
    const h24 = (hours12 % 12) + (p === 'PM' ? 12 : 0)
    const updated = new Date(effective)
    updated.setHours(h24, minutes)
    onChange(updated)
  }

  return (
    <View style={shared.inputContainer}>
      {/* @ts-ignore — plain HTML on web */}
      <style>{css}</style>
      {label !== null && <Text style={shared.label}>{label ?? 'Date & time'}</Text>}
      {/* @ts-ignore */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: theme.spacing.sm }}>
        {/* @ts-ignore */}
        <div className="vteam-field-wrap" onClick={() => openPicker(dateInput.current)}>
          <Ionicons name="calendar-outline" size={16} color={date ? theme.colors.text : theme.colors.subtext} />
          {/* @ts-ignore */}
          <input
            ref={dateInput}
            type="date"
            aria-label="Date"
            className="vteam-date-input"
            min={dateInputValue(earliestPick(date))}
            value={date ? dateInputValue(effective) : ''}
            placeholder={placeholder ?? 'Pick a date'}
            onChange={handleDateChange}
            style={{ color: date ? undefined : theme.colors.subtext } as any}
          />
        </div>
        {/* Only show time pickers once a date is chosen */}
        {date && !dayOnly && (
          /* @ts-ignore */
          <div className="vteam-field-wrap" style={{ gap: 2 }}>
            <Ionicons name="time-outline" size={16} color={theme.colors.subtext} />
            {/* @ts-ignore */}
            <select className="vteam-time-select" aria-label="Hour" value={hours12} onChange={handleHourChange}>
              {HOURS12.map(h => (
                // @ts-ignore
                <option key={h} value={h}>{h}</option>
              ))}
            </select>
            {/* @ts-ignore */}
            <span className="vteam-time-sep">:</span>
            {/* @ts-ignore */}
            <select className="vteam-time-select" aria-label="Minute" value={minutes} onChange={handleMinuteChange}>
              {MINUTES.map(m => (
                // @ts-ignore
                <option key={m} value={m}>{String(m).padStart(2, '0')}</option>
              ))}
            </select>
            {/* @ts-ignore */}
            <select className="vteam-time-select" aria-label="AM or PM" value={period} onChange={handlePeriodChange}>
              {/* @ts-ignore */}
              <option value="AM">AM</option>
              {/* @ts-ignore */}
              <option value="PM">PM</option>
            </select>
          </div>
        )}
        {date && onClear && <DatePickerFieldClear onClear={onClear} />}
      </div>
    </View>
  )
}
