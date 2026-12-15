import './club-stage-view.css'

const stageCostumes = ['sexy-sasquatch','deep-sea-dazzler','sparkly-lumberjack'] as const
export type ClubStageCostume = 'default' | typeof stageCostumes[number]

const stageAssets = import.meta.glob<string>([
  '../../assets/graphics/venues/bare-necessities-stage*.png',
  '../../assets/graphics/venues/bare-necessities-dancers/*.png',
],{eager:true,import:'default',query:'?url'})
const stageArt = (path:string) => stageAssets['../../assets/graphics/venues/'+path] ?? ''
const stageBackdrop = 'bare-necessities-stage.png'
const staticStage = 'bare-necessities-stage-idle.png'
const flourishDuration = 1100
const framePoses = ['1','2','3','4','5','peak'] as const

type StageOptions = {
  costume?:ClubStageCostume
  reducedMotion?:boolean
  flourishedAt?:number
  now?:number
}

export function pickClubStageCostume(random:()=>number = Math.random):ClubStageCostume {
  return stageCostumes[Math.floor(random()*9)] ?? 'default'
}

function stageFrame(costume:ClubStageCostume, pose:string) {
  return stageArt(`bare-necessities-dancers/${costume}-${pose}.png`)
}

export function clubStageMarkup({costume='default',reducedMotion=false,flourishedAt,now=Date.now()}:StageOptions = {}) {
  const backdrop = stageArt(stageBackdrop)
  const rest = stageFrame(costume,'rest')
  if (!backdrop || !rest) {
    return `<img class="item-art" alt="Bare Necessities stage" src="${stageArt(staticStage)}">`
  }
  const idle = framePoses.map(frame => stageFrame(costume,frame === 'peak' ? 'idle' : 'idle-'+frame))
  const flourish = framePoses.map(frame => stageFrame(costume,frame === 'peak' ? 'flourish' : 'flourish-'+frame))
  const elapsed = flourishedAt === undefined ? undefined : Math.max(0,now-flourishedAt)
  const canAnimate = !reducedMotion && idle.every(Boolean)
  const dancing = canAnimate && flourish.every(Boolean) && elapsed !== undefined && elapsed < flourishDuration
  const motion = canAnimate ? dancing ? 'flourish' : 'idle' : 'rest'
  const styles = [`--club-stage-rest:url('${rest}')`]
  if (canAnimate) {
    idle.forEach((source,index) => styles.push(`--club-stage-idle-${framePoses[index]}:url('${source}')`))
    flourish.forEach((source,index) => styles.push(`--club-stage-flourish-${framePoses[index]}:url('${source}')`))
  }
  if (dancing) {
    styles.push(`--club-stage-flourish-delay:-${elapsed}ms`,`--club-stage-idle-delay:${flourishDuration-elapsed}ms`)
  }
  const preload = canAnimate ? [...idle,...flourish].filter(Boolean).map(source=>`<img src="${source}" alt="">`).join('') : ''
  return `<figure class="club-stage item-art" role="img" aria-label="Bare Necessities stage"
    data-stage-costume="${costume}" data-stage-motion="${motion}" style="${styles.join(';')}">
    <img class="club-stage-backdrop" src="${backdrop}" alt="">
    <div class="club-stage-dancer" aria-hidden="true"></div>
    ${preload ? `<span aria-hidden="true" hidden>${preload}</span>` : ''}
  </figure>`
}
