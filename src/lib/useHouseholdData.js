import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'

const EMPTY = {
  categories: [],
  expenses: [],
  incomes: [],
  corrections: [],
  piggyMoves: [],
  ownSpendings: [],
  vacationFund: null,
  vacationMoves: [],
}
const TABLES = ['categories', 'expenses', 'incomes', 'corrections', 'piggy_moves', 'own_spendings', 'vacation_funds', 'vacation_moves']

// Betölti a háztartás pénzügyi adatait, és újratölti, ha valaki a másik telefonon módosít.
export default function useHouseholdData(householdId) {
  const [data, setData] = useState(EMPTY)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    const byHousehold = (table) => supabase.from(table).select('*').eq('household_id', householdId)
    const [categories, expenses, incomes, corrections, piggyMoves, ownSpendings, vacationFunds, vacationMoves] = await Promise.all([
      byHousehold('categories').order('created_at'),
      byHousehold('expenses')
        .order('spent_on', { ascending: false })
        .order('created_at', { ascending: false }),
      byHousehold('incomes'),
      byHousehold('corrections'),
      byHousehold('piggy_moves')
        .order('moved_on', { ascending: false })
        .order('created_at', { ascending: false }),
      byHousehold('own_spendings')
        .order('spent_on', { ascending: false })
        .order('created_at', { ascending: false }),
      byHousehold('vacation_funds'),
      byHousehold('vacation_moves')
        .order('moved_on', { ascending: false })
        .order('created_at', { ascending: false }),
    ])
    setData({
      categories: categories.data || [],
      expenses: expenses.data || [],
      incomes: incomes.data || [],
      corrections: corrections.data || [],
      piggyMoves: piggyMoves.data || [],
      ownSpendings: ownSpendings.data || [],
      vacationFund: vacationFunds.data?.[0] || null,
      vacationMoves: vacationMoves.data || [],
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
