import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { EduosLoader } from '@/components/brand/eduos-loader'
import { useOnboarding } from './state'

/**
 * "Set up a school" always starts a fresh setup. In this preview the school
 * lives in the browser, so a school already set up here would otherwise send
 * the visitor straight to its dashboard.
 */
export function StartSetup() {
  const { reset } = useOnboarding()
  const navigate = useNavigate()
  useEffect(() => {
    reset()
    navigate('/onboarding/account', { replace: true })
  }, [reset, navigate])
  return <EduosLoader fullscreen />
}
