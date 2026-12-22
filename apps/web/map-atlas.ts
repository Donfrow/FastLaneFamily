import city from './city-grid.json'
import gridDistricts from './districts-grid.json'
import original from './map-data.json'
import districts from './districts-v23.json'
import {isV23} from './release.ts'

export type Frame = {
  size:number[];background:string;points:Record<string,number[]>;lots:Record<string,number[]>;
  paths?:Record<string,number[][]>;
  pieces:{sprite:string;box:number[]}[];
}
type Atlas = Record<keyof typeof original,Frame>
const grid:Atlas = {city,...gridDistricts}
const compact:Atlas = {city:original.city,...districts}

// Room admission and new-game setup can switch versions after the page loads.
export function mapAtlas():Record<string,Frame> {
  if (document.documentElement.hasAttribute('data-grid')) return grid
  return isV23() ? compact : original
}
