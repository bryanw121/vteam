import { readFileSync } from 'fs'
import { join } from 'path'
import { PAY_SETTINGS_COPY } from '../constants/paySettingsCopy'

// Dec 3 2026: a host with a personal store and a club store couldn't tell which was which.
// Every store row on Settings -> Payments says whose games it takes payments for.
it('every store row says whose games it is for', () => {
  const src = readFileSync(join(__dirname, '../app/(app)/(tabs)/settings/payments.tsx'), 'utf8')
  const row = src.slice(src.indexOf('stores.map(s =>'), src.indexOf('payment-store-remove'))
  expect(row).toMatch(/testID="payment-store-for"/)
  expect(row).toMatch(/PAY_SETTINGS_COPY\.storeForClub\(/)
  expect(row).toMatch(/PAY_SETTINGS_COPY\.storeForYou/)
  expect(PAY_SETTINGS_COPY.storeForClub('Eastside')).toBe('For Eastside')
  // The club's name comes with the store read, so it shows even for a club the viewer doesn't own.
  expect(readFileSync(join(__dirname, '../hooks/paymentStoreList.ts'), 'utf8')).toMatch(/clubs \(name\)/)
})
