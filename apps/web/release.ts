// The UI release is independent of the economy and opening profile.
export type GameVersion = '2' | '2.1' | '2.2' | '2.3'
export const defaultRelease:GameVersion = '2.3'

export function setRelease(version:GameVersion, grid=false) {
  document.documentElement.toggleAttribute("data-grid", version === "2.3" && grid)
  if (document.documentElement.dataset.release !== version) document.documentElement.dataset.release = version
}

export function isV21() {
  return document.documentElement.dataset.release === '2.1' || isV22()
}

export function isV22() {
  return document.documentElement.dataset.release === '2.2' || isV23()
}

export function isV23() {
  return document.documentElement.dataset.release === '2.3'
}
