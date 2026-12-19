export function mapAnimationClock(localTime = () => performance.now()) {
  // Correct network timing gradually so a delayed snapshot cannot rewind a pawn.
  const maxCorrectionRate = .12
  let offset:number|undefined
  let target = 0
  let lastSample = 0

  return {
    sync(serverTime:number) {
      const local = localTime()
      target = serverTime - local
      if (offset === undefined) {
        offset = target
        lastSample = local
      }
    },
    now() {
      if (offset === undefined) return Date.now()
      const local = localTime()
      const correction = (local - lastSample) * maxCorrectionRate
      offset += Math.max(-correction,Math.min(correction,target-offset))
      lastSample = local
      return local + offset
    },
  }
}
