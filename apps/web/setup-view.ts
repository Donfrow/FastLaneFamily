import {defaultTargets,isOpeningProfile,isTargets,money,newMatchOpening,type OpeningProfile,type Targets} from '../../packages/game-core/index.ts'
import {balancedApartmentRent} from '../../packages/game-core/housing.ts'
import {isNewsPenalty,type Penalty} from '../../packages/game-core/news.ts'
import {defaultRelease,type GameVersion} from './release.ts'

const goals = (['money','comfort','education','career'] as const)
type Opening = {
  gameVersion:GameVersion;
  startingCash:number;home:string;seed:number;
  openingProfile:OpeningProfile;
  initialScene:'clear'|'protest'|'bridge'|'picket';
  cbcPenalty:Penalty;
}
export const defaultOpening:Opening = {...newMatchOpening,gameVersion:defaultRelease}
const scenes:Record<Opening['initialScene'],string> = {clear:'Clear',protest:'Protest',bridge:'Bridge closure',picket:'Picket'}

export function versionPicker(options:Opening) {
  return `<label>Game version <select name="gameVersion" aria-label="Game version">
    <option value="2.4"${options.gameVersion === '2.4' ? ' selected' : ''}>V2.4 (default)</option>
    <option value="2.3"${options.gameVersion === '2.3' ? ' selected' : ''}>V2.3</option>
    <option value="2.2"${options.gameVersion === '2.2' ? ' selected' : ''}>V2.2</option>
    <option value="2.1"${options.gameVersion === '2.1' ? ' selected' : ''}>V2.1</option>
    <option value="2"${options.gameVersion === '2' ? ' selected' : ''}>V2 (original)</option>
    </select></label>`
}

export function startingRules(options:Opening,includeVersion = true) {
  return `${includeVersion ? versionPicker(options) : ''}<div class="setup-controls">
    <label class="setup-home">Starting home <select name="home">
    <option value="slum">Slum Lord Apartments · ${money(balancedApartmentRent.slum,{grouped:true})} per 4 weeks</option>
    <option value="gated" ${options.home === 'gated' ? 'selected' : ''}>Gated Community · ${money(balancedApartmentRent.gated,{grouped:true})} per 4 weeks</option>
    </select></label>
    <label>Starting cash ($)<input type="number" name="startingCash" min="0" max="90071992547409" step="1" value="${options.startingCash/100}" required></label>
    <label>Town seed<input type="number" name="seed" min="0" max="4294967295" step="1" value="${options.seed}" required></label>
    <label>Opening profile <select name="openingProfile">
      <option value="fresh"${options.openingProfile === 'fresh' ? ' selected' : ''}>Fresh start</option>
      <option value="guided"${options.openingProfile === 'guided' ? ' selected' : ''}>Guided start</option>
      <option value="classic"${options.openingProfile === 'classic' ? ' selected' : ''}>Classic V1</option>
    </select></label>
    <label>Demo event <select name="initialScene">${Object.entries(scenes).map(([id,label]) =>
      `<option value="${id}"${options.initialScene === id ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
    <label>CBC hiring penalty <select name="cbcPenalty">${(['low','standard','high'] as const).map(value=>
      `<option value="${value}"${options.cbcPenalty === value ? ' selected' : ''}>${value[0].toUpperCase()+value.slice(1)}</option>`).join('')}</select></label></div>`
}

export function readStartingRules(fields:FormData):Opening {
  const dollars = Number(fields.get('startingCash') ?? defaultOpening.startingCash/100)
  const seed = Number(fields.get('seed') ?? defaultOpening.seed)
  const scene = fields.get('initialScene')
  const penalty = fields.get('cbcPenalty')
  const openingProfile = fields.get('openingProfile')
  return {startingCash:Number.isSafeInteger(dollars*100) && dollars >= 0 ? dollars*100 : defaultOpening.startingCash,
    gameVersion:fields.get('gameVersion') === '2' ? '2' : fields.get('gameVersion') === '2.1' ? '2.1' : fields.get('gameVersion') === '2.2' ? '2.2' : fields.get('gameVersion') === '2.3' ? '2.3' : defaultRelease,
    home:fields.get('home') === 'gated' ? 'gated' : 'slum',
    seed:Number.isSafeInteger(seed) && seed >= 0 && seed <= 4294967295 ? seed : defaultOpening.seed,
    openingProfile:isOpeningProfile(openingProfile) ? openingProfile : defaultOpening.openingProfile,
    initialScene:scene === 'protest' || scene === 'bridge' || scene === 'picket' ? scene : 'clear',
    cbcPenalty:isNewsPenalty(penalty) ? penalty : 'standard'}
}

export function targetControls(prefix:string,targets:Targets,seat?:number) {
  return `<details class="setup-targets"><summary>${seat === undefined ? 'Victory targets' : `Player ${seat} targets`}</summary>
    <div class="setup-controls">${goals.map(key=>`<label>${key[0].toUpperCase()+key.slice(1)} <input type="number" name="${prefix}-${key}"
      value="${targets[key]}" min="1" max="100" required></label>`).join('')}</div></details>`
}

export function readTargets(fields:FormData,prefix:string):Targets {
  const targets = Object.fromEntries(goals.map(key=>[key,Number(fields.get(`${prefix}-${key}`))]))
  return isTargets(targets) ? targets : {...defaultTargets}
}
