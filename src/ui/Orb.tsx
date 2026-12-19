// The glowing dot from the logo, alive: its colours turn slowly, faster while it listens
// or thinks, and the white core breathes while it listens or speaks.

import { useId } from 'react'
import { cx } from './kit'

export type OrbState = 'idle' | 'listening' | 'busy' | 'speaking'

export function Orb({ size, state = 'idle', className }: { size: number; state?: OrbState; className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} aria-hidden className={cx('orb block', `orb-${state}`, className)}>
      <defs>
        <filter id={`g${id}`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="34" />
        </filter>
        <filter id={`i${id}`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <radialGradient id={`c${id}`} cx="46%" cy="42%" r="60%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#e9fff1" />
          <stop offset="1" stopColor="#b6f7cf" />
        </radialGradient>
        <clipPath id={`k${id}`}>
          <circle cx="256" cy="256" r="256" />
        </clipPath>
      </defs>
      <g clipPath={`url(#k${id})`}>
        <rect width="512" height="512" fill="#0a0a0c" />
        <g className="orb-spin" filter={`url(#g${id})`}>
          <circle cx="226" cy="236" r="78" fill="#1f6bff" />
          <circle cx="288" cy="230" r="74" fill="#14c25a" />
          <circle cx="258" cy="290" r="74" fill="#ff3348" />
        </g>
        <g className="orb-spin orb-spin-back" filter={`url(#i${id})`} opacity="0.9">
          <circle cx="236" cy="246" r="50" fill="#3d84ff" />
          <circle cx="278" cy="242" r="48" fill="#2ee072" />
          <circle cx="257" cy="278" r="48" fill="#ff4a5c" />
        </g>
        <circle className="orb-core" cx="256" cy="256" r="44" fill={`url(#c${id})`} />
      </g>
    </svg>
  )
}
