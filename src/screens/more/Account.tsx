// The account tab: the goal on top, then what is left to set up, the most important first.
// Plan, recipes, cardio and photos live in their own tabs and are not repeated here.

import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { useBackupDue, useSetting, useTarget, useToday } from '../../hooks'
import { daysBetween, localDay } from '../../lib/dates'
import { fmt1, fmtInt } from '../../lib/format'
import { GOALS } from '../../lib/nutrition'
import { latestMetric } from '../../store/metrics'
import { getActiveGoal } from '../../store/profile'
import { IconBasket, IconChevronRight, IconCloudUp, IconContrast, IconInfo, IconPhone, IconShield, IconSliders, IconSparkle, IconUser } from '../../ui/icons'
import { Card, Group, ListRow, Screen, Segmented } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { setTheme, useTheme, type Theme } from '../../ui/theme'

const THEMES: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Hell' },
  { value: 'dark', label: 'Dunkel' },
  { value: 'system', label: 'System' },
]

export default function Account() {
  const navigate = useNavigate()
  const today = useToday()
  const target = useTarget(today)
  const goal = useLiveQuery(() => getActiveGoal())
  const weight = useLiveQuery(() => latestMetric('weight'))
  const lastBackupAt = useSetting('lastBackupAt')
  const aiKey = useSetting('aiApiKey')
  const theme = useTheme()
  const go = (to: string) => navigate(to)

  const backupDue = useBackupDue()
  const backupAge = lastBackupAt ? daysBetween(localDay(new Date(lastBackupAt)), today) : null

  return (
    <Screen title="Account">
      {backupDue && (
        <button type="button" onClick={() => go('/more/backup')} className="press mb-4 flex w-full items-center gap-3.5 rounded-[20px] bg-warn-soft px-4 py-3.5 text-left text-warn-ink">
          <IconShield size={22} className="shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold">{backupDue.never ? 'Noch kein Backup' : `Letztes Backup vor ${backupDue.days} Tagen`}</span>
            <span className="block text-[15px] opacity-85">Deine Daten liegen nur auf diesem iPhone.</span>
          </span>
          <IconChevronRight size={18} className="shrink-0 opacity-70" />
        </button>
      )}
      <button type="button" onClick={() => go('/more/profile')} className="grad-card grad-blue press animate-rise block w-full p-5 text-left">
        <div className="flex items-center gap-3.5">
          <span className="glass-on-color flex size-14 shrink-0 items-center justify-center rounded-full">
            <IconUser size={26} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-title2">{goal ? GOALS[goal.type].label : 'Noch kein Ziel'}</p>
            <p className="truncate text-[17px] text-white/85">{[weight ? `${fmt1(weight.value)} kg` : null, target ? `${fmtInt(target.kcal)} kcal/Tag` : null].filter(Boolean).join(' · ')}</p>
          </div>
          <IconChevronRight size={20} className="text-white/80" />
        </div>
        {target && (
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              { label: 'Eiweiß', g: target.proteinG },
              { label: 'Kohlenh.', g: target.carbsG },
              { label: 'Fett', g: target.fatG },
            ].map((m) => (
              <div key={m.label} className="glass-on-color rounded-[16px] py-2.5">
                <div className="text-[20px] font-bold tabular-nums">{m.g} g</div>
                <div className="text-[15px] text-white/85">{m.label}</div>
              </div>
            ))}
          </div>
        )}
      </button>

      <Group className="mt-5">
        <ListRow className="min-h-[60px]" icon={<IconSliders size={24} />} title="Kalorien und Makros" onClick={() => go('/more/targets')} />
        <ListRow className="min-h-[60px]" icon={<IconSparkle size={24} />} title="KI-Funktionen" detail={aiKey ? 'An' : 'Aus'} onClick={() => go('/more/ai')} />
        <ListRow className="min-h-[60px]" icon={<IconCloudUp size={24} />} title="Backup" detail={backupAge == null ? 'Nie' : backupAge === 0 ? 'Heute' : `vor ${backupAge} T.`} onClick={() => go('/more/backup')} />
      </Group>

      <Card className="mt-4 !p-4 !pt-3">
        <p id="theme-label" className="flex min-h-8 items-center gap-3.5 text-[17px]">
          <span className="flex size-8 items-center justify-center text-ink-2">
            <IconContrast size={24} />
          </span>
          Darstellung
        </p>
        <Segmented
          className="mt-3"
          value={theme}
          options={THEMES}
          onChange={(t) => {
            haptic()
            setTheme(t)
          }}
        />
      </Card>

      <Group className="mt-4">
        <ListRow className="min-h-[60px]" icon={<IconBasket size={24} />} title="Lebensmittel" onClick={() => go('/more/foods')} />
        <ListRow className="min-h-[60px]" icon={<IconPhone size={24} />} title="Gerätetest" onClick={() => go('/more/device-check')} />
        <ListRow className="min-h-[60px]" icon={<IconInfo size={24} />} title="Info" onClick={() => go('/more/about')} />
        {import.meta.env.VITE_DEMO === '1' && <ListRow className="min-h-[60px]" icon={<IconUser size={24} />} title="Onboarding ansehen" onClick={() => go('/welcome')} />}
      </Group>
    </Screen>
  )
}
