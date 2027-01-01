// Photo logging, speaking and the assistant need the user's own key for a model. The key is
// stored only on this phone and never goes into a backup. One card per provider says how
// much is free and how to get the key; model and daily limit are there for those who look.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { aiConfig, testConnection, usedToday } from '../../adapters/vision'
import { useSetting } from '../../hooks'
import { PROVIDERS, type AiProvider } from '../../lib/ai'
import { setSetting } from '../../store/settings'
import { IconArrowRight, IconChevronDown, IconKey, IconLock, IconZap } from '../../ui/icons'
import { Button, Card, cx, Field, inputCls, Notice, NumberInput, Screen, Segmented, Spinner, TextInput } from '../../ui/kit'

export default function AiSettings() {
  const provider = useSetting('aiProvider') ?? 'gemini'
  const savedKey = useSetting('aiApiKey')
  const model = useSetting('aiModel')
  const limit = useSetting('aiDailyLimit')
  const photoNote = useSetting('photoNote')
  const used = useLiveQuery(() => usedToday(), [])
  const [key, setKey] = useState('')
  const [more, setMore] = useState(false)
  const [test, setTest] = useState<{ busy: boolean; ok?: boolean; text?: string } | null>(null)
  const p = PROVIDERS[provider]
  const max = limit ?? p.limit
  useEffect(() => setKey(savedKey ?? ''), [savedKey])

  const run = async () => {
    setTest({ busy: true })
    try {
      const cfg = await aiConfig()
      if (!cfg) throw new Error('Zuerst einen Schlüssel eintragen.')
      setTest({ busy: false, ok: true, text: await testConnection(cfg) })
    } catch (e) {
      setTest({ busy: false, ok: false, text: e instanceof Error ? e.message : String(e) })
    }
  }

  return (
    <Screen back="/more" title="KI-Funktionen">
      <Segmented
        value={provider}
        options={(Object.keys(PROVIDERS) as AiProvider[]).map((k) => ({ value: k, label: PROVIDERS[k].label }))}
        onChange={(v) => {
          void setSetting('aiProvider', v)
          void setSetting('aiModel', null)
          void setSetting('aiDailyLimit', null)
          setTest(null)
        }}
      />

      <Card className="mt-4">
        <div className="space-y-3 text-base leading-snug">
          <p className="flex gap-3">
            <IconZap size={20} className="mt-px shrink-0 text-ink-2" />
            {p.allowance}
          </p>
          <p className="flex gap-3">
            <IconKey size={20} className="mt-px shrink-0 text-ink-2" />
            {p.keyHow}
          </p>
        </div>
        <a
          href={p.keyUrl}
          target="_blank"
          rel="noreferrer"
          className="press mt-4 flex min-h-12 items-center justify-center gap-2 rounded-full bg-fill text-headline"
        >
          Schlüssel holen <IconArrowRight size={18} />
        </a>
      </Card>

      <div className="mt-5">
        <Field
          label="API-Schlüssel"
          hint={
            <span className="inline-flex items-center gap-1.5">
              <IconLock size={14} /> Bleibt auf diesem Gerät
            </span>
          }
        >
          <TextInput type="password" autoComplete="off" spellCheck={false} placeholder="Schlüssel einfügen" value={key} onChange={(e) => setKey(e.target.value)} onBlur={() => void setSetting('aiApiKey', key.trim() || null)} />
        </Field>
      </div>

      {savedKey && (
        <Card className="mt-5">
          <div className="flex items-baseline justify-between">
            <p className="text-headline">Heute</p>
            <p className="text-subhead tabular-nums text-ink-2">
              <b className="text-ink">{used ?? 0}</b> von {max} Anfragen
            </p>
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-fill">
            <div className="h-full rounded-full bg-ink" style={{ width: `${Math.min(100, ((used ?? 0) / max) * 100)}%` }} />
          </div>
          <Button block variant="secondary" className="mt-4" disabled={test?.busy} onClick={() => void run()}>
            {test?.busy ? <Spinner /> : 'Verbindung testen'}
          </Button>
          {test && !test.busy && (
            <Notice tone={test.ok ? 'ok' : 'danger'} className="mt-3">
              {test.text}
            </Notice>
          )}
          <Button
            block
            variant="ghost"
            className="mt-1 !text-danger"
            onClick={() => {
              setKey('')
              void setSetting('aiApiKey', null)
              setTest(null)
            }}
          >
            Schlüssel entfernen
          </Button>
        </Card>
      )}

      <div className="mt-5">
        <Field label="Gilt für jedes Foto" hint="Wird mit jedem Essensfoto mitgeschickt.">
          <textarea
            key={photoNote}
            rows={2}
            defaultValue={photoNote ?? ''}
            placeholder="z. B. Faschiertes ist bei mir immer vegan"
            onBlur={(e) => void setSetting('photoNote', e.target.value.trim())}
            className={cx(inputCls, 'resize-none py-3 leading-snug')}
          />
        </Field>
      </div>

      <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="press mx-auto mt-4 flex min-h-11 items-center gap-1.5 px-4 text-subhead font-semibold text-ink-2">
        Modell und Tageslimit
        <IconChevronDown size={16} className={cx('transition-transform duration-300', more && 'rotate-180')} />
      </button>
      {more && (
        <div className="animate-in mt-2 space-y-4">
          <Field label="Modell">
            <TextInput autoCapitalize="off" autoCorrect="off" spellCheck={false} value={model ?? ''} placeholder={p.model} onChange={(e) => void setSetting('aiModel', e.target.value.trim() || null)} />
          </Field>
          <Field label="Anfragen pro Tag" hint="Danach pausieren die KI-Funktionen bis morgen.">
            <NumberInput value={max} integer ariaLabel="Anfragen pro Tag" onChange={(n) => void setSetting('aiDailyLimit', n && n > 0 ? n : null)} />
          </Field>
        </div>
      )}
    </Screen>
  )
}
