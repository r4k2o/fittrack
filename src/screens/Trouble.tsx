// Stands in for a page that failed. Where loading the app again helps, it does so once by
// itself and comes back to the same page; otherwise it says so and offers a way on.

import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useRouteError } from 'react-router-dom'
import { errorLine, shouldReload } from '../lib/recovery'
import { IconRepeat } from '../ui/icons'
import { Button, EmptyState, Spinner } from '../ui/kit'

const LAST = 'balance-reload'

const lastReload = () => Number(sessionStorage.getItem(LAST)) || null

export function Trouble() {
  const error = useRouteError()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [reloading] = useState(() => shouldReload(error, lastReload()))

  useEffect(() => {
    if (!reloading) return
    sessionStorage.setItem(LAST, String(Date.now()))
    window.location.reload()
  }, [reloading])

  if (reloading)
    return (
      <div className="flex min-h-dvh items-center justify-center text-ink-2">
        <Spinner />
      </div>
    )
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 pb-32 text-center">
      <EmptyState icon={<IconRepeat size={28} />} title="Das hat nicht geklappt">
        Lade die App neu. Deine Einträge bleiben erhalten.
      </EmptyState>
      <Button block size="lg" onClick={() => window.location.reload()}>
        Neu laden
      </Button>
      {pathname !== '/today' && (
        <Button block size="lg" variant="ghost" className="mt-2" onClick={() => navigate('/today', { replace: true })}>
          Zur Startseite
        </Button>
      )}
      <p className="mt-8 text-footnote text-ink-2">Kommt das wieder, hilft ein Bildschirmfoto dieser Zeile:</p>
      <p className="mt-1 select-text break-words text-footnote text-ink-2">
        {errorLine(error)} · {__APP_VERSION__}
      </p>
    </main>
  )
}
