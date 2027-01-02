import { expect, test } from 'vitest'
import { createWheelMotion } from '@/components/race-cars/car-preview-motion'

test('spins once per 24 seconds even at unequal render intervals', () => {
    const motion = createWheelMotion()
    const initial = motion.advance(0).clone()
    expect(initial.angleTo(motion.advance(6))).toBeCloseTo(Math.PI / 2)
    motion.advance(5)
    expect(initial.angleTo(motion.advance(1))).toBeCloseTo(Math.PI)
    expect(initial.angleTo(motion.advance(12))).toBeCloseTo(0)
})

test.each([
    ['horizontal yaw', [0, 0], [0.4, 0], 'y', 1],
    ['vertical pitch', [0, 0], [0, 0.4], 'x', -1],
    ['tangential roll', [1, 0], [0, 1], 'z', 1],
] as const)('steers around %s and smooths changes over time', (_, start, end, axis, sign) => {
    const motion = createWheelMotion()
    const idle = createWheelMotion()
    motion.point(start[0], start[1])
    motion.point(end[0], end[1])
    const initial = motion.advance(0).clone()
    expect(initial.angleTo(idle.advance(0))).toBeCloseTo(0)
    const first = motion.advance(0.03).clone().multiply(idle.advance(0.03).clone().invert())
    const settled = motion.advance(0.5).clone().multiply(idle.advance(0.5).clone().invert())
    expect(sign * first[axis]).toBeGreaterThan(0.05)
    expect(sign * settled[axis]).toBeGreaterThan(sign * first[axis])
    if (axis === 'z') expect(Math.abs(settled.z)).toBeGreaterThan(Math.hypot(settled.x, settled.y))
    else expect(Math.hypot(settled.z, settled[axis === 'x' ? 'y' : 'x'])).toBeCloseTo(0)
})

test('seeds late pointer attachment and breaks continuity on leave and reduced-motion reset', () => {
    const motion = createWheelMotion()
    const idle = createWheelMotion()
    motion.point(2, 1)
    expect(motion.advance(0.1).angleTo(idle.advance(0.1))).toBeCloseTo(0)

    motion.leave()
    motion.point(-2, -1)
    expect(motion.advance(0.1).angleTo(idle.advance(0.1))).toBeCloseTo(0)

    motion.point(0, 0)
    expect(motion.advance(0.1).angleTo(idle.advance(0.1))).toBeGreaterThan(0.1)
    motion.reset()
    idle.reset()
    motion.point(2, 1)
    expect(motion.advance(0.1).angleTo(idle.advance(0.1))).toBeCloseTo(0)
})
