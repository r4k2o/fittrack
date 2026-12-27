// The last step of the weekly summary: everything lives on this device only, so the week ends
// with a backup. The file is ready before the tap, which then opens the share sheet at once
// (Safari only allows that right after a tap).

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../../db'
import { exportBackup } from '../../store/backup'
import { IconCheckCircle, IconShare, IconShield } from '../../ui/icons'
import { Button, Card, CardTitle, Group, Notice, Spinner, StickyFooter, Toggle } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { backupAgeText, useBackupAge, useShareBackup } from '../shared/useShareBackup'

export function BackupStep({ onDone }: { onDone: (backedUp: boolean) => void }) {
  const age = useBackupAge()
  const share = useShareBackup()
  const photoCount = useLiveQuery(() => db.photos.count())
  const [photos, setPhotos] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let current = true
    exportBackup(photos).then(
      (f) => current && setFile(f),
      () => current && setFailed(true),
    )
    return () => {
      current = false
    }
  }, [photos])

  const save = async () => {
    if (!file) return
    setBusy(true)
    try {
      if (await share(file)) {
        haptic('success')
        onDone(true)
      }
    } finally {
      setBusy(false)
    }
  }

  const fresh = age === 0
  return (
    <>
      <Card>
        <CardTitle icon={fresh ? <IconCheckCircle size={18} className="text-brand-ink" /> : <IconShield size={18} />}>Letztes Backup</CardTitle>
        <p className="mt-1 text-title2">{age === undefined ? '\u00a0' : backupAgeText(age)}</p>
        <p className="mt-2 text-subhead text-ink-2">
          {fresh ? 'Du hast heute schon gesichert.' : 'Deine Daten liegen nur auf diesem Gerät. Ein Tipp öffnet das Teilen-Menü; dort „In Dateien sichern“ wählen.'}
        </p>
      </Card>
      {!!photoCount && (
        <Group className="mt-3">
          <Toggle
            label="Fotos einschließen"
            hint={`${photoCount} ${photoCount === 1 ? 'Foto macht' : 'Fotos machen'} die Datei größer`}
            checked={photos}
            onChange={(on) => {
              setFile(null)
              setFailed(false)
              setPhotos(on)
            }}
          />
        </Group>
      )}
      {failed && (
        <Notice tone="danger" className="mt-3">
          Das Backup ließ sich nicht erstellen. Versuch es unter Account, Backup noch einmal.
        </Notice>
      )}
      <StickyFooter>
        <Button variant={fresh ? 'primary' : 'secondary'} size="lg" className={fresh ? 'order-last flex-1' : undefined} onClick={() => onDone(false)}>
          {fresh ? 'Fertig' : 'Später'}
        </Button>
        <Button variant={fresh ? 'secondary' : 'primary'} size="lg" className={fresh ? undefined : 'flex-1'} disabled={!file || busy} onClick={() => void save()}>
          {file || failed ? <IconShare size={20} /> : <Spinner className="size-5" />} {fresh ? 'Noch einmal' : 'Backup sichern'}
        </Button>
      </StickyFooter>
    </>
  )
}
