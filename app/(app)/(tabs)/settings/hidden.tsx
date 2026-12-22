import React, { useMemo } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Text, useWrappingRow } from '../../../../components/ui/Text'
import { EmptyState, ScreenState } from '../../../../components/ui'
import { useUserSettings } from '../../../../hooks/useUserSettings'
import { useNeedsConnection } from '../../../../hooks/useNeedsConnection'
import { NeedsConnectionNote } from '../../../../components/ui/NeedsConnectionNote'
import { useHiddenFeed } from '../../../../hooks/useHiddenFeed'
import { shared, theme } from '../../../../constants'
import { HIDDEN_FEED_GROUPS, pruneHidden } from '../../../../utils/hiddenFeed'
import { formatEventDate } from '../../../../utils'
import { hitV } from '../../../../utils/hitArea'

/**
 * Settings → Hidden in feed: everything the player hid from the Events feed,
 * grouped by what it covers, each with Unhide. Hiding happens from a feed
 * card's ⋯ menu.
 */
/** 44-pt tap target around the 40-pt Unhide pill (#388). */
const UNHIDE_HIT = hitV(40)

export default function HiddenFeedScreen() {
  const { settings, isLoading, error, refetch } = useUserSettings()
  const { entries, unhide, restore } = useHiddenFeed()
  const offline = useNeedsConnection()
  // Unhide drops under the name when big text leaves no room beside it (#605).
  const wraps = useWrappingRow(100)
  const visible = useMemo(() => pruneHidden(entries), [entries])
  const groups = HIDDEN_FEED_GROUPS
    .map(group => ({ ...group, rows: visible.filter(e => e.kind === group.kind) }))
    .filter(group => group.rows.length > 0)

  return (
    <View style={shared.screen}>
      <ScrollView contentContainerStyle={[shared.scrollContentSubpage, { paddingBottom: 32 }]}>
        <ScreenState
          loading={isLoading}
          ready={settings !== undefined}
          error={error ? "Couldn't load what you hid. Check your connection and try again." : null}
          onRetry={() => void refetch({ force: true })}
        >
          <>
            <Text style={[shared.caption, styles.intro]}>
              These don't show in your Events feed. Games you're going to or hosting always show.
              To hide something, tap ⋯ on its card.
            </Text>
            {groups.length > 0 ? <NeedsConnectionNote style={styles.intro} /> : null}
            {groups.length === 0 ? (
              <EmptyState
                icon="eye-outline"
                title="Nothing hidden"
                body="Tap ⋯ on a card in the Events feed to hide a session, a venue, a host or a type of game."
                testID="hidden-feed-empty"
              />
            ) : (
              <>
                {groups.map(group => (
                  <View key={group.kind} style={styles.group}>
                    <Text style={styles.groupTitle} accessibilityRole="header">{group.title}</Text>
                    <View style={[shared.card, styles.card]}>
                      {group.rows.map((row, idx) => (
                        <View
                          key={`${row.kind}|${row.key}`}
                          style={[styles.row, wraps.row, idx < group.rows.length - 1 && styles.rowDivider]}
                          testID="hidden-feed-row"
                        >
                          <View style={[styles.rowText, wraps.words]}>
                            <Text style={styles.rowLabel}>{row.label}</Text>
                            {row.kind === 'item' && row.until ? (
                              <Text style={shared.caption}>{formatEventDate(row.until)}</Text>
                            ) : null}
                          </View>
                          <Pressable
                            onPress={() => unhide(row)}
                            disabled={offline}
                            accessibilityRole="button"
                            accessibilityLabel={`Unhide ${row.label}`}
                            hitSlop={6}
                            style={({ pressed }) => [UNHIDE_HIT, styles.rowAction, pressed && styles.pressed, offline && shared.buttonDisabled]}
                            testID="hidden-feed-unhide"
                          >
                            <View style={styles.unhide}><Text style={styles.unhideLabel}>Unhide</Text></View>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
                <Pressable
                  onPress={() => restore([])}
                  disabled={offline}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.clear, pressed && styles.pressed, offline && shared.buttonDisabled]}
                  testID="hidden-feed-clear"
                >
                  <Text style={styles.clearLabel}>Unhide everything</Text>
                </Pressable>
              </>
            )}
          </>
        </ScreenState>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  intro: { marginBottom: theme.spacing.md },
  group: { marginBottom: theme.spacing.lg },
  groupTitle: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.xs,
    fontWeight: theme.font.weight.bold,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: theme.colors.subtext,
    marginBottom: theme.spacing.sm,
  },
  card: { padding: 0, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    minHeight: 56,
  },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  rowText: { minWidth: 0, gap: 2 },
  rowAction: { marginLeft: 'auto' },
  rowLabel: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text },
  unhide: {
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primarySoft,
    minHeight: 40,
    justifyContent: 'center',
  },
  unhideLabel: { fontSize: theme.font.size.sm, fontWeight: theme.font.weight.semibold, color: theme.colors.timeInk },
  clear: { alignSelf: 'center', paddingVertical: theme.spacing.md, paddingHorizontal: theme.spacing.lg, minHeight: 44 },
  clearLabel: { fontSize: theme.font.size.sm, fontWeight: theme.font.weight.semibold, color: theme.colors.subtext },
  pressed: { opacity: 0.75 },
})
