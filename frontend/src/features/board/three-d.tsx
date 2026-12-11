// The 3D workspace: school solids for maths, engineering parts for
// technical drawing and mechanics, and machines (gears, an engine) running.
// All stay mounted, so switching back and forth keeps what each was showing.
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { Segmented } from './board-ui'
import { MachinesTool } from './machines-tool'
import { MechTool } from './mech-tool'
import type { RevolveSource, SketchSource } from './mech'
import { SolidTool } from './solid-tool'
import type { IncomingSolid } from './solid-tool'

type Set = 'school' | 'engineering' | 'machines'

export function ThreeD({
  incoming,
  incomingPart,
  incomingSketch,
  active = true,
}: {
  incoming?: IncomingSolid | null
  incomingPart?: RevolveSource | null
  incomingSketch?: SketchSource | null
  active?: boolean
}) {
  const [set, setSet] = useState<Set>(() => (incomingPart || incomingSketch ? 'engineering' : 'school'))
  const [seen, setSeen] = useState({ solid: incoming?.id ?? null, part: incomingPart?.id ?? null, sketch: incomingSketch?.id ?? null })

  // Whatever was sent last decides which set is showing.
  if (incoming && incoming.id !== seen.solid) {
    setSeen((s) => ({ ...s, solid: incoming.id }))
    setSet('school')
  }
  if (incomingPart && incomingPart.id !== seen.part) {
    setSeen((s) => ({ ...s, part: incomingPart.id }))
    setSet('engineering')
  }
  if (incomingSketch && incomingSketch.id !== seen.sketch) {
    setSeen((s) => ({ ...s, sketch: incomingSketch.id }))
    setSet('engineering')
  }

  const switcher = (
    <Segmented
      label="Which 3D set"
      value={set}
      onChange={setSet}
      className="shrink-0"
      options={[
        ['school', 'School solids'],
        ['engineering', 'Engineering'],
        ['machines', 'Machines'],
      ]}
    />
  )
  return (
    <>
      <div className={cn('h-full', set !== 'school' && 'hidden')}>
        <SolidTool incoming={incoming} active={active && set === 'school'} switcher={switcher} />
      </div>
      <div className={cn('h-full', set !== 'engineering' && 'hidden')}>
        <MechTool incoming={incomingPart} incomingSketch={incomingSketch} active={active && set === 'engineering'} switcher={switcher} />
      </div>
      <div className={cn('h-full', set !== 'machines' && 'hidden')}>
        <MachinesTool active={active && set === 'machines'} switcher={switcher} />
      </div>
    </>
  )
}
