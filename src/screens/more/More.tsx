import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { useBackupDue, useSetting, useTarget, useToday } from '../../hooks'
import { daysBetween, localDay } from '../../lib/dates'
import { fmt1, fmtInt } from '../../lib/format'
import { GOALS } from '../../lib/nutrition'
import { latestMetric } from '../../store/metrics'
import { getActiveGoal } from '../../store/profile'
import { IconCalendar, IconCamera, IconChevronRight, IconFood, IconHeart, IconImage, IconInfo, IconList, IconPhone, IconShield, IconTarget, IconTimer, IconTrain, IconUser } from '../../ui/icons'
import { activePlan } from '../../store/plans'
import { Group, ListRow, Screen, SectionTitle } from '../../ui/kit'

export default function More() {
  const navigate = useNavigate()
  const today = useToday()
  const target = useTarget(today)
  const goal = useLiveQuery(() => getActiveGoal())
  const weight = useLiveQuery(() => latestMetric('weight'))
  const lastBackupAt = useSetting('lastBackupAt')
  const foodList = useSetting('foodList')
  const deviceCheck = useSetting('deviceCheck')
  const aiKey = useSetting('aiApiKey')
  const kitchenSet = useSetting('kitchenProfile')?.set
  const calendar = useSetting('calendarShortcut')
  const plan = useLiveQuery(async () => (await activePlan()) ?? null, [])
  const go = (to: string) => navigate(to)

  const backupDue = useBackupDue()
  const backupAge = lastBackupAt ? daysBetween(localDay(new Date(lastBackupAt)), today) : null
  const checks = deviceCheck ? Object.values(deviceCheck.results) : []

  return (
    <Screen title="Mehr">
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
            <p className="truncate text-[17px] text-white/85">{[weight ? `${fmt1(weight.value)} kg` : null, target ? `${fmtInt(target.kcal)} kcal am Tag` : null].filter(Boolean).join(' · ')}</p>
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

      <SectionTitle>Ziele und Plan</SectionTitle>
      {import.meta.env.VITE_DEMO === '1' && (
        <Group>
          <ListRow icon={<IconInfo size={18} />} title="Onboarding ansehen" onClick={() => go('/welcome')} />
        </Group>
      )}
      <Group>
        <ListRow icon={<IconTarget size={18} />} iconTone="brand" title="Kalorien und Makros" onClick={() => go('/more/targets')} />
        <ListRow icon={<IconUser size={18} />} iconTone="indigo" title="Profil und Ziel" onClick={() => go('/more/profile')} />
        <ListRow
          icon={<IconTrain size={18} />}
          iconTone="train"
          title="Trainingsplan"
          detail={plan ? undefined : 'Keiner'}
          onClick={() => go(plan ? '/train/plan' : '/train/plan/new')}
        />
      </Group>

      <SectionTitle>Erfassen</SectionTitle>
      <Group>
        <ListRow icon={<IconHeart size={18} />} iconTone="pink" title="Apple Health" onClick={() => go('/more/health')} />
        <ListRow icon={<IconCamera size={18} />} iconTone="food" title="KI-Funktionen" detail={aiKey ? undefined : 'Aus'} onClick={() => go('/more/ai')} />
        <ListRow icon={<IconCalendar size={18} />} iconTone="danger" title="Kalender" detail={calendar?.on ? undefined : 'Aus'} onClick={() => go('/more/calendar')} />
        <ListRow icon={<IconList size={18} />} iconTone="amber" title="Rezepte und Mahlzeiten" onClick={() => go('/food/add?tab=recipes')} />
        <ListRow icon={<IconFood size={18} />} iconTone="food" title="Küche und Ernährung" detail={kitchenSet ? undefined : 'Einrichten'} onClick={() => go('/more/kitchen')} />
        <ListRow icon={<IconTimer size={18} />} iconTone="protein" title="Cardio" onClick={() => go('/train/cardio')} />
        <ListRow icon={<IconImage size={18} />} iconTone="body" title="Fortschrittsfotos" onClick={() => go('/progress/photos')} />
      </Group>

      <SectionTitle>Daten</SectionTitle>
      <Group>
        <ListRow icon={<IconShield size={18} />} iconTone="slate" title="Backup" detail={backupAge == null ? 'Nie' : backupAge === 0 ? 'Heute' : `vor ${backupAge} T.`} onClick={() => go('/more/backup')} />
        <ListRow icon={<IconFood size={18} />} iconTone="brand" title="Lebensmittel" detail={foodList ? fmtInt(foodList.count) : undefined} onClick={() => go('/more/foods')} />
        <ListRow icon={<IconTrain size={18} />} iconTone="slate" title="Übungen" onClick={() => go('/train/exercises')} />
      </Group>

      <SectionTitle>Dieses iPhone</SectionTitle>
      <Group>
        <ListRow
          icon={<IconPhone size={18} />}
          iconTone="slate"
          title="Gerätetest"
          detail={deviceCheck ? `${checks.filter((c) => c.ok).length}/${checks.length}` : undefined}
          onClick={() => go('/more/device-check')}
        />
        <ListRow icon={<IconInfo size={18} />} iconTone="slate" title="Info" detail={__APP_VERSION__} onClick={() => go('/more/about')} />
      </Group>
    </Screen>
  )
}
