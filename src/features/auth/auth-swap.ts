import { createContext, useCallback, useContext } from 'react'
import { useNavigate } from 'react-router-dom'

/** Go to another auth screen, letting the shared green panel slide across. */
export type SwapTo = (to: string, before?: () => void) => void

export const AuthSwapContext = createContext<SwapTo | null>(null)

/**
 * Inside the auth frame (sign-in and school setup) this runs the panel swap;
 * anywhere else it simply navigates.
 */
export function useAuthSwap(): SwapTo {
  const swap = useContext(AuthSwapContext)
  const navigate = useNavigate()
  const plain = useCallback<SwapTo>(
    (to, before) => {
      before?.()
      navigate(to)
    },
    [navigate],
  )
  return swap ?? plain
}
