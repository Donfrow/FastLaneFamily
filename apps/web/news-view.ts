import {duration,locationById,money,type projectPlayer,type Receipt} from '../../packages/game-core/index.ts'
import {rivalInvestigationTimeBlock,type NewsAction} from '../../packages/game-core/news.ts'
import {escape} from './ui-assets.ts'
import {action,close} from './ui-controls.ts'
import './press-desk.css'

type Player = NonNullable<ReturnType<typeof projectPlayer>>
type NewsType = NewsAction['type']
export type NewsResult = {type:NewsType;message:string;speech?:string;amount?:number;minutes?:number}

const titles:Record<NewsType,string> = {
  cbcTip:'Sell a Tip About Your Employer',
  cbcCorrection:'Demand a Correction',
  cbcHardship:'Sell Sob Story',
  cbcRival:'Sell a Story About Another Player',
}

const submissions:Record<NewsType,string> = {
  cbcTip:'Sell Tip',cbcCorrection:'Demand correction',cbcHardship:'Sell Story',cbcRival:'Sell Story about another player',
}

function detailFor(desk:NonNullable<Player['newsDesk']>,type:NewsType,marketPricing:boolean) {
  if (type === 'cbcTip') {
    if (!desk.lead) return 'You need a current employer to earn money for a tip.'
    return `CBC pays you ${money(desk.tipPayout)} now. A tip about your current employer can lead to a scandal or street protest. Senior employees are more likely to make the news. A false tip can mark your work record, and your employer might fire you.`
  }
  if (type === 'cbcCorrection' && desk.correction) {
    return `CBC could shorten coverage of ${locationById.get(desk.correction.venue)?.name ?? desk.correction.venue} or make it last longer.`
  }
  if (type === 'cbcHardship') {
    const donations = marketPricing ? "Any viewer donations arrive next week and depend on that week's prices." : 'Viewers may donate next week.'
    return `CBC pays you ${money(desk.hardshipPayout)} now. Low Health or recent hardship can raise the payout. ${donations} Viewers tend to give more to people in lower-tier jobs. Senior employees face a higher risk of backlash, which can cost Happiness and time.`
  }
  return 'CBC drops tips if other news takes priority. Tips from more players make it more likely CBC will confirm the story. A confirmed story can cost the other player their job. If CBC retracts it, the other player may receive compensation.'
}

function inspector(type:NewsType,body:string,outcome:boolean) {
  return `<section id="press-desk-inspector" class="press-desk-inspector${outcome ? ' result' : ''}" aria-labelledby="press-desk-title">
    <header><h3 id="press-desk-title">${titles[type]}</h3>
      ${close('dismiss-news-inspector',outcome ? 'Close action result' : 'Close item details')}</header>
    <div class="press-desk-inspector-body" tabindex="0"${outcome ? ' role="status"' : ''}>${body}</div>
  </section>`
}

export function newsSections(player:Player,selection:string|null,target:number|undefined,showTimes=true,showStats=true,outcome?:NewsResult) {
  const desk = player.newsDesk
  if (!desk?.available) return
  const available = desk.actions.filter(({type})=>type === 'cbcCorrection' ? desk.correction
    : type === 'cbcRival' ? desk.targets.length : true)
  const picked = available.find(entry=>entry.type === selection)
  const validTarget = desk.targets.some(candidate=>candidate.id === target)
  const cards = available.map(({type,minutes,blocked}) => {
    const rival = type === 'cbcRival'
    const payout = type === 'cbcHardship' ? money(desk.hardshipPayout) : type === 'cbcTip' && desk.lead ? money(desk.tipPayout) : ''
    const label = submissions[type]
    const hardBlock = Boolean(blocked && !(rival && blocked === rivalInvestigationTimeBlock))
    const time = (!rival && (showTimes || type === 'cbcCorrection')) ? duration(minutes) : ''
    const terms = [payout,time].filter(Boolean).join(' · ')
    const submit = action('submit-news',`${rival ? 'Sell Story' : label}${payout ? ' '+payout : ''}${time ? ' · '+time : ''}`,
      `class="press-desk-submit" data-news-submit="${type}" aria-label="${label}"${terms && !hardBlock ? ' aria-description="'+terms+'"' : ''}${hardBlock ? ' disabled title="'+escape(blocked ?? '')+'"' : ''}`)
    return `<article class="press-desk-card">
      <button type="button" class="press-desk-title" data-news-action="${type}" aria-controls="press-desk-inspector"
        aria-expanded="${!outcome && picked?.type === type}">${titles[type]}</button>${submit}
      ${rival ? `<label>Player <select name="news-target"${hardBlock ? ' disabled' : ''}>
        <option value="" disabled${!validTarget ? ' selected' : ''}>Choose player</option>${desk.targets.map(({id,name})=>`<option value="${id}"${target === id ? ' selected' : ''}>${escape(name)}</option>`).join('')}
      </select></label>` : ''}
    </article>`
  }).join('')
  const catalog = `<section class="press-desk" aria-label="Press Desk">${cards}</section>`
  const paid = outcome?.amount === undefined ? undefined : money(outcome.amount)
  const details = outcome ? inspector(outcome.type,`<p>${escape(outcome.message)}</p>
    ${paid && !outcome.message.includes(paid) ? `<p>Received ${paid}</p>` : ''}
    ${outcome.speech && outcome.speech !== outcome.message ? `<p>${escape(outcome.speech)}</p>` : ''}
    ${showTimes && showStats && outcome.minutes && outcome.type !== 'cbcRival' ? `<p>Time spent: ${duration(outcome.minutes)}</p>` : ''}`,true)
    : picked ? inspector(picked.type,`<p>${escape(detailFor(desk,picked.type,player.economyVersion === 2))}</p>
    ${picked.blocked ? `<p>${escape(picked.blocked)}</p>` : ''}`,false) : '<div id="press-desk-inspector" hidden></div>'
  return {categories:'',catalog,details}
}

export function newsResult(type:NewsType,receipt:Receipt,minutes:number):NewsResult {
  return {type,message:receipt.message,speech:receipt.newsSpeech,amount:receipt.amount,minutes}
}

export function newsRivalResponse(player:Player,type:string|undefined,target:number|undefined):NewsResult|undefined {
  if (type !== 'cbcRival') return
  const desk = player.newsDesk
  const rival = desk?.actions.find(action=>action.type === 'cbcRival')
  if (!desk?.available || !desk.targets.length || !rival) return
  const message = rival.blocked === rivalInvestigationTimeBlock
    ? "You don't have enough time this week for us to investigate."
    : !rival.blocked && !desk.targets.some(player=>player.id === target) ? "Who's the story about?" : undefined
  if (message) return {type,message,speech:message}
}

export function focusNewsAction(board:HTMLElement,type:string|null) {
  if (type) board.querySelector<HTMLButtonElement>(`.venue[data-venue=news] button[data-news-action="${CSS.escape(type)}"]`)
    ?.focus({preventScroll:true})
}

export function newsSubmission(player:Player,selection:string|undefined,target:number|undefined):(NewsAction & {quoteVersion:number})|undefined {
  const desk = player.newsDesk
  const picked = desk?.actions.find(entry=>entry.type === selection)
  if (!desk?.available || !picked || picked.blocked) return
  const {type} = picked
  const quoteVersion = player.version
  if (type === 'cbcRival') {
    const rival = desk.targets.find(player=>player.id === target)
    return rival ? {type,target:rival.id,quoteVersion} : undefined
  }
  return {type,quoteVersion}
}
