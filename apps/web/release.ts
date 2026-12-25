// The UI release is independent of the economy and opening profile.
import type {GameVersion} from '../../packages/game-core/releases.ts'
export {defaultRelease,type GameVersion} from '../../packages/game-core/releases.ts'

export function setRelease(version:GameVersion, grid=false) {
  document.documentElement.toggleAttribute("data-grid", (version === "2.3" || version === "2.4") && grid)
  if (document.documentElement.dataset.release !== version) document.documentElement.dataset.release = version
}

export function isV21() {
  return document.documentElement.dataset.release === '2.1' || isV22()
}

export function isV22() {
  return document.documentElement.dataset.release === '2.2' || isV23()
}

export function isV23() {
  return document.documentElement.dataset.release === '2.3' || isV24()
}

export function isV24() {
  return document.documentElement.dataset.release === '2.4'
}
