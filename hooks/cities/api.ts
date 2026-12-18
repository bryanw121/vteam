import { supabase } from '../../lib/supabase'
import type { MajorCity } from '../../types'

/** The city list's Supabase call (refactor 8/12): explicit columns, a THROW on a Supabase `{ error }`. */

const MAJOR_CITY_SELECT = 'id, display_name, city_name, admin_region, country_code'

export async function fetchMajorCities(): Promise<MajorCity[]> {
  const { data, error } = await supabase
    .from('major_cities')
    .select(MAJOR_CITY_SELECT)
    .order('display_name', { ascending: true })
  if (error) throw error
  return (data ?? []) as MajorCity[]
}
