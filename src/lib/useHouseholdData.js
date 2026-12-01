import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'

const EMPTY = { categories: [], expenses: [], incomes: [], corrections: [] }
const TABLES = ['categories', 'expenses', 'incomes', 'corrections']

// Betölti a háztartás pénzügyi adatait, és újratölti, ha valaki a másik telefonon módosít.
export default function useHouseholdData(householdId) {
  const [data, setData] = useState(EMPTY)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    const [categories, expenses, incomes, corrections] = await Promise.all([
      supabase.from('categories').select('*').eq('household_id', householdId).order('created_at'),
      supabase
        .from('expenses')
        .select('*')
        .eq('household_id', householdId)
        .order('spent_on', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('incomes').select('*').eq('household_id', householdId),
      supabase.from('corrections').select('*').eq('household_id', householdId),
    ])
    setData({
      categories: categories.data || [],
      expenses: expenses.data || [],
      incomes: incomes.data || [],
      corrections: corrections.data || [],
    })
    setLoading(false)
  }, [householdId])

  useEffect(() => {
    reload()
    // Szűrő nélkül figyeljük: a törlési események nem hordoznak háztartás-azonosítót.
    // Az adatbázis szabályai miatt csak a saját háztartásunk sorait kapjuk meg.
    const channel = supabase.channel(`household-${householdId}`)
    TABLES.forEach((table) => {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, reload)
    })
    channel.subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [householdId, reload])

  return { data, loading, reload }
}
