import React from 'react'
import { View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { theme } from '../../constants'
import { Text } from '../ui/Text'
import type { WhenFieldProps, WhenPickerProps } from '../../types'
import { fieldDayLabel, fieldTimeLabel } from '../../utils/whenFields'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'
import { dateInputValue, earliestPick } from '../../utils/datePicker'
import { hostStyles as styles } from './hostStyles'

// One line per rule: a template string ships its whitespace. Plain HTML, so nothing above sets Outfit (#385).
const css = `
.host-day-input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; border: none; padding: 0; margin: 0; font-size: 16px; cursor: pointer;}
.host-day-wrap:focus-within { outline: 2px solid ${theme.colors.primaryText}; outline-offset: 2px;}
.host-time-input { flex: 1; min-width: 0; min-height: 48px; background: transparent; border: none; outline: none; padding: 0; margin: 0; cursor: pointer; font-family: '${theme.fonts.bodySemiBold}', sans-serif !important; font-size: max(16px, ${theme.font.size.lgs}px) !important; color: ${theme.colors.text} !important; color-scheme: light dark;}
.host-time-input::-webkit-date-and-time-value { text-align: left;}
.host-time-wrap:focus-within { outline: 2px solid ${theme.colors.primaryText};}
`
const pad = (n: number) => String(n).padStart(2, '0')

/** Opens the browser's own picker on a tap anywhere; older browsers keep their usual handling. */
function openPicker(e: React.MouseEvent<HTMLInputElement>) {
  try { (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.() } catch { /* not allowed here */ }
}

/** The calendar beside the day chips: a real date input over the icon, so keyboards and screen readers get it too. */
export function DayPicker({ value, onChange }: WhenPickerProps) {
  return (
    <View style={styles.day}>
      <style>{css}</style>
      <div className="host-day-wrap" style={{ position: 'absolute', inset: 0, borderRadius: 16, display: 'grid', placeItems: 'center' }}>
        <Ionicons name="calendar-outline" size={22} color={theme.colors.primaryText} />
        <input
          type="date"
          className="host-day-input"
          data-testid="host-day-other"
          aria-label={HOST_FORM_COPY.otherDay}
          min={dateInputValue(earliestPick(value))}
          value={dateInputValue(value)}
          onClick={openPicker}
          onChange={e => {
            const [y, m, d] = e.target.value.split('-').map(Number)
            if (y > 2000 && m && d) onChange(new Date(y, m - 1, d))
          }}
        />
      </div>
    </View>
  )
}

/** The start time, in the browser's own time control. */
export function TimePicker({ value, onChange }: WhenPickerProps) {
  return (
    <div className="host-time-wrap" style={{ display: 'flex', alignItems: 'center', flexGrow: 1, flexBasis: 130, minWidth: 0, padding: '0 14px', borderRadius: 16, backgroundColor: theme.colors.background }}>
      <input
        type="time"
        step={300}
        className="host-time-input"
        data-testid="host-time"
        aria-label={HOST_FORM_COPY.time}
        value={`${pad(value.getHours())}:${pad(value.getMinutes())}`} // wall clock: the picker's own value
        onClick={openPicker}
        onChange={e => {
          const [h, min] = e.target.value.split(':').map(Number)
          if (Number.isFinite(h) && Number.isFinite(min)) onChange(new Date(value.getFullYear(), value.getMonth(), value.getDate(), h, min)) // wall clock: the picker's own value
        }}
      />
    </div>
  )
}

/** A box showing what is picked (or what to pick), with the browser's own control laid over it. */
function Laid({ words, set, children }: { words: string; set: boolean; children: React.ReactNode }) {
  return (
    <View style={styles.box}>
      <style>{css}</style>
      <Text style={[styles.boxText, !set && styles.unset]}>{words}</Text>
      <Ionicons name="chevron-down" size={16} color={theme.colors.subtext} />
      <div className="host-day-wrap" style={{ position: 'absolute', inset: 0, borderRadius: 16 }}>{children}</div>
    </View>
  )
}

/** A day that may not be picked yet (a tournament's). */
export function DayField({ value, onChange, placeholder, testID }: WhenFieldProps) {
  return (
    <Laid words={value ? fieldDayLabel(value) : placeholder} set={!!value}>
      <input
        type="date"
        className="host-day-input"
        data-testid={testID}
        aria-label={placeholder}
        min={dateInputValue(earliestPick(value))}
        value={value ? dateInputValue(value) : ''}
        onClick={openPicker}
        onChange={e => {
          const [y, m, d] = e.target.value.split('-').map(Number)
          if (y > 2000 && m && d) onChange(new Date(y, m - 1, d))
        }}
      />
    </Laid>
  )
}

/** A time that may not be picked yet; it answers with that time on any day. */
export function TimeField({ value, onChange, placeholder, testID }: WhenFieldProps) {
  return (
    <Laid words={value ? fieldTimeLabel(value) : placeholder} set={!!value}>
      <input
        type="time"
        step={300}
        className="host-day-input"
        data-testid={testID}
        aria-label={placeholder}
        value={value ? `${pad(value.getHours())}:${pad(value.getMinutes())}` : ''} // wall clock: the picker's own value
        onClick={openPicker}
        onChange={e => {
          const [h, min] = e.target.value.split(':').map(Number)
          if (Number.isFinite(h) && Number.isFinite(min)) onChange(new Date(2000, 0, 1, h, min)) // wall clock: the picker's own value
        }}
      />
    </Laid>
  )
}
