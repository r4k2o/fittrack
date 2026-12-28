// The step of the weekly summary for food: what is still there and a proposal for the next
// days. It can be skipped, and nothing in it is tied to a day.

import { useLiveQuery } from 'dexie-react-hooks'
import { portionsText } from '../../lib/menu'
import { menuNow } from '../../store/menu'
import { IconPot } from '../../ui/icons'
import { Button, Group, ListRow, StickyFooter } from '../../ui/kit'
import { Proposal } from '../food/kitchen/Proposal'

export function FoodAhead({ today, onDone }: { today: string; onDone: () => void }) {
  const now = useLiveQuery(() => menuNow(today), [today])
  const have = now && [...now.batches.map((b) => `${b.recipe.name} (${portionsText(b.left)})`), ...now.picks.map((p) => p.recipe.name)]
  return (
    <>
      <h2 className="px-1 text-title2">Worauf hast du Lust?</h2>
      <p className="mb-4 mt-1 px-1 text-base text-ink-2">Ein paar Gerichte für die nächsten Tage. Tausch, was dir nicht passt, oder überspring das einfach.</p>
      {!!have?.length && (
        <Group className="mb-4">
          <ListRow icon={<IconPot size={20} />} title="Noch da" subtitle={have.join(', ')} />
        </Group>
      )}
      <Proposal
        onDone={onDone}
        footer={(take) => (
          <StickyFooter>
            <Button size="lg" variant="secondary" className="!bg-surface shadow-float" onClick={onDone}>
              Überspringen
            </Button>
            {take}
          </StickyFooter>
        )}
      />
    </>
  )
}
