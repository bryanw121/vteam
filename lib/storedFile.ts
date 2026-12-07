import { supabase } from './supabase'

/**
 * The only way the app replaces or removes a stored picture (club photos, profile pictures).
 * A row must never point at a file that is gone: the new file is uploaded and saved on the row
 * first, and the old one is deleted only after that worked. Before Dec 5 2026 the old file was
 * deleted first, so a failed upload left a broken picture. `__tests__/storedFile.test.ts` holds
 * the order, and fails on a storage `.remove(` anywhere else in the app.
 */

/** Same rule as before: only our own storage paths are deleted, never an outside URL. */
export function isOwnStoragePath(path: string | null | undefined): path is string {
  return !!path && !/^https?:\/\//i.test(path)
}

type Replace = {
  bucket: string
  path: string
  body: Blob | ArrayBuffer
  contentType: string
  oldPath: string | null | undefined
  /** Points the row at `path`. Throw or return false when it failed. */
  save: (path: string) => Promise<boolean | void>
}

/** Upload, save the row, then delete the old file. Throws on failure; the old picture stays in place. */
export async function replaceStoredFile({ bucket, path, body, contentType, oldPath, save }: Replace): Promise<void> {
  const { error: uploadError } = await supabase.storage.from(bucket).upload(path, body, { contentType })
  if (uploadError) throw uploadError
  let saved = false
  try {
    saved = (await save(path)) !== false
  } finally {
    if (!saved) await supabase.storage.from(bucket).remove([path]).catch(() => undefined)
  }
  if (!saved) throw new Error("Couldn't save the picture")
  if (isOwnStoragePath(oldPath) && oldPath !== path) {
    // Best effort: a leftover file is harmless, a missing one is not.
    await supabase.storage.from(bucket).remove([oldPath]).catch(() => undefined)
  }
}

/** Clear the row first, then delete the file. Throws when the row couldn't be cleared; the file stays. */
export async function removeStoredFile(bucket: string, oldPath: string | null | undefined, clear: () => Promise<boolean | void>): Promise<void> {
  if ((await clear()) === false) throw new Error("Couldn't remove the picture")
  if (isOwnStoragePath(oldPath)) await supabase.storage.from(bucket).remove([oldPath]).catch(() => undefined)
}
