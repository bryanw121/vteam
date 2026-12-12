/** The Supabase Auth emails (supabase/templates, Dec 12 2026) keep the variable that makes each one work. */
import { readFileSync } from 'fs'
import { join } from 'path'

const read = (f: string) => readFileSync(join(__dirname, '../supabase/templates', f), 'utf8')
const NEEDS: Record<string, RegExp[]> = {
  'confirmation.html': [/\{\{ \.ConfirmationURL \}\}/],
  'magic_link.html': [/\{\{ \.Token \}\}/, /\{\{ \.ConfirmationURL \}\}/],
  'recovery.html': [/\{\{ \.ConfirmationURL \}\}/],
  'email_change.html': [/\{\{ \.ConfirmationURL \}\}/, /\{\{ \.NewEmail \}\}/],
  'reauthentication.html': [/\{\{ \.Token \}\}/],
}

describe('auth email templates', () => {
  for (const [file, vars] of Object.entries(NEEDS)) {
    it(`${file} keeps its link or code`, () => {
      const html = read(file)
      for (const v of vars) expect(html).toMatch(v)
      expect(html).toMatch(/support@vteamvolleyball\.com/)
      expect(html).not.toMatch(/Supabase/i)
    })
  }
})
