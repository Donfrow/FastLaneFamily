import {duration,START_MINUTES} from '../../packages/game-core/index.ts'

export function weeklyTime(minutes:number) {
  return `${duration(minutes)}/${duration(START_MINUTES)}`
}
