import { Platform, StyleSheet } from 'react-native'
import { theme } from './theme'
import { TAB_BAR } from './layout'

/** A text field's size: 16 on web (iOS Safari zooms the page on smaller fields, #641), its own on native. */
const fieldSize = (native: number) => (Platform.OS === 'web' ? theme.font.size.base : native)

const { colors, spacing, font, radius, shadow, fonts } = theme

/** Club page (#305): cover photo height and the avatar that overlaps its bottom edge. */
export const CLUB_COVER_HEIGHT = 200
export const CLUB_AVATAR_SIZE = 80

export const shared = StyleSheet.create({
  /** A two- or three-way switch (Tournaments Upcoming | Past, Scorekeeper Simple | Official): the chosen one outlined. */
  segments: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: theme.radius.full, backgroundColor: theme.colors.card },
  segment: { flex: 1, minHeight: 44, borderRadius: theme.radius.full, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.sm },
  // Choices as wide as their words, dropping to a second line when they run out of room (#605).
  segmentsFit: { flexWrap: 'wrap', borderRadius: 27 },
  segmentFit: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto', maxWidth: '100%', paddingHorizontal: theme.spacing.xs },
  segmentOn: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primaryText },
  segmentText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.base, color: theme.colors.subtext },
  segmentTextOn: { color: theme.colors.primaryText },


  // ─── Layout ───────────────────────────────────────────────
  screen:        { flex: 1, backgroundColor: colors.background },
  screenPadded:  { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  centered:      { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row:           { flexDirection: 'row', alignItems: 'center' },
  rowBetween:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  scrollContent: { padding: spacing.lg },
  /** Stack subpages (settings, etc.): less space under the nav header than full scrollContent. */
  scrollContentSubpage: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    paddingTop: spacing.xxs,
  },

  // ─── Cards ────────────────────────────────────────────────
  // No outline (the border is kept, transparent, so a state can still colour it).
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    ...shadow.card,
  },

  // ─── Typography ───────────────────────────────────────────
  heading:      { fontFamily: theme.fonts.display,       fontSize: font.size.xl,  color: colors.text },
  subheading:   { fontFamily: theme.fonts.displaySemiBold, fontSize: font.size.lg,  color: colors.text },
  body:         { fontFamily: theme.fonts.body,           fontSize: font.size.md,  color: colors.text, lineHeight: font.lineHeight.normal },
  caption:      { fontFamily: theme.fonts.body,           fontSize: font.size.sm,  color: colors.subtext },
  /** A section heading inside a settings subpage (e.g. Friends: Requests / Friends / Sent). */
  subpageSectionTitle: { fontFamily: theme.fonts.display, fontSize: font.size.lg, color: colors.text, marginTop: theme.spacing.lg, marginBottom: theme.spacing.sm },
  label:        { fontFamily: theme.fonts.bodyMedium,     fontSize: font.size.sm,  color: colors.subtext, marginBottom: spacing.xs },
  primaryText:  { fontFamily: theme.fonts.bodyMedium,     fontSize: font.size.md,  color: colors.primaryText },
  errorText:    { fontFamily: theme.fonts.body,           fontSize: font.size.sm,  color: colors.error, marginTop: spacing.xs },

  // ─── Inputs ───────────────────────────────────────────────
  input: {
    fontFamily: theme.fonts.body,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md + 2,
    fontSize: fieldSize(font.size.md),
    color: colors.text,
  },
  inputMultiline:  { height: 100, textAlignVertical: 'top' },
  inputError:      { borderColor: colors.error },
  inputErrorText:  { fontSize: font.size.sm, color: colors.error, marginTop: spacing.xs },
  inputContainer:  { marginBottom: spacing.md },

  // ─── Buttons ──────────────────────────────────────────────
  buttonBase:         { paddingVertical: spacing.md, paddingHorizontal: spacing.lg, minHeight: 48, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  buttonPrimary:      { backgroundColor: colors.primary },
  // The outline sits inside the padding (#798): 15 + 1 = the 16 pt every other variant has, so a
  // secondary is as tall as the primary or danger button beside it (it drew 52 pt beside 50).
  buttonSecondary:    { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.primary, paddingVertical: spacing.md - 1 },
  buttonDanger:       { backgroundColor: colors.dangerFill },
  buttonDisabled:     { opacity: 0.5 },
  buttonLabelPrimary: { fontFamily: theme.fonts.bodySemiBold, color: colors.white,   fontSize: font.size.md },
  buttonLabelSecondary: { fontFamily: theme.fonts.bodySemiBold, color: colors.primaryText, fontSize: font.size.md },

  // ─── Badges ───────────────────────────────────────────────
  badge:     { backgroundColor: colors.primary, borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  badgeFull: { backgroundColor: colors.error },
  badgeText: { color: colors.white, fontSize: font.size.sm, fontWeight: font.weight.semibold },

  // ─── Auth ─────────────────────────────────────────────────
  authLink:     { marginTop: spacing.md, alignItems: 'center' },
  authLinkText: { fontFamily: theme.fonts.bodySemiBold, color: colors.primaryText, fontSize: font.size.md },
  // Join intent (#229): the game a guest was joining, on the sign-up / sign-in card.
  joinContextCard: {
    borderWidth: 1, borderColor: colors.timeBorder, backgroundColor: colors.time,
    borderRadius: theme.radius.md, padding: spacing.md, gap: spacing.xs,
  },
  joinContextEyebrow: { fontFamily: theme.fonts.bodyMedium, fontSize: font.size.xs, color: colors.timeInk, letterSpacing: 0.5 },
  joinContextTitle: { fontFamily: theme.fonts.bodyMedium, fontSize: font.size.md, color: colors.text },
  joinContextMeta: { fontFamily: theme.fonts.body, fontSize: font.size.sm, color: colors.timeText },
  authLinkSubtle: { fontFamily: theme.fonts.body, color: colors.subtext, fontSize: font.size.md },
  // Sign in / sign up (Nov 2026 redesign, components/auth/AuthScreen): the app's page, a mark, a heading and the form.
  authPage:        { flex: 1, backgroundColor: colors.background },
  authPageNarrow:  { flexGrow: 1, paddingHorizontal: spacing.lg, alignItems: 'center' },
  authPageWide:    { flexGrow: 1, padding: spacing.xl, alignItems: 'center', justifyContent: 'center' },
  authWideRow:     { flexDirection: 'row', alignItems: 'center', gap: 56 },
  authBack: { alignSelf: 'flex-start' },
  /** A guest's footer on an event's Discussion tab: the line and a Sign in button, centred. */
  discussionSignIn: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  authForm:        { width: '100%', maxWidth: 400, gap: 14, paddingTop: spacing.sm },
  authFormWide:    { width: 400, gap: 14 },
  authBrandRow:    { flexDirection: 'row', alignItems: 'center', gap: 10 },
  authBeta:        { borderWidth: 1, borderColor: colors.timeBorder, backgroundColor: colors.primarySoft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  authBetaText:    { fontFamily: theme.fonts.bodyBold, fontSize: font.size.xs, letterSpacing: 1, color: colors.primaryText },
  authBetaOnPurple: { borderWidth: 1, borderColor: colors.onPrimaryLine, backgroundColor: colors.onPrimaryFill, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  authBetaTextOnPurple: { fontFamily: theme.fonts.bodyBold, fontSize: font.size.xs, letterSpacing: 1, color: colors.white },
  authIntro:       { alignItems: 'center', gap: 10, marginBottom: spacing.xs },
  authIntroWide:   { gap: 6 },
  authHeading:     { fontFamily: theme.fonts.display, fontSize: font.heading.xl, letterSpacing: -0.8, color: colors.text, textAlign: 'center' },
  authHeadingWide: { fontFamily: theme.fonts.display, fontSize: font.heading.xxl, letterSpacing: -1, color: colors.text },
  authSub:         { fontFamily: theme.fonts.body, fontSize: font.size.lgs, color: colors.subtext, textAlign: 'center' },
  authSubWide:     { fontFamily: theme.fonts.body, fontSize: font.size.lgs, color: colors.subtext },
  authTabs:        { flexDirection: 'row', padding: 4, borderRadius: radius.full, backgroundColor: colors.primarySoft },
  authTab:         { flex: 1, minHeight: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  authTabActive:   { backgroundColor: colors.card, ...shadow.sm },
  authTabText:     { fontFamily: theme.fonts.bodyBold, fontSize: font.size.lgs, color: colors.subtext },
  authTabTextActive: { color: colors.text },
  authGoogle: {
    minHeight: 52, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs,
  },
  /** Sign in with Apple (iPhone): the Google pill's height, shape and title size, Apple's colours (Dec 12 2026). */
  authApple:       { minHeight: 52, borderRadius: radius.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  authAppleBlack:  { backgroundColor: colors.black },
  authAppleWhite:  { backgroundColor: colors.white },
  authAppleLabelOnBlack: { color: colors.white },
  authAppleLabelOnWhite: { color: colors.black },
  authGoogleLabel: { flexShrink: 1, fontFamily: theme.fonts.bodySemiBold, fontSize: font.size.base, color: colors.text },
  authOr:          { flexDirection: 'row', alignItems: 'center', gap: 10 },
  authOrLine:      { flex: 1, height: 1, backgroundColor: colors.border },
  authOrText:      { fontFamily: theme.fonts.body, fontSize: font.size.smd, color: colors.subtext },
  authNameRow:     { flexDirection: 'row', gap: 10 },
  /** Inputs on the auth form sit in the form's gap, not their own margin. */
  authField:       { marginBottom: 0 },
  authFieldFlex:   { flex: 1, marginBottom: 0 },
  authLabelRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
  authLabelInRow:  { marginBottom: 0 },
  authForgot:      { fontFamily: theme.fonts.bodySemiBold, fontSize: font.size.smd, color: colors.primaryText },
  authCta:         { minHeight: 54, borderRadius: radius.full, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  authCtaLabel:    { fontFamily: theme.fonts.bodyBold, fontSize: font.size.lgm, color: colors.background },
  authTextLink:    { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  authStack:       { gap: 14 },
  authNote:        { fontFamily: theme.fonts.body, fontSize: font.size.md, color: colors.subtext, textAlign: 'center' },
  authError:       { fontFamily: theme.fonts.body, fontSize: font.size.sm, color: colors.error, textAlign: 'center' },
  authKeepBrowsing: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  authPanel: {
    width: 480, minHeight: 600, gap: spacing.xl, borderRadius: 32, padding: 40, overflow: 'hidden',
    backgroundColor: colors.coverOpen, justifyContent: 'space-between',
  },
  authPanelRing:   { position: 'absolute', right: -60, top: -60, width: 260, height: 260, borderRadius: radius.full, borderWidth: 32, borderColor: colors.onPrimaryLine, opacity: 0.5 },
  authPanelDot:    { position: 'absolute', right: 90, bottom: -80, width: 180, height: 180, borderRadius: radius.full, backgroundColor: colors.onPrimaryLine, opacity: 0.35 },
  authPanelBrand:  { flexDirection: 'row', alignItems: 'center', gap: 12 },
  authPanelWordmark: { fontFamily: theme.fonts.display, fontSize: font.heading.xl, letterSpacing: -1, color: colors.white },
  authPanelTitle:  { fontFamily: theme.fonts.display, fontSize: font.heading.hero, lineHeight: 48, letterSpacing: -1.4, color: colors.white },
  authPanelBody:   { marginTop: 14, fontFamily: theme.fonts.body, fontSize: font.size.lgm, lineHeight: 24, color: colors.onPrimaryStrong },

  // ─── Divider ──────────────────────────────────────────────
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },

  // ─── Pickers (create event) ───────────────────────────────
  pickerBox: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  pickerRow:     { flexDirection: 'row', alignItems: 'center' },
  pickerItem:    { alignItems: 'flex-start', gap: spacing.xs },
  pickerLabel:   { fontSize: font.size.xs, fontWeight: font.weight.medium, color: colors.subtext },
  /** Android's date and time buttons, and an unset date on iPhone. */
  pickerButton:  { minHeight: 44, justifyContent: 'center', gap: spacing.xs },
  pickerValue:   { fontFamily: theme.fonts.bodyMedium, fontSize: font.size.lgs, color: colors.text },
  pickerPlaceholder: { fontFamily: theme.fonts.bodyMedium, fontSize: font.size.lgs, color: colors.primaryText },
  pickerDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },

  // ─── Stepper (create event) ───────────────────────────────
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  stepperBtn:         { width: 56, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  stepperBtnDisabled: { opacity: 0.3 },
  stepperBtnText:     { fontSize: font.size.xl, color: colors.primaryText, fontWeight: font.weight.medium },
  stepperValue:       { flex: 1, textAlign: 'center', fontSize: font.size.md, fontWeight: font.weight.medium, color: colors.text },

  // ─── Attendee row (event detail) ──────────────────────────
  attendeeRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  removeButton:   { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.error },
  removeText:     { color: colors.error, fontSize: font.size.sm, fontWeight: font.weight.medium },

  // ─── Event card ───────────────────────────────────────────
  eventCardTitle: { flex: 1, marginRight: spacing.sm },
  eventCard:      { marginBottom: spacing.md },

  // ─── Tags ─────────────────────────────────────────────────
  tag:     { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full, backgroundColor: colors.primary + '18', borderWidth: 1, borderColor: colors.primary + '40' },
  tagText: { fontSize: font.size.xs, fontWeight: font.weight.medium, color: colors.primaryText },

  // ─── Floating actions ─────────────────────────────────────
  floatingButtonWrap: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg,
  },
  scrollContentWithFloatingButton: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl + spacing.xl,
  },

  // ─── Modal ────────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.overlay,
  },
  modalCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: 320,
    width: '85%',
    ...shadow.md,
  },
  modalEmoji:    { fontSize: theme.font.emoji.hero },
  modalTitle:    { fontSize: font.size.lg, fontWeight: font.weight.bold,   color: colors.text,    textAlign: 'center' },
  modalBody:     { fontSize: font.size.sm, fontWeight: font.weight.regular, color: colors.subtext, textAlign: 'center' },
  modalButton: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  modalButtonText: { color: colors.white, fontWeight: font.weight.medium, fontSize: font.size.md },

  // ─── Spacing helpers ──────────────────────────────────────
  mb_xs: { marginBottom: spacing.xs },
  mb_sm: { marginBottom: spacing.sm },
  mb_md: { marginBottom: spacing.md },
  mb_lg: { marginBottom: spacing.lg },
  mb_xl: { marginBottom: spacing.xl },
  mt_xs: { marginTop: spacing.xs },
  mt_sm: { marginTop: spacing.sm },
  mt_md: { marginTop: spacing.md },
  mt_lg: { marginTop: spacing.lg },
  mt_xl: { marginTop: spacing.xl },

  // ─── Team / player grid (shared by the event People & Cheers tabs) ───────
  playerGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  playerCell: { width: Platform.OS === 'web' ? '33.33%' : '50%', padding: 3 },
  // Grouped cheers notifications (#194).
  notificationChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  notificationChip: {
    fontSize: font.size.xs, fontWeight: font.weight.semibold, color: colors.timeInk, backgroundColor: colors.primarySoft,
    borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: 2, overflow: 'hidden',
  },
  // Player setup after sign-up (#156).
  welcomeBody: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  welcomeTitle: { fontFamily: fonts.display, fontSize: font.heading.lg, fontWeight: font.weight.bold, color: colors.text },
  welcomeLead: { fontSize: font.size.md, color: colors.subtextStrong, marginBottom: spacing.md, lineHeight: font.lineHeight.normal },
  welcomeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  welcomeOption: {
    minHeight: 44, justifyContent: 'center', borderRadius: radius.full, borderWidth: 1, borderColor: 'transparent',
    backgroundColor: colors.card, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, maxWidth: '100%',
    ...shadow.card,
  },
  welcomeOptionOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  welcomeOptionLabel: { fontSize: font.size.md, color: colors.text },
  welcomeHint: { fontSize: font.size.sm, color: colors.subtextStrong },
  welcomeOptionLabelOn: { fontWeight: font.weight.semibold, color: colors.timeInk },
  welcomeLevelRow: {
    minHeight: 56, borderRadius: radius.lg, borderWidth: 1, borderColor: 'transparent', backgroundColor: colors.card,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: 2, justifyContent: 'center',
    ...shadow.card,
  },
  welcomeLiveTag: {
    fontSize: font.size.xs, fontWeight: font.weight.semibold, color: colors.cool, borderWidth: 1, borderColor: colors.cool,
    borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: 2, overflow: 'hidden',
  },
  welcomeSkip: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  welcomeSkipText: { fontSize: font.size.md, color: colors.subtextStrong, fontWeight: font.weight.semibold },
  welcomeFooter: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
  welcomeDots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs },
  welcomeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  welcomeDotOn: { width: 20, backgroundColor: colors.primary },
  teamHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xs },
  // Team header chips (#149): average tier and setter count.
  teamSummaryChip: {
    fontSize: font.size.xs, fontWeight: font.weight.semibold, color: colors.timeInk,
    backgroundColor: colors.primarySoft, borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: 2, overflow: 'hidden',
  },
  teamSummaryChipSetter: { color: colors.cool, backgroundColor: colors.card },
  teamDot: { width: 8, height: 8, borderRadius: 4 },
  teamHeading: { fontSize: font.size.sm, fontWeight: font.weight.semibold },
  /** One bordered player/guest row (drag card in People, cheer card in Cheers). */
  playerCardShell: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
    ...shadow.card,
  },
  playerCardAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerCardAvatarInitial: {
    fontSize: theme.font.size.smd,
    fontWeight: font.weight.bold,
    letterSpacing: 0.5,
  },
  playerCardName: {
    fontSize: font.size.md,
    fontWeight: font.weight.medium,
    color: colors.text,
  },

  // ─── Update required screen ───────────────────────────────────────────────
  // ── External session card (Schelagg sessions in the Events feed) ─────────
  // TimePill: event start time, its own high-contrast colour
  timePill: {
    flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start',
    flexShrink: 1, maxWidth: '100%',
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: theme.radius.full,
    backgroundColor: theme.colors.time,
    borderWidth: 1, borderColor: theme.colors.timeBorder,
  },
  timePillLabel: {
    flexShrink: 1,
    fontFamily: theme.fonts.bodySemiBold, fontWeight: '800', fontSize: theme.font.size.lgs,
    color: theme.colors.timeInk, letterSpacing: -0.2,
  },
  timePillLabelLg: { fontSize: theme.font.size.lgm },
  // Weather on outdoor games (#165): card chip next to the TimePill, event page row.
  forecastChip: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
    paddingHorizontal: 9, paddingVertical: 4, borderRadius: theme.radius.full,
    borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.card,
  },
  forecastChipRain: { backgroundColor: theme.colors.cool + '14', borderColor: theme.colors.cool + '55' },
  forecastChipHeat: { backgroundColor: theme.colors.warm + '1F', borderColor: theme.colors.warm + '73' },
  forecastChipLabel: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.sm, color: theme.colors.subtextStrong },
  forecastChipLabelRain: { color: theme.colors.cool },
  forecastChipLabelHeat: { color: theme.colors.warm },
  forecastCells: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: theme.spacing.sm },
  forecastCell: {
    minWidth: 56, flexGrow: 0, alignItems: 'center', paddingVertical: 6, paddingHorizontal: 8,
    borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.background,
  },
  forecastCellInGame: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary },
  forecastCellTime: { fontSize: theme.font.size.xs, color: theme.colors.subtextStrong },
  forecastCellTemp: { fontFamily: theme.fonts.display, fontSize: theme.font.size.lgs, color: theme.colors.text },
  forecastCellPop: { fontSize: theme.font.size.xs, color: theme.colors.subtextStrong },
  /** Heading over a group of outside leagues / tournaments (ProgramSection). */
  // Party invite: a plain section title (Tournaments, Leagues), not an all-caps label.
  programSectionTitle: {
    fontFamily: theme.fonts.display,
    fontSize: theme.font.size.lg,
    color: theme.colors.text,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  programSectionTitleHot: { color: theme.colors.warning },
  // Outside games (sessions, tournaments, leagues): a plain card like every other, its time tile
  // in the venue's colour (`venueColor`). The dashed outline went with colour by venue (Dec 4 2026).
  externalCard: {
    backgroundColor: theme.colors.card,
    borderRadius: 20,
    padding: 14,
    marginBottom: theme.spacing.sm,
    flexDirection: 'row',
    gap: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    ...theme.shadow.card,
  },
  /** Text on a venue-coloured time tile or date block (CLUB_TILE_COLORS: white reads on each). */
  onVenueFill: { color: theme.colors.onPrimary },
  externalDateBlock: {
    width: 56,
    flexShrink: 0,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  externalDay: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: font.size.xs,
    letterSpacing: 1,
  },
  externalDate: {
    fontFamily: theme.fonts.display,
    fontSize: theme.font.heading.xl,
    lineHeight: 30,
    letterSpacing: -1.2,
  },
  /** A tournament's date block: month, every day it's on, and their weekdays. */
  programDateBlock: {
    minWidth: 68,
    flexShrink: 0,
    alignSelf: 'flex-start',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    backgroundColor: theme.colors.time,
    borderWidth: 1,
    borderColor: theme.colors.timeBorder,
  },
  programDateMonth: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: font.size.xs,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: theme.colors.timeInk,
  },
  programDateDays: {
    fontFamily: theme.fonts.display,
    fontSize: theme.font.heading.sm,
    lineHeight: 26,
    letterSpacing: -0.6,
    color: theme.colors.timeInk,
  },
  programDateWeekdays: {
    fontFamily: theme.fonts.body,
    fontSize: font.size.xs,
    color: theme.colors.timeInk,
  },
  /** "In 5 days · Sat, Nov 14 – Sun, Nov 15": the line that says when, on list cards. */
  programWhen: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: font.size.sm,
    color: theme.colors.text,
  },
  externalBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  externalKicker: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.xs,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: theme.colors.subtext,
  },
  externalTitle: {
    fontFamily: theme.fonts.displaySemiBold,
    fontSize: theme.font.size.lg,
    color: theme.colors.text,
  },
  externalMeta: {
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.sm,
    color: theme.colors.subtext,
  },
  /** Outside card: venue and kind, brighter than meta so it reads on the dark card (Dec 20 2026). */
  externalPlace: {
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.sm,
    color: theme.colors.subtextStrong,
  },
  /** Outside card: distance and price as chips under the venue line (Dec 20 2026). */
  externalFacts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  externalFactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primarySoft,
  },
  externalFactText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.sm, color: theme.colors.text },
  externalPriceChip: { backgroundColor: theme.colors.toastSuccessBg },
  externalPriceText: { color: theme.colors.success },
  /** Share on an outside card (#395): over its bottom-right corner, a sibling of the card's button. */
  outsideShare: {
    // A 44-pt touchable around a 36-pt circle that sits 8 pt inside the card's corner (#386 hit
    // area): a 44-pt circle crowded short cards and spilled over their edge (Nov 30 2026).
    position: 'absolute',
    right: theme.spacing.sm - 4,
    bottom: theme.spacing.sm - 4,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outsideShareCircle: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  externalSignup: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: theme.spacing.xs,
    minHeight: 32,
    paddingHorizontal: theme.spacing.sm + 2,
    // Half its height on one line; two lines of big text keep clear of the corners (#605).
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primarySoft,
  },
  /** What the last-mile check found: a new time (warning) or cancelled / gone (error). */
  externalFinding: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.sm,
    color: theme.colors.warning,
    marginTop: theme.spacing.xxs,
  },
  externalFindingCanceled: { color: theme.colors.error },
  /** The venue's note on an outside session card (#348): readable, not a warning. */
  externalNote: {
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.sm,
    lineHeight: 17,
    color: theme.colors.subtextStrong,
    marginTop: theme.spacing.xxs,
  },
  /** OutsideSessionSheet (#348). */
  sessionSheetKicker: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.xs,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: theme.colors.subtext,
  },
  sessionSheetTitle: {
    fontFamily: theme.fonts.display,
    fontSize: theme.font.heading.sm,
    color: theme.colors.text,
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.sm,
  },
  // Cheers (#626): two equal columns that fill the row to the gutter; a Party invite card until picked.
  cheerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  cheerTile: {
    flexBasis: '48%', flexGrow: 1,
    backgroundColor: theme.colors.card, borderRadius: theme.radius.lg, borderWidth: 1.5, borderColor: 'transparent',
    padding: theme.spacing.md, alignItems: 'center', gap: theme.spacing.xs, ...theme.shadow.card,
  },
  cheerTilePicked: { backgroundColor: theme.colors.primary + '12', borderColor: theme.colors.primary },
  cheerTileCapped: { opacity: 0.4 },
  sessionSheetRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderSoft,
  },
  sessionSheetRowMain: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.md,
    color: theme.colors.text,
  },
  sessionSheetRowSub: {
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.smd,
    color: theme.colors.subtext,
    marginTop: 2,
  },
  sessionSheetLink: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.smd,
    color: theme.colors.primaryText,
  },
  sessionSheetLinks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.lg },
  sessionSheetDates: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.xs },
  sessionSheetActions: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  sessionSheetFooter: {
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.xs,
    color: theme.colors.subtext,
    textAlign: 'center',
    marginTop: theme.spacing.md,
  },
  externalSignupLabel: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.sm,
    color: theme.colors.text,
  },
  /** ExternalProgramCard with a Scores & brackets strip under it: the card's bottom edge joins the strip. */
  /**
   * A card with a share button laid over it (#395): the wrapper takes the card's bottom margin,
   * so the button's corner is the card's corner (Nov 30 2026: with the margin inside the wrapper,
   * the button sat on the card's bottom edge).
   */
  externalCardWrap:   { marginBottom: theme.spacing.sm },
  /** Tall enough for the hide menu (⋯, top right) and the share button (bottom right) not to touch. */
  externalCardInWrap: { marginBottom: 0, minHeight: 104 },
  externalCardJoined: {
    marginBottom: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  /** LiveScoresLink: the strip under an outside tournament's card that opens its scores in vteam. */
  programScoresLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: 'transparent',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    backgroundColor: theme.colors.primarySoft,
  },
  programStripWords: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  programStripMiddle: { marginBottom: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  programFreeAgentAvatars: { flexDirection: 'row' },
  programFreeAgentLink: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.smd, color: theme.colors.primaryText },
  programScoresLinkLabel: {
    flex: 1,
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.smd,
    color: theme.colors.text,
  },
  // ── Tournament page: public read-only copy (#282) ────────────────────────
  tournamentPublicNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    backgroundColor: theme.colors.primarySoft,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  tournamentPublicNoteText: {
    flex: 1,
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.sm,
    color: theme.colors.text,
  },
  // ── Desktop Events feed: a busy day's "Show N more" ─────────────────────
  feedDayMore: {
    marginTop: theme.spacing.sm,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: theme.colors.fabMenuChipBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedDayMoreText: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.md,
    color: theme.colors.primaryText,
  },
  // ── Guest mode (SignInPrompt, SignInButton) ──────────────────────────────
  // Anchored from the top, not centred: every account-only tab shows its
  // prompt at the same height whatever its copy or extra link.
  signInPromptContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: theme.spacing.xl,
    paddingBottom: theme.spacing.xl,
    gap: theme.spacing.md,
    backgroundColor: theme.colors.background,
  },

  signInPromptStack: { width: '100%', alignItems: 'center', gap: theme.spacing.md },
  signInPromptCard: {
    width: '100%', maxWidth: 440, alignItems: 'center', gap: theme.spacing.md,
    padding: theme.spacing.xl, borderRadius: theme.radius.xl, backgroundColor: theme.colors.card, ...theme.shadow.card,
  },
  signInPromptIcon: {
    width: 64,
    height: 64,
    borderRadius: theme.radius.xl,
    backgroundColor: theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.xs,
  },
  signInPromptTitle: {
    fontFamily: theme.fonts.display,
    fontSize: theme.font.size.xl,
    color: theme.colors.text,
    textAlign: 'center',
  },
  signInPromptBody: {
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.md,
    lineHeight: theme.font.lineHeight.tight,
    color: theme.colors.subtext,
    textAlign: 'center',
    maxWidth: 320,
  },
  signInPromptActions: {
    width: '100%',
    maxWidth: 320,
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
  },
  // 40 like Host beside it on a guest's Events header (#798: the pair drew 38 and 40).
  signInButton: {
    minHeight: 40,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInButtonLabel: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.md,
    color: theme.colors.white,
  },
  // Update required (Dec 12 2026): icon, title and body in the middle, the button at the bottom.
  updateRequiredContainer: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    backgroundColor: theme.colors.background,
  },
  updateRequiredMiddle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.md },
  updateRequiredIcon: { width: 96, height: 96, borderRadius: 24 },
  updateRequiredTitle: {
    fontFamily: theme.fonts.display,
    fontSize: theme.font.size.xl,
    color: theme.colors.text,
    textAlign: 'center',
    marginTop: theme.spacing.sm,
  },
  updateRequiredBody: {
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.base,
    lineHeight: 23,
    color: theme.colors.subtextStrong,
    textAlign: 'center',
    maxWidth: 320,
  },
  updateRequiredFooter: { alignSelf: 'stretch', alignItems: 'center', gap: theme.spacing.sm, maxWidth: 480, width: '100%' },
  updateRequiredVersion: {
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.sm,
    color: theme.colors.subtext,
    textAlign: 'center',
  },

  // ═══ UI primitives (components/ui) ═══════════════════════════════════════
  // Values are lifted from the hand-built versions in the screens so adopting
  // a primitive in Phase B does not change how anything looks.

  // ── Button extensions ─────────────────────────────────────
  buttonGhost:        { backgroundColor: 'transparent' },
  buttonSm:           { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, minHeight: 36 },
  /** Toolbar button: sm padding, ≥44pt touch target (CLAUDE.md UI rule). */
  buttonTouch:        { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, minHeight: 44 },
  buttonAuto:         { alignSelf: 'flex-start' },
  buttonWithIcon:     { flexDirection: 'row', gap: spacing.xs + 2 },
  buttonLabelSm:      { fontSize: font.size.smd },

  // ── Chip (feed filter chips) ──────────────────────────────
  chipTouch: { minHeight: 44, justifyContent: 'center' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipActive:      { backgroundColor: colors.primary, borderColor: colors.primary },
  /** Clubs-style active state: 14% primary wash instead of a solid fill. */
  chipActiveTint:  { backgroundColor: colors.primary + '24', borderColor: colors.primary },
  chipLabel: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.smd,
    fontWeight: font.weight.semibold,
    color: colors.subtextStrong,
  },
  chipLabelActive:     { color: colors.onPrimary },
  chipLabelActiveTint: { color: colors.primaryText },

  // ── IconButton (notifications bell, etc.) ─────────────────
  iconButton: {
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonDot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.hot,
    borderWidth: 1.5,
    borderColor: colors.card,
  },

  // ── ScreenHeader ──────────────────────────────────────────
  // A fixed minimum height with centred contents: a right slot up to 44 pt
  // (icon buttons, Create, Sign in) never moves the title, so switching tabs
  // doesn't make it jump (scripts/shots/alignment-flow.mjs checks).
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44 + spacing.md + 4 + spacing.sm,
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    rowGap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md + 4,
    paddingBottom: spacing.sm,
  },
  // The title never shrinks (Dec 4 2026: "Eve…" beside Sign in and Host on an iPhone with large
  // text); when the right slot doesn't fit beside it, the slot wraps under it (screenHeader wraps).
  // Title and right slot each sit on a fixed 44-pt line: a wrapping row is as tall as its tallest
  // item, so Chat's taller New button moved its title 2-3 px below Events and Clubs (Dec 5 2026).
  screenHeaderText:  { flexShrink: 1, maxWidth: '100%', minHeight: 44, justifyContent: 'center' },
  // ScreenHeader `compact` (Settings): Back pill | centred title | right slot, one row.
  screenHeaderCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
    minHeight: 60,
  },
  screenHeaderCompactSide: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  screenHeaderCompactTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: theme.fonts.display,
    fontSize: theme.font.size.lg,
    color: theme.colors.text,
  },
  // Settings rows (Party invite layout): optional icon tile, label and subtitle, a control on the right.
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    minHeight: 56,
    paddingVertical: theme.spacing.sm,
  },
  settingRowIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  settingRowLabel: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.text },
  screenHeaderKicker: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: font.size.xs,
    fontWeight: font.weight.semibold,
    letterSpacing: 1.2,
    color: colors.subtext,
    textTransform: 'uppercase',
  },
  screenHeaderTitle: {
    fontFamily: theme.fonts.display,
    fontSize: theme.font.heading.xxl,
    lineHeight: 34,
    letterSpacing: -1.2,
    color: colors.text,
    marginTop: 2,
  },
  screenHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, height: 44 },
  // BackButton (#377): a 44-pt target on every surface (hitSlop does nothing on the web). Fixed
  // height: the chevron's icon font loads late on web and used to grow the row, moving the screen (#288).
  backRow:           { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', height: 44, minWidth: 44, paddingRight: spacing.sm },
  // A text action in a ScreenHeader's right slot ("Read all"): 44 pt tall like the Back row.
  headerTextAction:      { height: 44, justifyContent: 'center', paddingHorizontal: spacing.xs },
  headerTextActionLabel: { fontFamily: theme.fonts.bodySemiBold, fontSize: font.size.sm, color: colors.primaryText },
  screenHeaderBack:  { marginLeft: spacing.lg - spacing.xs, marginTop: spacing.xs },
  screenHeaderBackLabel: { fontFamily: theme.fonts.bodyMedium, fontSize: font.size.md, color: colors.primaryText },

  // ── EmptyState / ScreenState ──────────────────────────────
  emptyState:       { alignItems: 'center', paddingTop: spacing.xxl, paddingHorizontal: spacing.lg, gap: spacing.sm },
  emptyStateBody:   { textAlign: 'center', maxWidth: 320 },
  // "Get a reminder?" under You're going on a game page (#189, WebPushNudge).
  webPushNudge: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginTop: theme.spacing.sm,
    paddingLeft: theme.spacing.md, borderRadius: theme.radius.md, backgroundColor: theme.colors.primarySoft,
  },
  webPushNudgeAction: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.sm },
  emptyStateAction: { fontSize: font.size.sm, color: colors.primaryText, fontWeight: font.weight.medium },
  // EventDetailSkeleton: placeholders in the event page's final layout
  skeletonBlock: { backgroundColor: theme.colors.card, borderRadius: 20 },
  /** "Load earlier comments" at the top of a discussion: full-width, 44pt touch target. */
  loadEarlierButton: {
    minHeight: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center',
    paddingHorizontal: theme.spacing.md, marginBottom: theme.spacing.xs,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer', touchAction: 'manipulation' } as object) : null),
  },
  loadEarlierLabel: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.primaryText },
  /** Host form while a cold edit link loads: one field-shaped block. */
  skeletonField: { height: 48, borderRadius: 12, backgroundColor: theme.colors.card },
  skeletonLabel: { width: 96, height: 10, borderRadius: 5, backgroundColor: theme.colors.card, marginBottom: 8 },
  /** Chat (web): "New messages" pill over the list while scrolled up. */
  chatNewMessagesPill: {
    position: 'absolute', bottom: theme.spacing.md, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44,
    paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary, ...theme.shadow.md,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer', touchAction: 'manipulation' } as object) : null),
  },
  chatTimeHeader: {
    textAlign: 'center',
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.xs,
    color: theme.colors.subtext,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  chatNewMessagesLabel: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.onPrimary },
  chatListEdge: { alignItems: 'center', justifyContent: 'center', minHeight: theme.spacing.md, paddingVertical: theme.spacing.xs },
  // EventHero's height with a one-line title (18 padding, pills, title, location), so the
  // page doesn't move 8 px when the event lands on a cold link (#306).
  /** Same height as EventHero's cover, so the loaded page doesn't move. */
  skeletonHero: { minHeight: 200, backgroundColor: theme.colors.card },
  // ─── Event page (Party invite): cover, then When / Where, Who's in, host note, chips ───
  eventHero: {
    minHeight: 200, paddingHorizontal: 20, paddingBottom: 20, gap: 8,
    justifyContent: 'flex-end', overflow: 'hidden', position: 'relative',
  },
  eventHeroRing: {
    position: 'absolute', right: -60, top: -40, width: 260, height: 260, borderRadius: radius.full,
    borderWidth: 30, borderColor: colors.onPrimaryLine, opacity: 0.5,
  },
  eventHeroDot: {
    position: 'absolute', left: -40, bottom: -70, width: 180, height: 180, borderRadius: radius.full,
    backgroundColor: colors.onPrimaryLine, opacity: 0.35,
  },
  /** Back and the page's actions floating over a cover (#623: the tournament page, like the event page's). */
  coverActions: { position: 'absolute', left: spacing.md, right: spacing.md, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  coverActionsRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  /** Settings → Display's text size slider (#605): small A, the track with a stop per size, big A. */
  textSizeSlider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  textSizeEndSmall: { fontFamily: fonts.bodySemiBold, fontSize: font.size.sm, color: colors.subtext },
  textSizeEndBig: { fontFamily: fonts.bodySemiBold, fontSize: font.size.xl, color: colors.text },
  textSizeTrackArea: { flex: 1, height: 44, justifyContent: 'center', marginHorizontal: spacing.sm },
  textSizeTrack: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  textSizeTrackFill: { height: 6, backgroundColor: colors.primary },
  textSizeStopHit: { position: 'absolute', top: 0, width: 44, height: 44, marginLeft: -22, alignItems: 'center', justifyContent: 'center' },
  textSizeStop: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.border },
  textSizeStopOn: { backgroundColor: colors.primary },
  textSizeThumb: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.white, borderWidth: 3, borderColor: colors.primary, ...shadow.card },
  eventHeroChip: { alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: colors.white },
  eventHeroChipText: { fontFamily: fonts.bodyBold, fontSize: font.size.sm },
  /** "Saved 2 h ago" on a game's cover while offline (#556): white on a dark veil reads on every cover colour. */
  eventHeroNote: { alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: colors.black + '8C' },
  eventHeroNoteText: { fontFamily: fonts.bodySemiBold, fontSize: font.size.sm, color: colors.white },
  eventHeroTitle: { fontFamily: fonts.display, fontSize: font.heading.xxl, lineHeight: 38, letterSpacing: -1, color: colors.white },
  /** A phone held sideways: chip and title in one row between Back and the page's actions, which float over it. */
  eventHeroShort: { minHeight: 68, paddingTop: 6, paddingBottom: 6, paddingLeft: 72, paddingRight: 230, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },
  eventHeroShortChip: { alignSelf: 'center', maxWidth: '50%', flexShrink: 1 },
  eventHeroShortTitle: { flex: 1, minWidth: 0, fontSize: font.heading.sm, lineHeight: 26, letterSpacing: 0 },
  evPairRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  evTile: { flex: 1, minWidth: 0, backgroundColor: colors.card, borderRadius: 18, padding: 14, gap: 6, alignItems: 'flex-start' },
  evIconTile: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  evTileMain: { fontFamily: fonts.bodyBold, fontSize: font.size.base, color: colors.text },
  evTileSub: { fontFamily: fonts.body, fontSize: font.size.smd, color: colors.subtext, flexShrink: 1 },
  evTileLink: { marginTop: -6, marginBottom: -8, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 }, // 44-pt tap, laid out as 28 (#386)
  evTileLinkText: { fontFamily: fonts.bodySemiBold, fontSize: font.size.md, color: colors.primaryText },
  evCard: { backgroundColor: colors.card, borderRadius: 18, padding: 14, gap: 10, marginBottom: 12 },
  evCardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  evCount: { flex: 1, fontFamily: fonts.display, fontSize: font.heading.sm, color: colors.text },
  evCountOf: { fontFamily: fonts.bodyMedium, fontSize: font.size.md, color: colors.subtext },
  evSpotsPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full },
  evSpotsText: { fontFamily: fonts.bodyBold, fontSize: font.size.sm },
  evBar: { height: 6, borderRadius: radius.full, backgroundColor: colors.borderSoft, overflow: 'hidden' },
  evBarFill: { height: 6, borderRadius: radius.full },
  evWhoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  evCardTitle: { fontFamily: fonts.bodyBold, fontSize: font.size.base, color: colors.text },
  evCardBody: { fontFamily: fonts.body, fontSize: font.size.md, color: colors.text },
  evCardMeta: { fontFamily: fonts.body, fontSize: font.size.md, color: colors.subtext },
  evCardMetaFull: { color: colors.error },
  /** Running late (#800): the minute chips, and "Sent to Maya · Undo". */
  runningLateChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  runningLateSent: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  runningLateUndo: { fontFamily: fonts.bodySemiBold, fontSize: font.size.md, color: colors.primaryText },
  evStatusPill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full, backgroundColor: colors.success + '1A' },
  evStatusPillWait: { backgroundColor: colors.warning + '1A' },
  evStatusText: { fontFamily: fonts.bodySemiBold, fontSize: font.size.sm, color: colors.success },
  evStatusTextWait: { color: colors.warning },
  evHostRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  evHostWho: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  evMessage: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  evMessageText: { fontFamily: fonts.bodySemiBold, fontSize: font.size.sm, color: colors.text },
  evMore: { alignSelf: 'flex-start', minHeight: 44, minWidth: 44, marginVertical: -8, justifyContent: 'center' }, // 44-pt tap, laid out as 28 (#386)
  evNote: { fontFamily: fonts.body, fontSize: font.size.md, lineHeight: 21, color: colors.subtextStrong },
  evChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  evChip: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', gap: 5, paddingHorizontal: 11, paddingVertical: 7, borderRadius: radius.full },
  evChipText: { flexShrink: 1, fontFamily: fonts.bodySemiBold, fontSize: font.size.md, color: colors.primaryText },
  /** The event footer's buttons: pills, as tall as the +1 guest button beside them. */
  evFooterButton: { minHeight: 52, borderRadius: radius.full },
  // RefreshControl.web: pull-to-refresh wrapper and its spinner
  pullWrapper: { position: 'relative' },
  // DocPullToRefresh: zero-size in-flow anchor; its indicator is pinned to the viewport
  pullAnchor: { height: 0, overflow: 'visible' },
  pullIndicatorFixed: { position: 'fixed' as 'absolute', top: 0, left: '50%', marginLeft: -18, alignSelf: undefined },
  pullIndicator: {
    position: 'absolute', top: 0, alignSelf: 'center', zIndex: 10,
    width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border,
  },
  screenStateCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  screenStateSpinner: { marginTop: spacing.xl },

  // ── ConfirmDialog ─────────────────────────────────────────
  /** Centering wrapper; the scrim is a sibling Pressable (see ConfirmDialog) so it can be tapped to dismiss. */
  modalOverlayPlain: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  dialogCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.xl,
    width: 320,
    maxWidth: '92%',
    flexShrink: 1,
    gap: spacing.md,
    zIndex: 1,
  },
  /** What a dialog asks scrolls when it's too tall; its buttons stay (big text, a small phone, the keyboard up). */
  dialogBodyScroll:   { flexGrow: 0, flexShrink: 1 },
  dialogBodyContent:  { gap: spacing.md },
  dialogTitle:   { fontSize: font.size.lg, fontWeight: font.weight.semibold, color: colors.text },
  dialogBody:    { fontSize: font.size.sm, color: colors.subtext },
  dialogActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  dialogAction:  { flex: 1 },

  // ── BottomSheet ───────────────────────────────────────────
  sheetRoot:     { flex: 1, justifyContent: 'flex-end' },
  /** Phones: the page dims behind a sheet, so the sheet stands apart from it (Dec 3 2026). */
  sheetScrim:    { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheetScrimTap: { flex: 1, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
  sheetCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: spacing.lg,
    ...theme.shadow.sheet,
  },
  /** A tall sheet stops under the dimmed strip (`sheetScrimTap`'s minHeight) and its body scrolls. */
  sheetCardFits:    { flexShrink: 1, paddingBottom: 0 },
  /** Edge to edge, so rows that reach the sheet's edges aren't cut by the scroller. */
  sheetBody:        { flexGrow: 0, flexShrink: 1, marginHorizontal: -spacing.lg },
  sheetBodyContent: { paddingHorizontal: spacing.lg },
  /** Under a title the scroller starts where the title's margin does, so a first line pulled up to it (the leave sheet's) isn't cut. */
  sheetBodyTitled:        { marginTop: -spacing.md },
  sheetBodyContentTitled: { paddingTop: spacing.md },
  /** Wide web: the same sheet as a centred dialog (BottomSheet). */
  sheetDialogRoot:     { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  sheetDialogBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.overlay },
  sheetDialogCard: {
    width: '100%',
    maxHeight: '90%',
    backgroundColor: colors.card,
    borderRadius: radius.sheet,
    overflow: 'hidden',
    ...theme.shadow.card,
  },
  sheetDialogHeader:  { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.sm, paddingTop: spacing.sm },
  sheetDialogTitle:   { flex: 1, marginBottom: 0 },
  sheetDialogBody:    { flexGrow: 0 },
  sheetDialogContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  sheetDialogContentUntitled: { paddingTop: spacing.lg, paddingRight: spacing.lg + 44 },
  sheetDialogCloseCorner: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  /** SheetGrabber: the bar and the title under it are one strip to drag the sheet down by. */
  sheetGrabZone: { alignSelf: 'stretch', minHeight: 44 },
  /** In a sheet padded `spacing.lg` (BottomSheet, the club post composer): the strip reaches its edges. */
  sheetGrabZoneLg: { marginTop: -spacing.lg, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg },
  /** The bar's own tap target ("Close sheet"): 44 pt tall like every control. */
  sheetGrabBarHit: { alignSelf: 'center', minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  sheetTitle: {
    fontFamily: theme.fonts.displaySemiBold,
    fontSize: font.size.lg,
    color: colors.text,
    marginBottom: spacing.md,
  },
  /** One tappable row in an action sheet (People-tab ⋯ menu). 44pt minimum. */
  sheetOption: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  sheetOptionActive:      { backgroundColor: colors.background },
  sheetOptionText:        { fontSize: font.size.md, fontWeight: font.weight.medium, color: colors.text },
  sheetOptionDestructive: { color: colors.error },
  /** Consequential but reversible (roster: Mark as no-show). */
  sheetOptionCaution:     { color: colors.warm },
  sheetOptionSubtitle:    { fontSize: font.size.sm, color: colors.subtext, marginTop: 2 },
  /** Roster card of a player the host flagged as a no-show (#151). */
  playerCardNoShow:       { borderColor: colors.error + '99', backgroundColor: colors.error + '0F' },
  noShowBadge: {
    alignSelf: 'flex-start', marginTop: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.full,
    backgroundColor: colors.error + '1A', borderWidth: 1, borderColor: colors.error + '40',
  },
  noShowBadgeText:        { fontSize: font.size.xs, fontWeight: font.weight.semibold, color: colors.error },
  /** A player running late (#800): "10 min late" on their roster card, in the warning colour. */
  lateBadge: {
    alignSelf: 'flex-start', marginTop: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.full,
    backgroundColor: colors.warning + '1A', borderWidth: 1, borderColor: colors.warning + '40',
  },
  lateBadgeText:          { fontSize: font.size.xs, fontWeight: font.weight.semibold, color: colors.warning },
  /** One-line note above the roster (host, during the no-show window). */
  rosterNote: {
    padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.timeBorder,
    backgroundColor: colors.primarySoft, marginBottom: spacing.sm,
  },
  rosterNoteText:         { fontSize: font.size.sm, color: colors.subtextStrong },
  /** The flagged player's own card on Details. */
  noShowCard: {
    borderRadius: radius.lg, borderWidth: 1, borderColor: colors.warm + '66', backgroundColor: colors.warm + '12',
    padding: spacing.md, marginBottom: spacing.md, gap: spacing.sm,
  },
  /** Glyph-only corner trigger on a roster card (⋯): the icon stays small, the hit area is 44pt. */
  rowMenuTrigger: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ─── People tab pieces (#332, components/event/people) ───────────────────
  peopleCellHalf:         { width: '50%' },
  peopleCellFull:         { width: '100%' },
  peopleCardRow:          { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  peopleCardGrab:         { flex: 1, minWidth: 0 },
  peopleCardText:         { flex: 1, minWidth: 0 },
  peopleCardDetail:       { fontSize: font.size.xs, color: colors.subtext, marginTop: 1 },
  peopleCardGuestDetail:  { fontSize: font.size.xs, color: colors.subtext, lineHeight: 14 },
  peopleCardDimmed:       { opacity: 0.45 },
  peopleCardCorner:       { zIndex: 2, elevation: 2 },
  peopleCardRemove:       { padding: 4 },
  peoplePaidBadge: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 3, gap: 2,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.full,
    backgroundColor: colors.success + '1A', borderWidth: 1, borderColor: colors.success + '40',
  },
  peoplePaidBadgeText:    { fontSize: font.size.xs, fontWeight: font.weight.semibold, color: colors.success },
  peopleStepper:          { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  peopleStepBtn: {
    width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center',
  },
  peopleStepBtnDisabled:  { opacity: 0.35 },
  peopleStepBtnText:      { fontSize: font.size.lg, color: colors.primaryText, lineHeight: 22 },
  peopleStepLabel: {
    fontSize: font.size.md, fontWeight: font.weight.medium, color: colors.text, minWidth: 20, textAlign: 'center',
  },
  peopleHeaderRight:      { flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1, alignItems: 'center', gap: spacing.sm },
  peopleModeRow:          { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  peoplePaidSummary:      { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm },
  peopleDropZone:         { borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent', padding: spacing.xs },
  peopleDropZoneActive:   { backgroundColor: colors.subtext + '12', borderColor: colors.subtext + '40' },
  peopleTeams:            { gap: spacing.sm },
  peopleTeamChips:        { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginLeft: 'auto' },
  peopleTeamEmpty:        { paddingHorizontal: spacing.xs, paddingBottom: spacing.xs },
  peopleSplitWarning:     { marginTop: spacing.sm, color: colors.error },
  peopleTeamActions:      { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  peopleList:             { gap: spacing.xs },
  peopleListRow:          { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  peopleListMain:         { flex: 1, minWidth: 0 },
  peopleListDetail:       { marginTop: 2 },
  peopleListPlace:        { minWidth: 20, fontWeight: font.weight.semibold, color: colors.primaryText },
  peopleApprove: {
    paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, backgroundColor: colors.success, borderRadius: radius.md,
  },
  peopleApproveWaitlist: {
    paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, backgroundColor: colors.primary, borderRadius: radius.md,
  },
  peopleDeny: {
    paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, backgroundColor: colors.error + '18',
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.error + '40',
  },
  peopleActionText:       { color: colors.white, fontSize: font.size.sm, fontWeight: font.weight.medium },
  peopleDenyText:         { color: colors.error, fontSize: font.size.sm, fontWeight: font.weight.medium },
  peopleListGuestName:    { flex: 1 },

  // ─── Court queue for open play (#333) ───────────────────────────────────
  courtCard:              { gap: spacing.sm, marginBottom: spacing.md },
  courtHeader:            { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  courtHeaderNote:        { fontFamily: theme.fonts.body, fontSize: font.size.xs, color: colors.subtextStrong },
  courtBox:               { backgroundColor: colors.background, borderRadius: radius.md, padding: spacing.sm, gap: spacing.sm },
  courtRow:               { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  courtLabel:             { fontFamily: theme.fonts.bodySemiBold, fontSize: font.size.sm, color: colors.subtextStrong },
  courtVs:                { fontFamily: theme.fonts.body, fontSize: font.size.sm, color: colors.subtext },
  courtTeam:              { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  courtTeamName:          { fontFamily: theme.fonts.bodyBold, fontSize: font.size.md, color: colors.text },
  courtDot:               { width: 10, height: 10, borderRadius: 5 },
  courtStreak: {
    fontFamily: theme.fonts.bodySemiBold, fontSize: font.size.xs, color: colors.timeInk, backgroundColor: colors.time,
    // Round ends on one line; on several (big text) corners that don't cut the words (#605).
    borderRadius: radius.md, paddingHorizontal: spacing.sm, paddingVertical: 2, overflow: 'hidden',
  },
  courtButtons:           { flexDirection: 'row', gap: spacing.sm },
  courtQueueRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44,
    paddingHorizontal: spacing.sm, borderRadius: radius.md, backgroundColor: colors.background,
  },
  courtQueueRowMine:      { borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primarySoft },
  courtQueuePlace:        { fontFamily: theme.fonts.bodyBold, minWidth: 20, color: colors.primaryText },
  courtSpacer:            { flex: 1 },
  courtQueueNote:         { fontFamily: theme.fonts.bodySemiBold, fontSize: font.size.xs, color: colors.primaryText },
  courtBanner: {
    borderWidth: 1, borderColor: colors.timeBorder, backgroundColor: colors.primarySoft, borderRadius: radius.md,
    padding: spacing.sm, gap: 2, marginBottom: spacing.sm,
  },
  courtBannerTitle:       { fontFamily: theme.fonts.bodySemiBold, fontSize: font.size.md, color: colors.text },
  courtBannerSub:         { fontFamily: theme.fonts.body, fontSize: font.size.sm, color: colors.subtextStrong },
  courtTally:             { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  courtTallyItem:         { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  courtSheetBody:         { gap: spacing.md, paddingBottom: spacing.md },
  courtSheetOptions:      { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },

  // ── Wrapping row of Chips (forms) ─────────────────────────
  // Game recap (#227): the footer on a finished game and the "Your game" card.
  recapFooter: {
    bottom: 0, left: 0, right: 0, flexDirection: 'row', gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm,
    backgroundColor: theme.colors.background, borderTopWidth: 1, borderTopColor: theme.colors.border,
  },
  recapStats: { flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.sm },
  recapStat: { flex: 1, minWidth: 0 },
  recapStatValue: { fontFamily: theme.fonts.display, fontSize: theme.font.size.xl, fontWeight: theme.font.weight.bold, color: theme.colors.text },
  // Club polls (#175): the block inside a post, its option rows and the composer rows.
  pollBlock: { marginTop: theme.spacing.sm, gap: theme.spacing.xs },
  pollMetaRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, flexWrap: 'wrap' },
  pollTag: {
    fontFamily: theme.fonts.body, fontSize: theme.font.size.xs, fontWeight: theme.font.weight.semibold, color: theme.colors.primaryText,
    backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.sm, paddingHorizontal: theme.spacing.sm, paddingVertical: 2, overflow: 'hidden',
  },
  pollRowWrap: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, marginTop: theme.spacing.xs },
  pollRow: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: 44,
    paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, overflow: 'hidden',
  },
  pollRowMine: { borderColor: theme.colors.primary },
  pollRowWinner: { borderColor: theme.colors.medalGold },
  pollBar: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: theme.colors.primarySoft },
  pollCount: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pollAction: { minHeight: 44, justifyContent: 'center' },
  pollDraftRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  pollSwitchRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, minHeight: 44 },
  // Search (#176): the box at the top, and host / club / recent rows.
  searchField: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm,
    borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md, minHeight: 44, backgroundColor: theme.colors.card,
  },
  // minWidth 0: a web <input> otherwise keeps ~20 characters of width and pushes a 320px page sideways.
  searchFieldInput: { flex: 1, minWidth: 0, fontFamily: theme.fonts.body, fontSize: theme.font.size.base, color: theme.colors.text, paddingVertical: theme.spacing.sm },
  searchResultRow: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, minHeight: 56,
    paddingVertical: theme.spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border,
  },
  searchSeeAll: { minHeight: 44, justifyContent: 'center' },
  searchRecentRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: 44 },
  chipRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs, marginTop: theme.spacing.xs, marginBottom: theme.spacing.xs },
  // Settings → Notifications: example of the reminder a player will get.
  reminderPreview: {
    marginTop: theme.spacing.sm,
    padding: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 2,
  },
  reminderPreviewTitle: { fontFamily: theme.fonts.bodySemiBold, fontWeight: '600', fontSize: theme.font.size.md, color: theme.colors.text },
  // Secondary text on settings cards and in the inbox: `caption`/`label` in a colour that passes WCAG AA there.
  captionStrong: { fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtextStrong },
  labelStrong: { fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.sm, color: theme.colors.subtextStrong, marginBottom: theme.spacing.xs },

  // ── One-time banner (components/ui/OneTimeBanner) ────────
  oneTimeBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
    paddingLeft: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    paddingRight: theme.spacing.xs,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.card,
  },
  /** The App Store nudge (UpdateBanner): the banner's look, its button centred on the row. */
  updateBanner: { alignItems: 'center' },
  oneTimeBannerText: { flex: 1, paddingVertical: theme.spacing.sm, gap: theme.spacing.xxs },
  oneTimeBannerTitle: { color: theme.colors.text, fontSize: theme.font.size.smd, fontFamily: theme.fonts.bodySemiBold },
  oneTimeBannerBody: { color: theme.colors.subtext, fontSize: theme.font.size.sm, fontFamily: theme.fonts.body, lineHeight: 18 },
  /** The banner's link (e.g. "Check out our tour"): text-styled, but a full 44pt touch target. */
  oneTimeBannerAction: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: -theme.spacing.xs, marginBottom: -theme.spacing.sm },
  oneTimeBannerActionText: { color: theme.colors.primaryText, fontSize: theme.font.size.smd, fontFamily: theme.fonts.bodySemiBold, textDecorationLine: 'underline' },

  // ── Guided tour overlay (components/tour/TourOverlay) ─────
  tourRoot: { ...StyleSheet.absoluteFill, zIndex: 1000, elevation: 1000 },
  tourScrim: { position: 'absolute', backgroundColor: theme.colors.tourScrim },
  tourRing: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
  },
  tourCard: {
    position: 'absolute',
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.xs,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.xs,
    shadowColor: theme.colors.black,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 12,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : {}),
  },
  tourArrow: {
    position: 'absolute',
    width: 14,
    height: 14,
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    transform: [{ rotate: '45deg' }],
  },
  tourArrowUp: { top: -7, borderTopWidth: 1, borderLeftWidth: 1 },
  tourArrowDown: { bottom: -7, borderBottomWidth: 1, borderRightWidth: 1 },
  tourCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  tourProgress: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  tourDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.border },
  tourDotActive: { width: 16, backgroundColor: theme.colors.primary },
  tourStepCount: { marginLeft: theme.spacing.xs, color: theme.colors.subtext, fontSize: theme.font.size.sm, fontFamily: theme.fonts.bodyMedium },
  tourSkip: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center', marginRight: -theme.spacing.xs, paddingHorizontal: theme.spacing.xs },
  tourSkipText: { color: theme.colors.subtext, fontSize: theme.font.size.md, fontFamily: theme.fonts.bodyMedium },
  tourTitle: { color: theme.colors.text, fontSize: theme.font.size.lg, fontFamily: theme.fonts.display, letterSpacing: -0.2 },
  tourBody: { color: theme.colors.subtext, fontSize: theme.font.size.md, fontFamily: theme.fonts.body, lineHeight: 20 },
  tourActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: theme.spacing.sm, marginTop: theme.spacing.sm },

  // ── Events feed: refresh failed, showing older events ─────
  feedStaleNotice: {
    minHeight: 44,
    justifyContent: 'center',
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.warning,
    backgroundColor: theme.colors.card,
  },
  /** Mobile: the notice sits outside the padded list column. */
  feedStaleNoticeMobile: { marginHorizontal: theme.spacing.lg },
  feedStaleNoticeText: { color: theme.colors.warning, fontSize: theme.font.size.sm, fontFamily: theme.fonts.bodyMedium },

  // ── Create (+) menu (components/CreateMenuList) ──────────
  createMenuSection: { gap: theme.spacing.sm },
  createMenuPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    minHeight: 52,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.background,
  },
  createMenuLabel: { fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.md, color: theme.colors.text },

  // ── Book a court (app/(app)/book.tsx, components/book) ─────
  /** Lines up with ScreenHeader's own lg inset. */
  bookContent: { paddingHorizontal: theme.spacing.lg, gap: theme.spacing.md },
  bookIntro: {
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.md,
    lineHeight: 20,
    color: theme.colors.subtext,
  },
  bookDayStrip: { gap: theme.spacing.sm, paddingVertical: theme.spacing.xxs },
  bookDay: {
    width: 58,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer', touchAction: 'manipulation' } as object) : null),
  },
  bookDayActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  bookDayDow: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.xs,
    letterSpacing: 0.4,
    color: theme.colors.subtext,
  },
  bookDayDate: { fontFamily: theme.fonts.display, fontSize: theme.font.size.lg, color: theme.colors.text },
  bookDayTextActive: { color: theme.colors.onPrimary },
  bookDayDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
  bookDayDotFree: { backgroundColor: theme.colors.cool },
  bookDayDotOnActive: { backgroundColor: theme.colors.onPrimary },
  bookChips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  bookFreshness: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.xs + 2 },
  bookFreshnessOld: {
    padding: theme.spacing.sm + 2,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.warning,
    backgroundColor: theme.colors.card,
  },
  bookFreshnessText: { flex: 1, fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, lineHeight: 17, color: theme.colors.subtext },
  bookFreshnessTextOld: { color: theme.colors.warning, fontFamily: theme.fonts.bodyMedium },
  bookError: {
    gap: theme.spacing.xxs,
    padding: theme.spacing.sm + 2,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.error,
    backgroundColor: theme.colors.card,
  },
  bookErrorText: { fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.sm, color: theme.colors.error },
  bookDayHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  bookDayHeadingText: { fontFamily: theme.fonts.displaySemiBold, fontSize: theme.font.size.lg, color: theme.colors.text },
  bookLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.md },
  bookLegendItem: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  bookLegendSwatch: { width: 14, height: 10, borderRadius: 3 },
  bookLegendFree: { backgroundColor: theme.colors.cool + '33' },
  bookLegendBooked: { backgroundColor: theme.colors.error },
  bookLegendClosed: { backgroundColor: theme.colors.borderSoft },
  bookLegendNow: { width: 2, height: 12, backgroundColor: theme.colors.hot },
  bookLegendText: { fontFamily: theme.fonts.body, fontSize: theme.font.size.xs, color: theme.colors.subtext },
  bookFacility: {
    gap: theme.spacing.sm + 2,
    padding: theme.spacing.md,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  bookFacilityHead: { gap: theme.spacing.xs + 2 },
  bookFacilityName: { fontFamily: theme.fonts.displaySemiBold, fontSize: theme.font.size.lg, color: theme.colors.text },
  bookMetaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.xs + 2 },
  bookMetaText: { flexShrink: 1, fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtext },
  bookPill: { paddingHorizontal: theme.spacing.sm, paddingVertical: 3, borderRadius: theme.radius.full },
  bookPillText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.xs, letterSpacing: 0.3 },
  bookPillPrice: { backgroundColor: theme.colors.primarySoft },
  bookPillPriceText: { color: theme.colors.text },
  bookPillWarn: { borderWidth: 1, borderColor: theme.colors.warning },
  bookPillWarnText: { color: theme.colors.warning },
  bookSummary: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, lineHeight: 20 },
  bookSummaryFree: { color: theme.colors.cool },
  bookSummaryNone: { color: theme.colors.subtext },
  bookGrid: { flexDirection: 'row' },
  bookGridLabels: { width: 72, flexShrink: 0, paddingRight: theme.spacing.sm },
  bookGridLabelRow: { justifyContent: 'center' },
  bookGridLabel: { fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.xs, color: theme.colors.text },
  bookGridScroll: { flex: 1 },
  bookGridHint: { marginTop: theme.spacing.xxs, textAlign: 'right', fontFamily: theme.fonts.body, fontSize: theme.font.size.xs, color: theme.colors.subtext },
  bookActions: { gap: theme.spacing.xs + 2, marginTop: theme.spacing.xxs },
  bookNote: { fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, lineHeight: 17, color: theme.colors.subtext },
  bookFollowUp: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: theme.spacing.xs,
    minHeight: 44,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer', touchAction: 'manipulation' } as object) : null),
  },
  bookFollowUpText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.primaryText },
  bookFootnote: { fontFamily: theme.fonts.body, fontSize: theme.font.size.xs, lineHeight: 16, color: theme.colors.subtext },

  // ── ScreenContainer ───────────────────────────────────────
  screenContainerWide:  { flex: 1, alignItems: 'center' },
  screenContainerInner: { flex: 1, width: '100%' },

  // ── Legal pages (/terms, /privacy) and the sign-up agreement line ──────
  legalBody:        { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  legalUpdated:     { fontFamily: fonts.body, fontSize: font.size.sm, color: colors.subtext },
  legalHeading:     { fontFamily: fonts.displaySemiBold, fontSize: font.size.lg, color: colors.text, marginTop: spacing.md },
  legalText:        { fontFamily: fonts.body, fontSize: font.size.lgs, lineHeight: 23, color: colors.text },
  legalBold:        { fontFamily: fonts.bodySemiBold },
  legalPlaceholder: { fontFamily: fonts.bodyMedium, color: colors.warning, backgroundColor: colors.warning + '22' },
  legalListItem:    { flexDirection: 'row', gap: spacing.sm, paddingLeft: spacing.xs },
  legalBullet:      { fontFamily: fonts.body, fontSize: font.size.lgs, lineHeight: 23, color: colors.primaryText },
  legalTableRow:    { backgroundColor: colors.card, borderRadius: radius.md, ...theme.shadow.card, padding: spacing.md, gap: spacing.xs },
  legalTableLabel:  { fontFamily: fonts.bodyMedium, fontSize: font.size.sm, color: colors.subtext, textTransform: 'uppercase', letterSpacing: 0.5 },
  agreementLine:    { fontFamily: fonts.body, fontSize: font.size.sm, lineHeight: 18, color: colors.subtext, textAlign: 'center', marginTop: spacing.md },
  agreementLink:    { color: colors.primaryText, textDecorationLine: 'underline' },

  // Settings → Display (text size)
  settingsOptionRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    minHeight: 52, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    backgroundColor: colors.card,
  },
  settingsOptionRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  settingsOptionLabel:     { flex: 1, fontFamily: fonts.bodyMedium, fontSize: font.size.md, color: colors.subtext },
  settingsPreviewBubble: {
    alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.primary,
    borderRadius: 18, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  settingsPreviewBubbleText: { fontFamily: fonts.body, fontSize: font.size.md, color: colors.onPrimary },

  // ── Leave sheet (components/event/LeaveSheet, #171) ────────
  leaveSubtitle: { fontFamily: fonts.body, fontSize: font.size.sm, color: colors.subtextStrong, marginTop: -spacing.sm, marginBottom: spacing.md },
  leaveLines: { gap: spacing.md, marginBottom: spacing.md },
  leaveLine: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  leaveLineIcon: { marginTop: 1 },
  leaveLineText: { flex: 1, fontFamily: fonts.body, fontSize: font.size.md, lineHeight: 20, color: colors.subtextStrong },
  leaveLineStrong: { fontFamily: fonts.bodySemiBold, fontWeight: '600', color: colors.text },
  leaveReasonLabel: { fontFamily: fonts.body, fontSize: font.size.sm, color: colors.subtextStrong, marginBottom: spacing.xs },
  leaveNote: { marginTop: spacing.sm, marginBottom: spacing.md, fontSize: font.size.base, minHeight: 44 },
  leaveActions: { gap: spacing.sm },

  // ── What to bring (#256): event card and host form section ─────────────
  bringCard: {
    backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: 'transparent',
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, marginBottom: spacing.md,
    ...shadow.card,
  },
  bringHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm },
  bringTitle: { fontFamily: fonts.bodyBold, fontSize: font.size.xs, fontWeight: '700', color: colors.subtext, letterSpacing: 0.8, textTransform: 'uppercase' },
  bringCount: { fontFamily: fonts.bodySemiBold, fontSize: font.size.sm, color: colors.primaryText },
  bringRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56,
    paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft,
  },
  bringIcon: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  bringLabel: { fontFamily: fonts.bodySemiBold, fontSize: font.size.lgs, fontWeight: '600', color: colors.text },
  bringStatusOk: { fontSize: font.size.smd, color: colors.success, marginTop: 2 },
  bringStatusNeed: { fontSize: font.size.smd, color: colors.warning, marginTop: 2 },
  bringStatusMuted: { fontSize: font.size.smd, color: colors.subtextStrong, marginTop: 2 },
  bringHint: { fontSize: font.size.sm, color: colors.subtext, paddingVertical: spacing.sm },
  bringDraftRow: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm, minHeight: 52,
    paddingVertical: spacing.xs, borderTopWidth: 1, borderTopColor: colors.borderSoft,
  },
  // The stepper and ✕ drop under a label they'd leave no room for (#605: "Bounda/ry lines" at Default on a 320-px phone).
  bringDraftLabel: { flexGrow: 1, flexShrink: 1 },
  bringDraftControls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginLeft: 'auto' },
  bringStepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  bringStepperValue: { minWidth: 20, textAlign: 'center', fontFamily: fonts.bodySemiBold, fontSize: font.size.md, color: colors.text },
  bringToggleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  bringToggleCell: { maxWidth: '100%' },
  // The Add button drops under the field when both don't fit on one line (large text sizes, #605).
  bringAddRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  bringAddInput: { flexGrow: 1, flexBasis: 180, minWidth: 0 },
  // ── Form fields (#708): every form a player or host fills in (New game, New club, Edit club, the
  // tournament wizard) draws each field as this card with this label (FormField in components/ui). They
  // began as the host form's (#188). The UI consistency check's form-label rule holds the other forms to them.
  /** The form's own title ("New game.") and the line under it (FormHeader). */
  formTitle: { fontFamily: fonts.display, fontWeight: '700', fontSize: font.size.xxl, letterSpacing: -1.1, color: colors.text },
  formSubtitle: { fontFamily: fonts.body, fontSize: font.size.smd, color: colors.subtext, marginTop: 3 },
  formHeader: { marginBottom: 20 },
  /** A hint under a field's control ("Where the club usually plays…"). */
  formFieldHint: { fontFamily: fonts.body, fontSize: font.size.sm, lineHeight: 16, color: colors.subtext, marginTop: spacing.xs },
  /** A multi-line text field inside a FormField. */
  formFieldInputMultiline: { minHeight: 64, textAlignVertical: 'top' },
  formField: {
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'transparent',
    marginBottom: 10,
    ...shadow.card,
  },
  formFieldLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: font.size.xs,
    fontWeight: '700',
    color: colors.subtext,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  hostSwitchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  formFieldInput: {
    fontFamily: fonts.body,
    fontSize: fieldSize(font.size.lgs),
    color: colors.text,
    fontWeight: '500',
    paddingVertical: 2,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  hostChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  hostChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  hostChipText: { fontFamily: fonts.bodyMedium, fontSize: font.size.sm, color: colors.subtext },
  hostChipTextActive: { fontFamily: fonts.bodySemiBold, color: colors.white },

  // ── Club page (#305): sections in components/club/ ──
  clubFloatingBtn: {
    backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: theme.radius.full,
    width: 44, height: 44, alignItems: 'center', justifyContent: 'center', // 44-pt targets (#377)
  },
  clubFloatingBtnDanger: { backgroundColor: 'rgba(220,50,50,0.65)' },
  clubFloatingBar: {
    position: 'absolute', left: theme.spacing.md, right: theme.spacing.md,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  // "Add cover": the 44-pt touchable sits where the pill was (bottom-right of the cover, #386); the pill is its child.
  clubCoverEditHit: { position: 'absolute', bottom: theme.spacing.sm - 11, right: theme.spacing.md, paddingVertical: 11 },
  clubCoverEditBtn: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs,
    backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: theme.radius.full,
    paddingHorizontal: theme.spacing.sm, paddingVertical: theme.spacing.xs,
  },
  clubCoverEditLabel: { color: colors.white, fontSize: font.size.xs, fontWeight: font.weight.semibold },
  clubAvatarRing: {
    width: CLUB_AVATAR_SIZE + 6, height: CLUB_AVATAR_SIZE + 6, borderRadius: (CLUB_AVATAR_SIZE + 6) / 2,
    backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...theme.shadow.sm,
  },
  clubAvatar: {
    width: CLUB_AVATAR_SIZE, height: CLUB_AVATAR_SIZE, borderRadius: CLUB_AVATAR_SIZE / 2,
    backgroundColor: colors.primary + '22', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  clubAvatarImage: { width: CLUB_AVATAR_SIZE, height: CLUB_AVATAR_SIZE },
  clubAvatarInitial: { fontSize: font.size.xxl, fontWeight: font.weight.bold, color: colors.primaryText },
  clubAvatarCameraBtn: {
    position: 'absolute', bottom: 0, right: 0, width: 24, height: 24, borderRadius: 12,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: colors.card,
  },
  clubTitleBlock: { alignItems: 'center', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.lg, marginBottom: theme.spacing.md },
  clubTitle: { fontSize: font.size.xl, fontWeight: font.weight.bold, color: colors.text, textAlign: 'center' },
  clubMetaRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, flexWrap: 'wrap', justifyContent: 'center' },
  clubMetaText: { fontSize: font.size.xs, color: colors.subtext },
  clubBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: theme.spacing.sm,
    paddingVertical: 3, borderRadius: theme.radius.full, borderWidth: 1,
  },
  clubBadgeOpen: { backgroundColor: colors.success + '18', borderColor: colors.success + '44' },
  clubBadgeClosed: { backgroundColor: colors.subtext + '12', borderColor: colors.border },
  clubBadgeText: { fontSize: font.size.xs, fontWeight: font.weight.medium },
  clubStatsRow: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: theme.spacing.md },
  clubStatItem: { alignItems: 'center', gap: 3, flex: 1 },
  clubStatNumber: { fontSize: font.size.xl, fontWeight: font.weight.bold, color: colors.text },
  clubStatDivider: { width: 1, backgroundColor: colors.border, alignSelf: 'stretch', marginVertical: theme.spacing.xs },
  clubActionRow: { marginBottom: theme.spacing.md, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  clubInviteOnly: { backgroundColor: colors.border },
  clubInviteOnlyLabel: { color: colors.subtext, fontSize: font.size.md, fontWeight: font.weight.medium },
  clubSectionHeader: { marginBottom: theme.spacing.sm },
  clubUpdatesHeader: {
    marginBottom: theme.spacing.sm, flexDirection: 'row',
    flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md,
  },
  clubLinkLabel: { fontSize: font.size.sm, fontWeight: font.weight.semibold, color: colors.primaryText },
  clubEmptyCard: { alignItems: 'center', gap: theme.spacing.sm, marginBottom: theme.spacing.md },
  clubMemberRow: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  clubMemberInitial: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary + '18',
    alignItems: 'center', justifyContent: 'center',
  },
  clubMemberInitialText: { fontSize: font.size.md, fontWeight: font.weight.semibold, color: colors.primaryText },
  clubOwnerBadge: { paddingHorizontal: theme.spacing.xs, paddingVertical: 2, borderRadius: theme.radius.sm, backgroundColor: colors.primary },
  clubOwnerBadgeText: { fontSize: font.size.xs, fontWeight: font.weight.semibold, color: colors.white },
  // Scorekeeper: a whole team typed at once (RosterTextSheet)
  rosterTextInput: { minHeight: 140, textAlignVertical: 'top', fontSize: font.size.base, lineHeight: 24 },
  rosterTextSlot: { alignItems: 'center', gap: spacing.xxs, minWidth: 52 },
  rosterTextChip: {
    minWidth: 48, alignItems: 'center', paddingVertical: spacing.xs, paddingHorizontal: spacing.sm,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
  },
  rosterTextChipNumber: { fontFamily: fonts.display, fontSize: font.size.lg, color: colors.text },
  rosterTextSlotLabel: { fontFamily: fonts.bodySemiBold, fontSize: font.size.xs, color: colors.subtext },
  // Simple score (scorekeeper/simple)
  simpleTeamSwatch: { width: 10, height: 48, borderRadius: radius.sm, marginBottom: 2 },
  simpleBanner: { marginHorizontal: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  simpleSettingsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingVertical: spacing.xs },
  simpleBoard: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.md },
  simpleSide: { flex: 1, minHeight: 260, borderRadius: radius.xl, padding: spacing.md, alignItems: 'center', justifyContent: 'space-between' },
  simpleTeam: { fontFamily: fonts.bodySemiBold, fontSize: font.size.lg, flexShrink: 1 },
  simpleScore: { fontFamily: fonts.display, fontSize: font.heading.scoreboard, lineHeight: font.heading.scoreboard + 8, fontVariant: ['tabular-nums'] },
  simpleSets: { fontFamily: fonts.bodyMedium, fontSize: font.size.md },
  simpleActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  // Scorekeeper: every number of a team on one screen (TeamNumbersCard)
  numberBoxRow: { flexDirection: 'row', gap: spacing.xs },
  numberBoxCourtCell: { flex: 1, minWidth: 40, maxWidth: 96, alignItems: 'center', gap: 2 },
  numberBoxCell: { width: 52, alignItems: 'center', gap: 2 },
  numberBox: {
    alignSelf: 'stretch', height: 52, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.background, color: colors.text, textAlign: 'center',
    fontFamily: fonts.display, fontSize: font.size.xl, paddingHorizontal: 0,
  },
  // Simple score's sideways scoreboard (SimpleScoreboard)
  scoreboardRoot: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000, backgroundColor: colors.background },
  scoreboardHalf: { flex: 1, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center', padding: spacing.md, gap: spacing.xs },
  scoreboardTeam: { fontFamily: fonts.displaySemiBold, fontSize: font.size.xl, flexShrink: 1 },
  scoreboardScore: { fontFamily: fonts.display, fontVariant: ['tabular-nums'] },
  scoreboardSets: { fontFamily: fonts.bodySemiBold, fontSize: font.size.lg },
  scoreboardSetLabel: { flex: 1, textAlign: 'center', fontFamily: fonts.bodySemiBold, fontSize: font.size.md, color: colors.subtextStrong },
  scoreboardTopBar: { position: 'absolute', height: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  scoreboardIcon: {
    width: 44, height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  scoreboardMinus: { minWidth: 88, minHeight: 44, borderRadius: radius.full, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  scoreboardNotice: {
    position: 'absolute', width: 340, gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg,
    backgroundColor: colors.card, borderWidth: 1, borderColor: 'transparent',
    ...shadow.card,
  },
  // The court is a filled patch (sand-coloured well), not an outlined card inside the card (#626).
  numberCourt: { gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.background },
  numberCourtNet: { borderTopWidth: 3, borderTopColor: colors.subtext, alignItems: 'center', paddingTop: 2 },
  numberCourtNetLabel: { fontFamily: fonts.bodySemiBold, fontSize: font.size.xs, color: colors.subtext, letterSpacing: 2 },
  numberBoxLabel: { fontFamily: fonts.bodySemiBold, fontSize: font.size.xs, color: colors.subtext, minHeight: 14 },
  // Scorekeeper: the big point buttons on the live match screen
  scorePointBtn: {
    flex: 1, minHeight: 168, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center',
    gap: spacing.xs, padding: spacing.md,
  },
  scorePointTeam: { fontFamily: fonts.displaySemiBold, fontSize: font.size.lg },
  scorePointServing: {
    fontFamily: fonts.bodySemiBold, fontSize: font.size.base, paddingHorizontal: spacing.md, paddingVertical: spacing.xxs,
    borderRadius: radius.full, borderWidth: 1.5, overflow: 'hidden', minHeight: 26,
  },
  serveFirstBtn: { flex: 1, minHeight: 140, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.md },
  // Find a team (#304)
  freeAgentRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.md,
    borderBottomWidth: 1, borderBottomColor: colors.borderSoft,
  },
  freeAgentName: { fontFamily: fonts.bodySemiBold, fontSize: font.size.lgs, color: colors.text },
  freeAgentTags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  freeAgentTag: {
    fontFamily: fonts.bodySemiBold, fontSize: font.size.xs, color: colors.timeInk, backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full, overflow: 'hidden',
  },
  freeAgentMine: { borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primarySoft },
  freeAgentFooter: { paddingTop: spacing.sm },
  // Error screen after a render error (ErrorFallback, #316)
  crashScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.background },
  crashInner: { width: '100%', maxWidth: 420, alignItems: 'center', gap: spacing.md },
  crashIcon: { width: 64, height: 64, borderRadius: radius.full, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  crashTitle: { fontFamily: fonts.display, fontSize: font.heading.md, color: colors.text, textAlign: 'center' },
  crashBody: { fontFamily: fonts.body, fontSize: font.size.md, lineHeight: font.lineHeight.normal, color: colors.subtext, textAlign: 'center' },
  crashButton: { alignSelf: 'stretch' },
  // Chat room (app/(app)/chat/[id].tsx, components/chat/*, #318)
  chatRoomHeader: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingBottom: spacing.md, paddingHorizontal: spacing.md,
    borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.background,
  },
  chatRoomBack: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.sm },
  chatRoomAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  chatRoomAvatarClub: { borderRadius: radius.md },
  chatRoomAvatarImage: { width: 36, height: 36 },
  chatRoomTitle: { flex: 1, fontFamily: fonts.display, fontSize: font.size.lg, letterSpacing: -0.3, color: colors.text },
  chatRoomTitleLink: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chatRoomMenu: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  chatComposerBand: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  chatComposerQuote: { flex: 1, borderLeftWidth: 2, borderLeftColor: colors.primary, paddingLeft: spacing.sm },
  chatComposerQuoteTitle: { fontSize: font.size.xs, color: colors.primaryText, fontWeight: font.weight.semibold },
  chatComposerQuoteBody: { fontSize: font.size.xs, color: colors.subtext },
  chatComposerPreview: { width: 60, height: 60, borderRadius: radius.sm },
  chatComposerPreviewRemove: { position: 'absolute', top: 0, left: 48, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  chatComposerPreviewRemoveDot: { backgroundColor: colors.subtext, borderRadius: radius.full, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  chatMentionList: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card, maxHeight: 200, overflow: 'hidden' },
  chatMentionRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, minHeight: 44,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, borderBottomColor: colors.border,
  },
  chatMentionAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chatMentionName: { fontSize: font.size.md, fontWeight: font.weight.semibold, color: colors.text },
  chatMentionHandle: { fontSize: font.size.sm, color: colors.subtext },
  chatInputBar: {
    flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm,
    paddingHorizontal: spacing.md, paddingTop: spacing.sm,
    borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background,
  },
  chatAttach: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.sm },
  chatInputPill: {
    flex: 1, flexDirection: 'row', alignItems: 'flex-end',
    backgroundColor: colors.card, borderRadius: 22, borderWidth: 1, borderColor: colors.border,
    paddingLeft: 14, paddingRight: spacing.xs, paddingVertical: spacing.xs, minHeight: 40, maxHeight: 120,
  },
  chatInputPillFocused: { borderColor: colors.primaryText },
  chatInput: { flex: 1, paddingTop: 7, paddingBottom: 7, fontFamily: fonts.body, fontSize: fieldSize(font.size.md), color: colors.text, minHeight: 32 },
  chatSend: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-end' },
  chatSendOn: { backgroundColor: colors.primary },
  chatImageViewer: { flex: 1, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  chatImageViewerImage: { width: '100%', height: '80%' },

  // ── Event cards (components/eventCard, #360): EventCard ("hero", phone feed) and RowEventCard ("row", desktop) ──
  // Party invite (Nov 2026): a colour-block cover (title on it) over a white body.
  ecHero: {
    backgroundColor: colors.card, borderRadius: 26, marginBottom: spacing.sm, overflow: 'hidden', position: 'relative',
    ...Platform.select({ web: { boxShadow: '0 2px 10px rgba(30,16,51,0.07)' } as object, default: theme.shadow.sm }),
  },
  ecCover: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, position: 'relative', overflow: 'hidden', minHeight: 112, justifyContent: 'space-between' },
  ecCoverRing: { position: 'absolute', right: -34, top: -34, width: 140, height: 140, borderRadius: 70, borderWidth: 18, borderColor: colors.onPrimaryFill },
  ecCoverDot: { position: 'absolute', right: 44, bottom: -44, width: 92, height: 92, borderRadius: 46, backgroundColor: colors.onPrimaryFill },
  ecBody: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14 },
  ecHostedBadgeOnCover: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.full, backgroundColor: colors.white },
  ecHostedBadgeOnCoverText: { fontFamily: fonts.bodyBold, fontSize: font.size.xs, color: colors.primaryDark },
  ecRow: {
    backgroundColor: colors.card, borderRadius: 20, padding: 14, marginBottom: spacing.sm, flexDirection: 'row', gap: 14,
    borderWidth: 1, borderColor: 'transparent', overflow: 'hidden', position: 'relative',
    ...shadow.card,
  },
  // Hosted on vteam (feed only): a purple outline and a solid badge first in the chip row
  ecHosted: { borderWidth: 1.5, borderColor: colors.primary },
  ecHostedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.full, backgroundColor: colors.primary },
  ecHostedBadgeText: { fontFamily: fonts.bodySemiBold, fontSize: font.size.xs, color: colors.onPrimary },
  ecRowWatermark: { position: 'absolute', right: -6, top: -14 },
  ecRowWatermarkText: { fontSize: font.watermark.sm, opacity: 0.07 },
  ecHeroChips: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 },
  // marginTop auto: the title sits at the bottom of the cover, with or without the hosted mark above it
  // Club colors (Dec 5 2026): the club's name and the game's type on a club-coloured cover.
  ecCoverClub: { color: colors.white, fontSize: font.size.sm, fontWeight: '600', opacity: 0.95 },
  ecRowClubStripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, overflow: 'hidden' },
  ecRowClub: { fontSize: font.size.sm, fontWeight: '600', color: colors.subtext },
  ecHeroTitle: { fontFamily: fonts.display, fontWeight: '700', fontSize: font.heading.lg, letterSpacing: -0.6, color: colors.white, lineHeight: 30, maxWidth: '88%', marginTop: 'auto', paddingTop: 10 },
  feedFilterScroll: { flexGrow: 0 },
  feedFilterScrollContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.sm, gap: spacing.xs, alignItems: 'center' },
  feedFilterDivider: { width: 1, height: 24, marginHorizontal: spacing.xs, backgroundColor: colors.border },
  feedCityRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  // Rows wrap rather than squeeze (#605): at big text sizes Join drops under the details and the
  // place under the time. The bases are sized so a 320-px phone at Default keeps one row.
  ecHeroMain: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  ecHeroInfo: { flexGrow: 1, flexShrink: 1, flexBasis: 150, minWidth: 0, gap: 6 },
  ecHeroWhen: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, minHeight: 28 },
  ecHeroDayName: { fontFamily: fonts.bodySemiBold, fontSize: font.size.md, color: colors.text },
  ecHeroWhere: { fontFamily: fonts.bodyMedium, fontSize: font.size.md, color: colors.subtext },
  ecHeroWho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, minHeight: 26 },
  ecHeroClub: { marginTop: 6, fontFamily: fonts.body, fontSize: font.size.sm, color: colors.subtext },
  // Day header over a list of games (#659): the Events feed, Search, your games and club pages.
  dayHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm, paddingTop: spacing.md + 4, paddingBottom: spacing.xs },
  dayHeaderTitle: { flexShrink: 1, fontFamily: fonts.display, fontSize: font.heading.sm, color: colors.text, letterSpacing: -0.3 },
  dayHeaderCount: { fontFamily: fonts.body, fontSize: font.size.sm, fontWeight: font.weight.semibold, color: colors.subtext },
  ecHeroSpots: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: font.size.sm, color: colors.subtext },
  ecHeroBar: { marginTop: 10, height: 4, backgroundColor: colors.borderSoft, borderRadius: 2, overflow: 'hidden' },
  ecBarFill: { height: '100%', borderRadius: 2 },
  ecRowDate: { width: 56, flexShrink: 0, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingVertical: 10 },
  ecRowDateDay: { fontFamily: fonts.bodySemiBold, fontSize: font.size.xs, fontWeight: '700', letterSpacing: 1 },
  ecRowDateNum: { fontFamily: fonts.display, fontWeight: '700', fontSize: font.heading.xl, lineHeight: 30, letterSpacing: -1.2 },
  ecRowBody: { flex: 1, minWidth: 0 },
  ecRowTime: { marginBottom: 6, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  ecRowChips: { flexDirection: 'row', gap: 5, marginBottom: 6, flexWrap: 'wrap' },
  ecRowTypeChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full },
  ecRowTypeText: { fontFamily: fonts.bodySemiBold, fontSize: font.size.xs },
  ecRowSkillChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border },
  ecRowSkillText: { fontFamily: fonts.body, fontSize: font.size.xs, color: colors.subtext },
  ecRowTitle: { fontFamily: fonts.display, fontWeight: '700', fontSize: font.size.lgs, letterSpacing: -0.3, color: colors.text, lineHeight: 18 },
  ecRowLocation: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  ecRowLocationText: { fontFamily: fonts.body, fontSize: font.size.sm, color: colors.subtext },
  ecRowPeople: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  ecRowCapacity: { flex: 1 },
  ecRowBar: { height: 3, backgroundColor: colors.borderSoft, borderRadius: 2, overflow: 'hidden' },
  ecRowCounts: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 },
  ecRowCountText: { fontFamily: fonts.body, fontSize: font.size.xs, fontWeight: '600', color: colors.subtext },
  ecStack: { flexDirection: 'row' },
  ecAvatarHero: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primarySoft, borderWidth: 1.5, borderColor: colors.card,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  ecAvatarRow: {
    width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primarySoft, borderWidth: 1.5, borderColor: colors.card,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  ecAvatarImageHero: { width: 24, height: 24 },
  ecAvatarImageRow: { width: 22, height: 22 },
  ecAvatarInitial: { fontFamily: fonts.display, fontSize: font.size.xs, color: colors.primaryText },
  ecOverflowHero: {
    minWidth: 24, height: 24, paddingHorizontal: 1, borderRadius: 12, backgroundColor: colors.border, borderWidth: 1.5, borderColor: colors.card,
    marginLeft: -8, alignItems: 'center', justifyContent: 'center',
  },
  ecOverflowRow: {
    minWidth: 22, height: 22, paddingHorizontal: 1, borderRadius: 11, backgroundColor: colors.border, borderWidth: 1.5, borderColor: colors.card,
    marginLeft: -7, alignItems: 'center', justifyContent: 'center',
  },
  ecOverflowTextHero: { fontFamily: fonts.body, fontSize: font.size.xs, fontWeight: '700', color: colors.subtext },
  ecOverflowTextRow: { fontFamily: fonts.body, fontSize: font.size.xs, fontWeight: '700', color: colors.subtext },
  ecRsvpHero: { paddingHorizontal: 18, minHeight: 40, justifyContent: 'center', borderRadius: radius.full, borderWidth: 1 },
  ecRsvpRow: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full, flexShrink: 0, borderWidth: 1 },
  ecRsvpOff: { backgroundColor: colors.card, borderColor: colors.border },
  ecRsvpTextHero: { fontFamily: fonts.displaySemiBold, fontSize: font.size.sm, letterSpacing: 0.2 },
  ecRsvpTextRow: { fontFamily: fonts.displaySemiBold, fontSize: font.size.xs },

  // Unread count pip (#426, components/ui/UnreadPip): one look on the phone tab bar, the
  // desktop sidebar (sm, over the Chat icon) and the chat list (md).
  unreadPip: {
    minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: radius.full,
    backgroundColor: colors.hot, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  unreadPipSm: { minWidth: 18, height: 18, paddingHorizontal: 3 },
  unreadPipText: { fontFamily: fonts.bodyBold, fontSize: font.size.xs, color: colors.white, lineHeight: 13 },
  /** Where the pip sits on a nav icon (tab bar and sidebar alike). */
  navIconBadge: { position: 'absolute', top: -5, right: -8 },

  // Phone tab bar (#426, components/nav/TabBar): a lavender pill floating over the feed, which
  // fades out behind it. 'fixed' on web: stays pinned to the viewport while the document scrolls.
  navBar: { position: (Platform.OS === 'web' ? 'fixed' : 'absolute') as 'absolute', bottom: 0, left: 0, right: 0 },
  navBarInner: { paddingTop: TAB_BAR.fade },
  navPill: {
    flexDirection: 'row', alignItems: 'center', marginHorizontal: 14,
    backgroundColor: colors.navPill, borderRadius: radius.full, borderWidth: 1, borderColor: colors.primary + '33',
    paddingVertical: 8, paddingHorizontal: 10,
    // Outline + lift so cards don't blend into it.
    shadowColor: colors.text, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.16, shadowRadius: 18, elevation: 8,
  },
  navTabTarget: { flex: 1 },
  navTab: { alignItems: 'center', gap: 3, paddingVertical: 6, borderRadius: 14 },
  navTabIcon: { position: 'relative' },
  // No letterSpacing: on iOS a spaced single-line label measures short and ends in "…" (Dec 4 2026).
  navTabLabel: { fontSize: font.size.xs, fontFamily: fonts.body, color: colors.navInk },
  navTabLabelActive: { fontFamily: fonts.bodySemiBold, color: colors.primaryText },

  // Desktop sidebar (#426, components/nav/Sidebar).
  /** Profile on wide web: trophies on the left, the menu on the right. */
  // ── Wide web frame (Dec 2 2026, after Facebook's desktop layout) ──
  topBar: {
    height: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md,
    backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border, zIndex: 10,
  },
  topBarBrand: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0, minHeight: 44, borderRadius: radius.md },
  topBarBrandHover: { opacity: 0.8 },
  topBarMiddle: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: spacing.md },
  topBarAccount: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginLeft: spacing.sm, flexShrink: 0 },
  topBarSignUp: { height: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.full },
  topBarSignUpText: { fontFamily: fonts.bodySemiBold, fontSize: font.size.md, color: colors.primaryText },
  topBarWordmark: { fontFamily: fonts.display, fontSize: font.size.xl, color: colors.primaryText },
  topBarBeta: { backgroundColor: colors.primary + '22', borderWidth: 1, borderColor: colors.primary + '66', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  topBarBetaText: { fontFamily: fonts.bodyBold, fontSize: font.size.xs, color: colors.primaryText, letterSpacing: 1 },
  topBarSearch: {
    height: 44, width: '100%', maxWidth: 560, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingHorizontal: 16, borderRadius: radius.full, backgroundColor: colors.background,
  },
  topBarSearchHover: { backgroundColor: colors.borderSoft },
  topBarSearchText: { flexShrink: 1, fontFamily: fonts.body, fontSize: font.size.md, color: colors.subtext },
  topBarTabs: { flexDirection: 'row', alignSelf: 'stretch', gap: 2, flexShrink: 0 },
  topBarTab: { width: 72, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent', borderTopWidth: 3, borderTopColor: 'transparent' },
  topBarTabActive: { borderBottomColor: colors.primary },
  topBarTabHover: { backgroundColor: colors.borderSoft },
  hostButton: {
    height: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16,
    borderRadius: radius.full, backgroundColor: colors.primary,
  },
  hostButtonText: { fontFamily: fonts.bodySemiBold, fontSize: font.size.md, color: colors.white },
  hostButtonQuiet: { backgroundColor: colors.primarySoft },
  hostButtonTextQuiet: { color: colors.primaryText },

})
