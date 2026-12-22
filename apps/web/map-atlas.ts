import original from './map-data.json'
import districts from './districts-v23.json'
import {isV23} from './release.ts'

export type Frame = {
  size:number[];background:string;points:Record<string,number[]>;lots:Record<string,number[]>;
  paths?:Record<string,number[][]>;
  pieces:{sprite:string;box:number[]}[];
}
type Atlas = Record<keyof typeof original,Frame>
const compact:Atlas = {city:original.city,...districts}

// Room admission and new-game setup can switch versions after the page loads.
export function mapAtlas():Record<string,Frame> {
  return isV23() ? compact : original
}
