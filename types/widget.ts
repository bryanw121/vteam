/**
 * What the home and lock screen widget shows (#widget). The app builds it (utils/widgetSnapshot.ts)
 * and hands it to WidgetKit through expo-widgets; the widget (widgets/NextGameWidget.tsx) only
 * draws these strings, so every word, time and zone is settled in the app. Plain JSON: it is
 * saved in the shared App Group and decoded by the widget's own runtime.
 */
export type WidgetGame = {
  /** vteam://event/<id> */
  url: string
  title: string
  /** "Sat, Dec 12 · 6:30 PM", in the game's city. */
  when: string
  /** "SAT" (small widget). */
  weekday: string
  /** "6:30" (small widget, big). */
  clock: string
  /** "PM" */
  meridiem: string
  /** "Pflugerville Sand Courts", or empty. */
  place: string
  /** "Sand", "Grass", "Indoor", or empty. */
  surface: string
  /** "10/12 going", or "10 going" with no limit. */
  goingLabel: string
  /** 0–1 for the bar; 0 with no limit. */
  fill: number
  /** "2 spots left", "Full", or "10 going". */
  spotsLabel: string
  /** "in 2 days", "tomorrow", "today", "now". */
  soon: string
  /** Lock screen circle: "2d", "5h", "Now". */
  countdown: string
}

export type WidgetNearby = {
  url: string
  /** "3 games around Austin" */
  headline: string
  /** "First at 6:00 PM · Grass 4s" */
  detail: string
}

export type NextGameWidgetProps = {
  v: 1
  /** APP_NAME, for the lock screen lines (the widget can't import it). */
  app: string
  /** The viewer's next game (going, hosting, waitlisted or requested), or null. */
  game: WidgetGame | null
  /** What's on around the viewer's city, for when there's no game. */
  nearby: WidgetNearby
  /** "Going", "Hosting", "Waitlist", "Requested": the line over the game. */
  label: string
}

export type WidgetTimelineEntryProps = { date: Date; props: NextGameWidgetProps }
