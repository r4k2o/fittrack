// Workout times go to the iPhone calendar through a Shortcut the user builds once: a web
// app cannot reach the calendar itself. The app opens shortcuts://run-shortcut with the
// changes as JSON; the Shortcut deletes each event by its id in the notes and adds the new
// one. This screen turns it on, names the Shortcut, tests it and explains how to build it.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { useSetting } from '../../hooks'
import { DEFAULT_SHORTCUT_NAME, shortcutUrl } from '../../lib/assistant'
import { testOps, upcomingCalendar } from '../../store/assistant'
import { setSetting } from '../../store/settings'
import { IconCalendar } from '../../ui/icons'
import { Button, Card, Field, IconTile, Notice, Screen, SectionTitle, Segmented, TextInput, Toggle } from '../../ui/kit'

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-fill text-[14px] font-bold tabular-nums">{n}</span>
      <div className="min-w-0 flex-1 pt-0.5 text-[15px] leading-snug text-ink-2">{children}</div>
    </li>
  )
}

const B = ({ children }: { children: ReactNode }) => <b className="font-semibold text-ink">{children}</b>

export default function CalendarSettings() {
  const saved = useSetting('calendarShortcut')
  const [draft, setName] = useState<string | null>(null)
  const name = draft ?? saved?.name ?? DEFAULT_SHORTCUT_NAME
  const on = saved?.on ?? false
  const buffer = useSetting('calendarBufferMin') ?? 30
  // Times set before the calendar was on never reached it: they can be sent now.
  const waiting = useLiveQuery(() => upcomingCalendar(), [saved])
  const shortcutName = name.trim() || DEFAULT_SHORTCUT_NAME

  const save = (next: { name?: string; on?: boolean }) => void setSetting('calendarShortcut', { name: (next.name ?? name).trim() || DEFAULT_SHORTCUT_NAME, on: next.on ?? on })
  const run = (del: boolean) => {
    const ops = del ? [{ id: 'balance-test', action: 'delete' as const }] : testOps()
    window.location.href = shortcutUrl(shortcutName, ops)
  }

  return (
    <Screen back="/more" title="Kalender">
      <Card className="!p-5">
        <div className="flex items-center gap-3">
          <IconTile tone="danger" size={44}>
            <IconCalendar size={24} />
          </IconTile>
          <div>
            <p className="text-[17px] font-bold">iPhone-Kalender</p>
            <p className="text-[15px] text-ink-2">Über einen Kurzbefehl</p>
          </div>
        </div>
        <p className="mt-3 text-[15px] text-ink-2">
          Legt der Assistent eine Trainingszeit fest oder verschiebt ein Training, startet die App deinen Kurzbefehl. Er trägt das Training in deinen Kalender ein und löscht den alten Termin. Die App
          selbst bekommt keinen Zugriff auf deinen Kalender.
        </p>
      </Card>

      <Card className="mt-3 !p-0">
        <Toggle checked={on} onChange={(v) => save({ on: v })} label="Kalender aktualisieren" hint="Nach jeder Änderung an einer Trainingszeit" />
      </Card>
      {on && waiting && waiting.length > 0 && (
        <Button block className="mt-3" onClick={() => (window.location.href = shortcutUrl(shortcutName, waiting))}>
          {waiting.length === 1 ? 'Geplantes Training neu eintragen' : `${waiting.length} geplante Trainings neu eintragen`}
        </Button>
      )}

      <div className="mt-3">
        <Field label="Puffer nach dem Training" hint={`Für Hin- und Rückweg und Duschen: ein 45-Minuten-Training steht ${45 + buffer} Minuten im Kalender.`}>
          <Segmented value={buffer} onChange={(v) => void setSetting('calendarBufferMin', v)} options={[0, 15, 30, 45, 60].map((m) => ({ value: m, label: m ? `${m} Min` : 'Keiner' }))} />
        </Field>
      </div>

      <div className="mt-3">
        <Field label="Name des Kurzbefehls" hint="Genau so, wie er in der Kurzbefehle-App heißt">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} onBlur={() => save({ name })} autoCapitalize="off" autoCorrect="off" />
        </Field>
      </div>

      <div className="mt-3 flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={() => run(false)}>
          Test anlegen
        </Button>
        <Button variant="secondary" className="flex-1" onClick={() => run(true)}>
          Test löschen
        </Button>
      </div>
      <p className="mt-2 px-1 text-[13px] text-ink-3">Ein Termin morgen um 18:00 Uhr, 15 Minuten. Danach oben links auf „Zurück“ tippen.</p>

      <SectionTitle>Kurzbefehl einrichten</SectionTitle>
      <Card>
        <ol className="flex flex-col gap-3.5">
          <Step n={1}>
            Öffne die App <B>Kurzbefehle</B>, tippe auf <B>+</B> und nenne den Kurzbefehl <B>{shortcutName}</B>.
          </Step>
          <Step n={2}>
            Füge <B>Wörterbuch abrufen</B> hinzu, mit der <B>Kurzbefehleingabe</B> als Quelle. Dann <B>Wörterbuchwert abrufen</B>: Wert für <B>events</B>.
          </Step>
          <Step n={3}>
            Füge <B>Wiederholen mit jedem Objekt</B> im Wörterbuchwert hinzu. Alles Weitere kommt in diese Schleife.
          </Step>
          <Step n={4}>
            <B>Wörterbuchwert abrufen</B>: Wert für <B>id</B> im <B>Wiederholungsobjekt</B>. Dann <B>Kalenderereignisse suchen</B> mit dem Filter <B>Notizen enthält</B> diesem Wert, und danach{' '}
            <B>Ereignisse entfernen</B>.
          </Step>
          <Step n={5}>
            <B>Wörterbuchwert abrufen</B>: Wert für <B>action</B> im Wiederholungsobjekt. Dann <B>Wenn</B> der Wert <B>ist upsert</B>:
          </Step>
          <Step n={6}>
            Darin je ein <B>Wörterbuchwert abrufen</B> für <B>title</B>, <B>start</B> und <B>end</B>, dann <B>Neues Ereignis hinzufügen</B>: Titel, Beginn und Ende aus diesen Werten, bei{' '}
            <B>Kalender</B> deinen Trainings-Kalender wählen (siehe Farbe unten) und bei <B>Notizen</B> den Wert von <B>id</B> eintragen.
          </Step>
          <Step n={7}>Fertig. Tippe oben auf „Test anlegen“. Beim ersten Mal fragt das iPhone, ob der Kurzbefehl den Kalender nutzen darf: Immer erlauben.</Step>
        </ol>
      </Card>
      <SectionTitle>Farbe</SectionTitle>
      <Card>
        <p className="text-[15px] leading-snug text-ink-2">
          Auf dem iPhone kommt die Farbe eines Termins von seinem Kalender. Damit deine Trainings grün sind, wähle im Kurzbefehl bei <B>Neues Ereignis hinzufügen</B> → <B>Kalender</B> deinen grünen
          Trainings-Kalender.
        </p>
        <p className="mt-2 text-[15px] leading-snug text-ink-2">
          Noch keinen? In der App <B>Kalender</B> unten auf <B>Kalender</B> tippen, <B>Kalender hinzufügen</B>, Name <B>Training</B>, Farbe <B>Grün</B>. Danach oben „Geplante Trainings neu eintragen“.
        </p>
      </Card>
      <Notice className="mt-3">
        Jeder Termin hat eine Kennung wie <span className="font-mono text-[13px]">balance-2026-12-21</span> in den Notizen. Daran findet der Kurzbefehl ihn beim Verschieben wieder: diese Zeile im Termin
        bitte stehen lassen.
      </Notice>
    </Screen>
  )
}
