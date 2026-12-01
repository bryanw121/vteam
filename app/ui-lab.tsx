import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Redirect } from 'expo-router'
import { Text } from '../components/ui/Text'
import { BottomSheet, ScreenHeader, useConfirmDialog } from '../components/ui'
import { Button } from '../components/Button'
import { shared, theme } from '../constants'
import { UI_LAB_ENABLED } from '../constants/lab'
import { routes } from '../utils/routes'

const LAB_LINES = ['When', 'Where', 'Price', 'Level', 'Note', 'Sign up']

/**
 * The component lab: shared UI drawn alone, so the browser checks test the component once
 * instead of through every screen that uses it (scripts/shots/sheet-flow.mjs,
 * keep-mounted-flow.mjs). Each piece is used the way screens use it: the sheet's content is
 * cleared in the same render that hides it. Mocked export only (constants/lab.ts).
 */
export default function UiLab() {
  const [item, setItem] = useState<{ title: string; lines: string[] } | null>(null)
  const confirm = useConfirmDialog('lab-dialog')
  if (!UI_LAB_ENABLED) return <Redirect href={routes.events()} />
  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.background }} contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
      <ScreenHeader title="Component lab" />
      <Button testID="lab-open-sheet" label="Open sheet" onPress={() => setItem({ title: 'Lab sheet', lines: LAB_LINES })} />
      <Button
        testID="lab-open-dialog"
        label="Open dialog"
        variant="secondary"
        onPress={() => confirm.ask({ title: 'Lab dialog', body: 'A question with two answers.', confirmLabel: 'Yes', onConfirm: () => {} })}
      />
      <BottomSheet visible={!!item} onDismiss={() => setItem(null)} title={item?.title}>
        {item ? (
          <View style={{ gap: theme.spacing.sm }} testID="lab-sheet-content">
            {item.lines.map(line => <Text key={line} style={shared.caption}>{line}</Text>)}
          </View>
        ) : null}
      </BottomSheet>
      {confirm.dialog}
    </ScrollView>
  )
}
