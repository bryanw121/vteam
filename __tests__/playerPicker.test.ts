import { pickerPlayers } from '../utils/playerPicker'

// Plus ones who are on VTeam (Dec 5 2026): the picker lists friends first, then search results,
// never anyone already in the game.
const p = (id: string, first: string, username = id) => ({ id, username, first_name: first, last_name: null, avatar_url: null, selected_border: null })

describe('player picker', () => {
  it('friends first, then others the search found, nobody twice', () => {
    const rows = pickerPlayers([p('maya', 'Maya'), p('jo', 'Jordan')], [p('sam', 'Sam'), p('maya', 'Maya')], [], '')
    expect(rows.map(r => [r.id, r.friend])).toEqual([['maya', true], ['jo', true], ['sam', false]])
  })

  it('leaves out the viewer and players already in the game', () => {
    expect(pickerPlayers([p('maya', 'Maya'), p('me', 'Me')], [p('jo', 'Jordan')], ['me', 'jo'], '').map(r => r.id)).toEqual(['maya'])
  })

  it('the search text narrows the friends too', () => {
    expect(pickerPlayers([p('maya', 'Maya'), p('jo', 'Jordan')], [], [], 'jor').map(r => r.id)).toEqual(['jo'])
  })
})
