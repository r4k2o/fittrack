// Opened from inside the installed app there is no browser bar, so "Zurück" leads to the app.
if (matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone)
  for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-home]')) a.href = '../../#/more/about'

export {}
