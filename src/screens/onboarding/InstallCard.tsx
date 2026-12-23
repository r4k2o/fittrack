// Shown in Safari on the iPhone: the app belongs on the home screen, where it has its own storage.

import { IconPhone, IconPlus, IconShare } from '../../ui/icons'
import { IconTile } from '../../ui/kit'

export function InstallCard() {
  const steps = [
    {
      icon: <IconShare size={18} />,
      text: (
        <>
          In Safari links neben der Adresse auf die <b>drei Balken</b> tippen, dann auf <b>Teilen</b>. Auf älteren iPhones steht Teilen gleich unten in der Leiste.
        </>
      ),
    },
    {
      icon: <IconPlus size={18} />,
      text: (
        <>
          <b>Zum Home-Bildschirm</b> wählen. Ab iOS 26 „Als Web-App öffnen“ eingeschaltet lassen.
        </>
      ),
    },
    { icon: <IconPhone size={18} />, text: <>Balance über das neue Symbol öffnen und dort starten.</> },
  ]
  return (
    <div className="relative flex min-h-dvh flex-col justify-center px-5 pb-10 pt-[env(safe-area-inset-top)]">
      <img src={`${import.meta.env.BASE_URL}pwa-192.png`} alt="" className="mx-auto size-20 rounded-2xl shadow-float" />
      <h1 className="mt-6 text-center text-title">Balance installieren</h1>
      <p className="mt-2 text-center text-base text-ink-2">Drei Schritte, dann läuft sie wie jede andere App.</p>
      <div className="card mx-auto mt-8 w-full max-w-sm space-y-4 p-5">
        {steps.map((s, i) => (
          <div key={i} className="flex items-start gap-3">
            <IconTile tone="brand">
              {s.icon}
            </IconTile>
            <p className="pt-2.5 text-subhead leading-snug">{s.text}</p>
          </div>
        ))}
      </div>
      <p className="mx-auto mt-5 max-w-sm text-center text-subhead text-ink-2">Deine Daten liegen in der installierten App, die ihren eigenen Speicher hat, getrennt von Safari.</p>
    </div>
  )
}
