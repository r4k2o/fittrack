// The week in one to three sentences and a line to carry on with, on top of the figures.
// The model writes them for the week under review; the app's own sentences stand in while
// there is no key, no connection or no answer.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { aiConfig } from '../../adapters/vision'
import { weekWords, writeWeekWords } from '../../store/weektext'
import { IconSparkle } from '../../ui/icons'
import { CardTitle } from '../../ui/kit'

export function WeekWords({ week, today, ask }: { week: string; today: string; ask: boolean }) {
  const words = useLiveQuery(() => weekWords(week, today), [week, today])
  const [writing, setWriting] = useState(false)
  const asked = useRef<string | null>(null)

  useEffect(() => {
    if (!ask || !words?.stale || asked.current === week) return
    asked.current = week
    let live = true
    void aiConfig().then(async (cfg) => {
      if (!cfg || !live) return
      setWriting(true)
      await writeWeekWords(week, words.facts)
      if (live) setWriting(false)
    })
    return () => {
      live = false
      setWriting(false)
    }
    // asked once per visit: the figures do not change while the page is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, week, words?.stale])

  if (!words) return null
  return (
    <section className="card animate-rise mb-3 p-5" aria-busy={writing}>
      <CardTitle icon={<IconSparkle size={18} />}>Zusammenfassung</CardTitle>
      {writing ? (
        <div className="mt-3 animate-pulse space-y-2.5" aria-label="Zusammenfassung wird geschrieben">
          <div className="h-3.5 rounded-full bg-fill" />
          <div className="h-3.5 rounded-full bg-fill" />
          <div className="h-3.5 w-2/3 rounded-full bg-fill" />
        </div>
      ) : (
        <>
          <p className="mt-1.5 text-base">{words.text}</p>
          <p className="mt-3 text-title3">{words.quote}</p>
        </>
      )}
    </section>
  )
}
