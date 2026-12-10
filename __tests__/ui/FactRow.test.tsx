import { render, screen } from '@testing-library/react-native'
import { Text } from 'react-native'
import { FactRow } from '../../components/ui/FactRow'

test('a fact row draws its tile, lines and anything under them (#624)', () => {
  render(
    <FactRow icon="location" main="Zilker Park" sub="Austin" testID="row">
      <Text>Directions</Text>
    </FactRow>,
  )
  expect(screen.getByTestId('row')).toBeTruthy()
  expect(screen.getByText('Zilker Park')).toBeTruthy()
  expect(screen.getByText('Austin')).toBeTruthy()
  expect(screen.getByText('Directions')).toBeTruthy()
})
