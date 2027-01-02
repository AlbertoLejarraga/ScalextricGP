import { Euler, Quaternion, Vector3 } from 'three'

const wheelSpeed = 2 * Math.PI / 24
const idleAxis = new Vector3(0, 1, 0)
const initialPose = new Quaternion().setFromEuler(new Euler(0.39, 0.51, 0, 'XYZ'))

export function createWheelMotion() {
    const pose = initialPose.clone()
    const target = initialPose.clone()
    const previous = new Vector3()
    const pointer = new Vector3()
    const delta = new Quaternion()
    let hasPointer = false

    return {
        point(x: number, y: number, start = false) {
            const distanceSquared = x * x + y * y
            const z = distanceSquared <= 0.5 ? Math.sqrt(1 - distanceSquared) : 0.5 / Math.sqrt(distanceSquared)
            pointer.set(x, y, z).normalize()
            if (hasPointer && !start) {
                target.premultiply(delta.setFromUnitVectors(previous, pointer)).normalize()
            }
            previous.copy(pointer)
            hasPointer = true
        },
        leave() {
            hasPointer = false
        },
        advance(seconds: number) {
            delta.setFromAxisAngle(idleAxis, seconds * wheelSpeed)
            target.multiply(delta)
            return pose.multiply(delta).slerp(target, -Math.expm1(-seconds * 13))
        },
        reset() {
            target.copy(initialPose)
            pose.copy(initialPose)
            hasPointer = false
        },
    }
}
