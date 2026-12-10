import { useSyncExternalStore } from 'react'

/**
 * EduOS runs on tablets and computers only. A phone is a touch screen whose
 * shorter side is under 600px (so a phone turned sideways still counts);
 * on a mouse-driven computer only a very narrow window (under 640px) does.
 */
function isPhoneNow() {
  const w = window.innerWidth
  const h = window.innerHeight
  const touch = window.matchMedia('(pointer: coarse)').matches
  return touch ? Math.min(w, h) < 600 : w < 640
}

function subscribe(onChange: () => void) {
  window.addEventListener('resize', onChange)
  window.addEventListener('orientationchange', onChange)
  return () => {
    window.removeEventListener('resize', onChange)
    window.removeEventListener('orientationchange', onChange)
  }
}

export function useIsPhone() {
  return useSyncExternalStore(subscribe, isPhoneNow, () => false)
}
