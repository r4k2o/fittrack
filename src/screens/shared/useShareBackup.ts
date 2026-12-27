// Handing over a backup file, from the backup screen and at the end of the weekly summary.

import { shareFiles } from '../../adapters/share'
import { useSetting, useToday } from '../../hooks'
import { daysBetween, localDay } from '../../lib/dates'
import { markBackedUp } from '../../store/backup'
import { useToast } from '../../ui/toast'

/** Days since the last backup; null without one, undefined while loading. */
export function useBackupAge(): number | null | undefined {
  const last = useSetting('lastBackupAt')
  const today = useToday()
  return last === undefined ? undefined : last ? daysBetween(localDay(new Date(last)), today) : null
}

export const backupAgeText = (age: number | null | undefined): string => (age == null ? 'Noch nie' : age === 0 ? 'Heute' : age === 1 ? 'Gestern' : `Vor ${age} Tagen`)

/** Opens the share sheet with the file; true unless it was cancelled. */
export function useShareBackup(): (file: File) => Promise<boolean> {
  const toast = useToast()
  return async (file) => {
    const outcome = await shareFiles([file], file.name)
    if (outcome === 'cancelled') return false
    await markBackedUp()
    toast({ message: outcome === 'shared' ? 'Backup an das Teilen-Menü übergeben' : `${file.name} heruntergeladen` })
    return true
  }
}
