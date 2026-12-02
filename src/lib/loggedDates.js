import { supabase } from './supabaseClient'
import { dateFromOffset } from './nutrition'

// Every date this user has logged food on (for the streak). Pages through
// the results because the API returns at most 1000 rows per request.
export async function fetchLoggedDates(userId, householdId) {
  const since = dateFromOffset(-400)
  const dates = new Set()
  for (let page = 0; page < 10; page++) {
    const { data, error } = await supabase
      .from('food_entries')
      .select('logged_date')
      .eq('household_id', householdId)
      .eq('user_id', userId)
      .gte('logged_date', since)
      .order('logged_date', { ascending: false })
      .range(page * 1000, page * 1000 + 999)
    if (error || !data) break
    for (const row of data) dates.add(row.logged_date)
    if (data.length < 1000) break
  }
  return [...dates]
}
