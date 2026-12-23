// Which steps the website shows first, from what the browser says about itself.

export type Device = 'ios' | 'android' | 'desktop'

export function deviceOf(ua: string, touchPoints = 0): Device {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ios'
  return /Android/.test(ua) ? 'android' : 'desktop'
}

/** The built-in browsers of social apps cannot install a web app. */
export const isInApp = (ua: string): boolean => /Instagram|FBAN|FBAV|FB_IAB|musical_ly|Bytedance|TikTok|Snapchat|LinkedInApp|Pinterest|Line\//.test(ua)
