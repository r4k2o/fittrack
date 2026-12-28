import { useEffect, useState } from 'react'
import { isStandalone } from '../../hooks'
import { DISCLAIMER } from '../../lib/copy'
import { fmt1 } from '../../lib/format'
import { Card, Group, ListRow, Screen, SectionTitle } from '../../ui/kit'

/** The website's legal pages; they are cached with the app and lead back here. */
const open = (page: 'datenschutz' | 'impressum') => location.assign(`${import.meta.env.BASE_URL}start/${page}/`)

export default function About() {
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [estimate, setEstimate] = useState<StorageEstimate | null>(null)
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
    void navigator.storage?.estimate?.().then(setEstimate)
  }, [])
  const mb = (b?: number) => (b == null ? '–' : `${fmt1(b / 1024 / 1024)} MB`)
  return (
    <Screen back title="Info">
      <Card>
        <p className="text-title3">Balance {__APP_VERSION__}</p>
        <p className="mt-1 text-subhead text-ink-2">Ein privates Logbuch für Essen, Training und Gewicht. Kein Konto, kein Server: Alle Daten bleiben in dieser App auf diesem Gerät.</p>
      </Card>

      <SectionTitle>Hinweis</SectionTitle>
      <Card>
        <p className="text-subhead leading-relaxed">{DISCLAIMER}</p>
      </Card>

      <SectionTitle>Speicher</SectionTitle>
      <Group>
        <ListRow title="Auf dem Home-Bildschirm" detail={isStandalone() ? 'Ja' : 'Nein'} />
        <ListRow
          title="Dauerhafter Speicher"
          subtitle="Wird bei knappem Platz nicht gelöscht"
          detail={persisted == null ? 'Unbekannt' : persisted ? 'Ja' : 'Nicht erteilt'}
        />
        <ListRow title="Belegt" detail={`${mb(estimate?.usage)} von ${mb(estimate?.quota)}`} />
      </Group>

      <SectionTitle>Quellen</SectionTitle>
      <Card className="space-y-2 text-subhead text-ink-2">
        <p>
          Produktdaten von{' '}
          <a className="text-ink underline" href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">
            Open Food Facts
          </a>
          , unter der Open Database License. Das gilt auch für die rund 6.000 Produkte in der App.
        </p>
        <p>
          Viele Nährwerte der Grundlebensmittel stammen aus dem{' '}
          <a className="text-ink underline" href="https://blsdb.de" target="_blank" rel="noreferrer">
            Bundeslebensmittelschlüssel 4.0
          </a>{' '}
          des Max Rubner-Instituts (CC BY 4.0), gerundet.
        </p>
        <p>
          Übungsbibliothek auf Basis von{' '}
          <a className="text-ink underline" href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noreferrer">
            free-exercise-db
          </a>{' '}
          (gemeinfrei).
        </p>
        <p>Barcode-Erkennung mit ZXing als WebAssembly.</p>
      </Card>

      <SectionTitle>Rechtliches</SectionTitle>
      <Group>
        <ListRow title="Datenschutz" onClick={() => open('datenschutz')} />
        <ListRow title="Impressum" onClick={() => open('impressum')} />
      </Group>
    </Screen>
  )
}
