// Keep releases newest first. This default applies only when creating a game.
export const releases = ['2.4','2.3','2.2','2.1','2'] as const
export type GameVersion = typeof releases[number]
export const defaultRelease:GameVersion = releases[0]

export function isGameVersion(value:unknown):value is GameVersion {
  return releases.some(version => version === value)
}
