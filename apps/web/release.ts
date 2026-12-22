// The UI release is independent of the economy and opening profile.
export type GameVersion = '2' | '2.1'
export const defaultRelease:GameVersion = '2.1'

export function setRelease(version:GameVersion) {
  if (document.documentElement.dataset.release !== version) document.documentElement.dataset.release = version
}

export function isV21() {
  return document.documentElement.dataset.release === '2.1'
}
