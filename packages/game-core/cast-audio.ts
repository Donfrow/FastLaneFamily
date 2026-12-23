export type Music = {track:string; owner:string; loop?:boolean; volume?:number}
export type TurnNoticeSound = 'rentdue'|'hourslost'|'lottery'|'nojob'|'news'|'failedtip'

export const venueTracks:Record<string,string> = {
  bank:'bank', bare:'stripclub_velvetrope', best:'bestbuyish', 'box-factory':'boxfactory',
  bud:'budtenders', casino:'casino_slotalley', cinema:'cinemeh', corner:'cornerstop',
  'cracker-factory':'crackerfactory', dave:'discountdaves', dollar:'dollarish',
  employment:'employmentoffice_calm', gated:'gatedcommunity', 'hernias-lumber':'herniaslumber',
  hospital:'hospital', leaky:'leakyvalve', library:'bookdepot', liquor:'hopandscotch', news:'cbcnews',
  pawn:'pawnshop', pizza:'HighGroundCoffee', poutine:'poutinepalace', 'river-park':'riversidepark',
  slum:'slumlord', 'south-market':'knechtalsmarket', tavern:'bjstavern', techno:'technobros',
  threads:'threads_v2_withbeat', tom:'tomhurtins', uni:'bovineuniversity', wally:'wallymart_v1',
  warehouse:'fulfilment4', 'west-park':'westendpark',
}

const castTracks = new Set([...Object.values(venueTracks),'cbcnews','jones-travel','travel_b_dark','weekend'])
const noticeCues:ReadonlySet<string> = new Set<TurnNoticeSound>(['rentdue','hourslost','lottery','nojob','news','failedtip'])
export const castEffectCues = new Set(['buy','eatgarbage','endturn','gotjob','nojob','relax','work'])
export const castEffectLifetime = 2000
export const castEffectLimit = 12

export type CastEffect = {id:number;cue:string;time:number}
export type CastAudioFrame = {
  stream:string
  music?:Music
  notices:TurnNoticeSound[]
  effects:CastEffect[]
}

function record(value:unknown):value is Record<string,unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validateMusic(value:unknown):value is Music {
  return record(value) && typeof value.track === 'string' && castTracks.has(value.track) &&
    typeof value.owner === 'string' && /^[a-zA-Z0-9:-]{1,128}$/.test(value.owner) &&
    (value.loop === undefined || typeof value.loop === 'boolean') &&
    (value.volume === undefined || typeof value.volume === 'number' && value.volume >= 0 && value.volume <= 1)
}

export function validateCastAudio(value:unknown,now:number):CastAudioFrame|undefined {
  if (!record(value) || typeof value.stream !== 'string' || !/^[a-f0-9]{16}$/.test(value.stream) ||
      !Array.isArray(value.notices) || value.notices.length > noticeCues.size ||
      !value.notices.every(cue=>typeof cue === 'string' && noticeCues.has(cue)) ||
      !Array.isArray(value.effects) || value.effects.length > castEffectLimit ||
      value.music !== undefined && !validateMusic(value.music)) return undefined
  let previousId = 0
  const effects:CastEffect[] = []
  for (const effect of value.effects) {
    if (!record(effect) || typeof effect.id !== 'number' || !Number.isSafeInteger(effect.id) || effect.id <= previousId ||
        typeof effect.cue !== 'string' || !castEffectCues.has(effect.cue) ||
        typeof effect.time !== 'number' || !Number.isFinite(effect.time) || effect.time < 0 || effect.time > castEffectLifetime) return undefined
    previousId = effect.id
    effects.push({id:effect.id,cue:effect.cue,time:now-effect.time})
  }
  const music = value.music as Music|undefined
  return {stream:value.stream,notices:[...new Set<TurnNoticeSound>(value.notices)],effects,music:music &&
    {track:music.track,owner:music.owner,loop:music.loop,volume:music.volume}}
}
