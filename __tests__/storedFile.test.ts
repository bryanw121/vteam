import fs from 'fs'
import path from 'path'

const mockCalls: string[] = []
let mockUploadError: Error | null = null

jest.mock('../lib/supabase', () => ({
  supabase: {
    storage: {
      from: (bucket: string) => ({
        upload: async (p: string) => { mockCalls.push(`upload ${bucket}/${p}`); return { error: mockUploadError } },
        remove: async (paths: string[]) => { mockCalls.push(`remove ${bucket}/${paths.join(',')}`); return { error: null } },
      }),
    },
  },
}))

import { replaceStoredFile, removeStoredFile, isOwnStoragePath } from '../lib/storedFile'

const body = new ArrayBuffer(1)
function replace(save: (p: string) => Promise<boolean | void>, oldPath: string | null = 'c1/old.jpg') {
  return replaceStoredFile({ bucket: 'b', path: 'c1/new.jpg', body, contentType: 'image/jpeg', oldPath, save })
}

beforeEach(() => { mockCalls.length = 0; mockUploadError = null })

describe('replaceStoredFile: the old picture is deleted only after the new one is saved', () => {
  it('uploads, saves, then deletes the old file', async () => {
    await replace(async p => { mockCalls.push(`save ${p}`) })
    expect(mockCalls).toEqual(['upload b/c1/new.jpg', 'save c1/new.jpg', 'remove b/c1/old.jpg'])
  })

  it('a failed upload leaves the old picture alone', async () => {
    mockUploadError = new Error('network')
    const save = jest.fn()
    await expect(replace(save)).rejects.toThrow('network')
    expect(save).not.toHaveBeenCalled()
    expect(mockCalls).toEqual(['upload b/c1/new.jpg'])
  })

  it('a failed save keeps the old picture and cleans up the new file', async () => {
    await expect(replace(async () => false)).rejects.toThrow()
    expect(mockCalls).toEqual(['upload b/c1/new.jpg', 'remove b/c1/new.jpg'])
  })

  it('a save that throws does the same', async () => {
    await expect(replace(async () => { throw new Error('rls') })).rejects.toThrow('rls')
    expect(mockCalls).toEqual(['upload b/c1/new.jpg', 'remove b/c1/new.jpg'])
  })

  it('never deletes an outside URL', async () => {
    await replace(async () => true, 'https://example.com/a.jpg')
    expect(mockCalls).toEqual(['upload b/c1/new.jpg'])
  })
})

it('only our own storage paths count as deletable', () => {
  expect(isOwnStoragePath('c1/avatar_1.jpg')).toBe(true)
  expect(isOwnStoragePath('https://example.com/a.jpg')).toBe(false)
  expect(isOwnStoragePath(null)).toBe(false)
})

describe('removeStoredFile: the row is cleared before the file goes', () => {
  it('clears, then deletes', async () => {
    await removeStoredFile('b', 'u1/a.jpg', async () => { mockCalls.push('clear') })
    expect(mockCalls).toEqual(['clear', 'remove b/u1/a.jpg'])
  })

  it('keeps the file when clearing failed', async () => {
    await expect(removeStoredFile('b', 'u1/a.jpg', async () => false)).rejects.toThrow()
    expect(mockCalls).toEqual([])
  })
})

describe('every storage delete in the app goes through lib/storedFile', () => {
  const root = path.join(__dirname, '..')
  const ALLOWED = new Set(['lib/storedFile.ts'])
  function walk(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.join(dir, e.name)
      if (e.isDirectory()) walk(rel, out)
      else if (/\.(ts|tsx)$/.test(e.name)) out.push(rel)
    }
    return out
  }
  it('has no other storage .remove( call', () => {
    const offenders = ['app', 'components', 'hooks', 'lib', 'utils', 'contexts']
      .flatMap(d => walk(d))
      .filter(f => !ALLOWED.has(f))
      .filter(f => /storage\s*\.from\([^)]*\)\s*\.remove\(/.test(fs.readFileSync(path.join(root, f), 'utf8')))
    expect(offenders).toEqual([])
  })
})
