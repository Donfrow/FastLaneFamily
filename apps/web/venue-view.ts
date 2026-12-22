import {catalog,duration,garbageProfile,hasGarbage,jobs,locationById,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {asset,escape} from './map-view.ts'
import {workerPortraitImage} from './portrait-view.ts'
import {action,ambientVenueGreeting,close,heading,mobilePicker} from './ui-controls.ts'
import {apartmentBankView,apartmentView,belongingsView,parkView,homeComputer,onlinePaymentsView,type HomeSceneOptions} from './food-view.ts'
import {careerSections,isCareerVenue,jobDescriptionMarkup} from './career-view.ts'
import type {JobDisplayPreferences} from './presentation-settings.ts'
import {bankSections,bankStockTicker,defaultBankDraft,preserveBankTicker,type BankDraft} from './bank-view.ts'
import {pawnSections,type PawnReview} from './pawn-view.ts'
import {serviceSections,serviceVenue,type BuffetReport} from './services-view.ts'
import {weeklyTime} from './week-time.ts'
import {cinemaGenres,cinemaProgram,cinemaSections} from './cinema-view.ts'
import {casinoStageRevealing,type CasinoStageResult} from './casino-stage-view.ts'
import {retailCatalog,retailInspector,retailInspectorPanel,retailOfferImage,retailOffers,retailResultPanel} from './retail-view.ts'
import type {RetailResult} from './retail-visit.ts'
import {clubSections} from './club-view.ts'
import {clubStageMarkup,type ClubStageCostume} from './club-stage-view.ts'
import {hiringLink} from './hiring-view.ts'
import {newsSections,type NewsResult} from './news-view.ts'
import {isSecondaryWorkRole,retailWorkRole,workActions,workplaceSections} from './work-view.ts'
import type {VenueFeedback} from './venue-feedback.ts'

export {action,close,heading} from './ui-controls.ts'

import {faces,type Face} from './venue-faces.ts'
export {faces} from './venue-faces.ts'
export {purchaseQuip} from './venue-quip.ts'

const venueImage = (name:string) => asset('graphics/venues/'+name+'.png')

export type Player = NonNullable<ReturnType<typeof projectPlayer>>
export const isRetailVenue = (venue:string) => venue !== 'cinema' && catalog(venue).length > 0
export const isRetailSubview = (venue:string,category:string|null,bankOpen = false) =>
  venue === 'cinema' ? category === 'All' || category === 'Concessions'
    : isRetailVenue(venue) && (venue !== 'library' || !bankOpen)

export function venueCategories(venue:string,player:Player|null|undefined) {
  const products = player?.location === venue ? player.shop : catalog(venue)
  const categories = new Set(products.map(item => item.category))
  if (player?.location === venue && player.delivery.phones.length) categories.add('Phones')
  if (venue === 'cinema') return ['All',...(player ? cinemaGenres(player) : []),...categories]
  if (categories.size && player && jobs[player.job].venue === venue && isRetailVenue(venue) && isSecondaryWorkRole(player.job)) {
    categories.add('Work')
  }
  return categories.size ? ['All',...categories] : []
}
export type VenueState = {
  pane:string|null; category:string|null; selection:string|null; preview:number; greeting:string|null;
  purchasedPreview?:string|null;
  retailResult?:RetailResult;
  retailError?:string;
  belongings?:boolean;
  showEducationTree?:boolean;
  showActionTimes?:boolean;
  showStatInfo?:boolean;
  showComprehensiveInfo?:boolean;
  officeLevel?:string;
  officeBusiness?:string;
  officeEmployer?:string;
  officeHints?:boolean;
  bankOpen?:boolean;
  homeComputerOpen?:boolean;
  homeScene?:HomeSceneOptions;
  arrearsInput?:string;
  housingResult?:string;
  bankDraft?:BankDraft;
  bankTickerPaused?:boolean;
  pawnPreview?:string|null;
  pawnDraft?:PawnReview;
  serviceStake?:string;
  casinoResult?:CasinoStageResult;
  casinoPendingCash?:number;
  buffetReport?:BuffetReport;
  feedback?:VenueFeedback;
  stageCostume?:ClubStageCostume;
  stageFlourishedAt?:number;
  stageReducedMotion?:boolean;
  newsTarget?:number;
  newsResult?:NewsResult;
  warehouseClosed?:boolean;
  speaking:boolean; result:string; purchase:string; resultArt:string;
} & Partial<JobDisplayPreferences>

function portraitMarkup(venue:string, face:Face, greeting:string | null, speaking:boolean, worker?:string, feedback?:VenueFeedback,closed = false) {
  const speaker = feedback?.kind === 'consultation' ? feedback.speaker : undefined
  const consultation = speaker === 'doctor' ? 'hospital-doctor-v3' : speaker === 'dietician' ? 'hospital-dietician' : ''
  return `<div class="portrait">
    <img class="portrait-background" src="${venueImage(face.background)}" alt="" aria-hidden="true">
    ${closed ? '' : consultation ? `<img data-consultation-portrait="${speaker}" src="${venueImage(consultation)}" alt="${speaker === 'doctor' ? 'Doctor' : 'Dietician'} at Please Wait General">`
      : worker ? workerPortraitImage(worker)
      : `<img data-employee-portrait="${venue}" src="${venueImage(face.portrait)}" alt="${escape(face.description)}">
         <img class="mouth" data-employee-mouth="${venue}" src="${venueImage(face.mouth)}" alt="" aria-hidden="true" ${speaking ? '' : 'hidden'}>`}
    ${closed ? '' : feedback ? `<div class="greeting${speaker ? ' hospital-consultation' : ''}" data-venue-feedback="${feedback.kind}" data-feedback-opener="${feedback.kind === 'application' ? escape(feedback.job) : feedback.speaker}">
      ${close('dismiss-greeting',feedback.kind === 'application' ? 'Dismiss application response' : 'Dismiss greeting')}
      <span role="status" aria-atomic="true">${feedback.lines.map(escape).join('<br>')}</span></div>`
      : greeting ? `<div class="greeting">${close('dismiss-greeting','Dismiss greeting')}<span>${escape(greeting)}</span></div>` : ''}
  </div>`
}

function centerContext(pane:string,player:Player,showTimes = true) {
  if (pane === 'uni') return player.education.degree ? 'Degree earned'
    : `Degree progress · ${player.education.completed}/${player.education.degreeCredits} courses`
  if (pane === 'hospital') {
    const doctor = player.services.medical?.doctor
    if (doctor) return [
      `Doctor visit costs ${money(doctor.price)}${showTimes ? ` with a ${duration(doctor.minutes)} wait` : ''}.`,
      doctor.blocked,
    ].filter(Boolean).join(' ')
  }
  if (pane === 'cinema') return `Week ${player.startedWeek} lineup · ${player.services.films.length} films`
  return ''
}

function venueLayout(pane:string,category:string|null,retail:boolean,warehouseClosed:boolean,workplace:boolean,brokerage:boolean) {
  if (workplace) return warehouseClosed ? 'closed-workplace' : 'workplace'
  if (pane === 'bare') return category === 'roles' ? 'club-roles' : 'club-stage'
  if (brokerage) return 'brokerage'
  if (pane === 'uni') return 'university'
  if (['hospital','casino','pawn','cinema','bank'].includes(pane)) return pane
  return retail ? 'retail' : 'standard'
}

export function venueView(player:Player, view: VenueState) {
  const {pane,category,selection,preview,greeting,speaking,result,purchase,resultArt} = view
  if (!pane) return ''
  const location = locationById.get(pane)!
  if (view.belongings) return belongingsView(player,category,selection,result)
  const homeScene = {...view.homeScene,resultDetail:view.showStatInfo ? view.homeScene?.resultDetail : undefined}
  if (pane === 'slum' || pane === 'gated') {
    if (view.homeComputerOpen && view.bankOpen && homeComputer(player,pane) && player.bank.accessible) {
      if (category === 'payments') return onlinePaymentsView(player,pane,view.arrearsInput ?? '',view.housingResult ?? '')
      return apartmentBankView(player,pane,category,selection,view.bankDraft ?? defaultBankDraft(),result || purchase)
    }
    return apartmentView(player,pane,location.name,purchase,result,resultArt,view.homeComputerOpen,view.showActionTimes,homeScene,greeting)
  }
  if (pane === 'west-park' || pane === 'river-park') {
    return parkView(player,pane,location.name,result,resultArt,view.showStatInfo,view.showActionTimes,homeScene,greeting)
  }
  const products = player.shop
  const career = isCareerVenue(pane) ? careerSections(pane,player,view) : null
  const casinoStage = {result:view.casinoResult,reducedMotion:view.stageReducedMotion,pending:view.casinoPendingCash !== undefined}
  const revealingWager = pane === 'casino' && casinoStageRevealing(casinoStage.result,casinoStage.reducedMotion)
  const program = pane === 'cinema' ? cinemaProgram(player,category,selection,preview) : null
  const cinema = program ? cinemaSections(program,view.showActionTimes,view.showStatInfo) : null
  const activity = serviceVenue(pane) && !cinema ? serviceSections(pane,player,selection,
    view.serviceStake ?? '10.00',view.showActionTimes,view.feedback?.kind === 'consultation',casinoStage) : null
  const club = pane === 'bare' ? clubSections(player,category,selection,view,view.showStatInfo,view.showActionTimes) : null
  const news = pane === 'news' ? newsSections(player,selection,view.newsTarget,view.showActionTimes,view.showStatInfo,view.newsResult) : null
  const library = pane === 'library'
  if (library && view.bankOpen && category === 'payments' && player.bank.accessible) {
    return onlinePaymentsView(player,pane,view.arrearsInput ?? '',view.housingResult ?? '')
  }
  const bank = pane === 'bank' || (library && view.bankOpen)
    ? bankSections(player,category,selection,view.bankDraft ?? defaultBankDraft(),library) : null
  const ticker = bank && player.bank.accessible && (pane === 'bank' || category === 'exchange')
    ? bankStockTicker(player.bank,Boolean(view.bankTickerPaused),Boolean(view.stageReducedMotion),pane === 'bank') : ''
  const pawn = pane === 'pawn' ? pawnSections(player,category,selection,view.pawnPreview ?? null,view.pawnDraft) : null
  const warehouseClosed = pane === 'warehouse' && Boolean(view.warehouseClosed)
  const workplace = workplaceSections(player,pane,selection,warehouseClosed,view.showJobDescriptions)
  const service = news ?? club ?? pawn ?? bank ?? career
  const scrollServices = service || library || activity || workplace
  const categories = venueCategories(pane,player)
  const retail = !activity && !service && !workplace && categories.length > 0
  const retailSubview = retail && isRetailSubview(pane,category,view.bankOpen)
  const retailResult = retailSubview ? view.retailResult : undefined
  const layout = venueLayout(pane,category,retail,warehouseClosed,Boolean(workplace),library && Boolean(bank))
  const context = centerContext(pane,player,view.showActionTimes)
  const showCash = pane === 'casino' || Boolean(retail || club || bank || pawn || news)
  const cash = pane === 'casino' ? view.casinoPendingCash ?? (revealingWager && view.casinoResult ? view.casinoResult.previousCash : player.cash)
    : player.cash
  const group = program?.concessions ?? (retail ? retailOffers(player,category) : [])
  const picked = group.find(offer => offer.item.id === selection)
  const filmInspected = Boolean(program?.inspected && program.film)
  const pinned = retailSubview && !filmInspected ? group.find(offer => offer.item.id === view.purchasedPreview) : undefined
  const shown = picked ?? pinned ?? (program ? program.concession : group[preview % Math.max(group.length,1)])
  const job = jobs[player.job]
  const hasWork = job.venue === pane && !club
  const usesRetailWorkRole = retailSubview && hasWork && isRetailVenue(pane) && isSecondaryWorkRole(job.id)
  const retailRole = usesRetailWorkRole
    && (category === 'All' || category === 'Work') ? retailWorkRole(player,selection,view.showJobDescriptions) : undefined
  const face = faces[pane]
  const garbageArt = retailResult?.kind === 'garbage' ? 'garbage-can' : resultArt
  const previewArt = garbageArt ? venueImage(garbageArt) : shown ? retailOfferImage(shown,pane) : ''
  const buffet = pane === 'casino' && view.showComprehensiveInfo ? view.buffetReport : undefined
  const resultText = pane === 'employment' ? escape(result)
    .replace(' Education requirements unmet.','\nEducation requirements unmet.')
    .replace(' Not enough experience.','\nNot enough experience.')
    : escape(buffet && buffet.message === result ? `${result} Happiness +${buffet.happinessGain}.` : result)
  const garbage = garbageProfile(pane,player.economyVersion === 2)
  const garbageHint = view.showStatInfo ? ` title="${Math.round(garbage.chance*100)}% chance of finding food. Risky finds can lower Health."` : ''
  const libraryServices = library && !bank ? [
    ...(player.hiring.access.computer ? [['jobs','Job Applications',hiringLink('computer','Job Applications','data-picker-option="jobs"')]] : []),
    ...(player.bank.accessible ? [
      ['payments','Online Payments',action('open-bank','Online Payments','data-bank-tab="payments" data-picker-option="payments"')],
      ['brokerage','Online Brokerage',action('open-bank','Online Brokerage','data-bank-tab="exchange" data-picker-option="brokerage"')],
    ] : []),
  ] : []
  const categoryTabs = categories.map((name,index)=>[`category-${index}`,name] as const)
  const categoryControls = categoryTabs.length ? `<nav class="desktop-venue-picker${retail ? ' retail-filters' : ''}" aria-label="Categories">
    ${retail ? '<span class="retail-category-label">Categories</span>' : ''}${categoryTabs.map(([command,name])=>
      action(command,escape(name),`data-picker-option="${command}" aria-pressed="${name === category}"`)).join('')}</nav>
    ${mobilePicker('Category',categoryTabs,categoryTabs.find(([,name])=>name === category)?.[0] ?? categoryTabs[0][0])}` : ''
  const actions = [
    hasGarbage(pane) ? action('garbage','Eat From Garbage',`${player.minutes <= 0 ? 'disabled' : ''}${garbageHint}`) : '',
    hasWork ? workActions(player,pane,view.showActionTimes,warehouseClosed,retailSubview) : '',
    club?.controls ?? '',
  ].join('')
  const visiblePurchase = filmInspected && category === 'All' ? '' : purchase
  const receiptAndActions = `${visiblePurchase ? `<div class="purchase" role="status"${retailSubview ? ' aria-atomic="true" tabindex="0"' : ''}>${escape(visiblePurchase)}</div>` : ''}
    <div class="venue-actions">${actions}</div>`
  const actionError = retailSubview && view.retailError ? `<div class="retail-action-error" role="alert">
    <p>${escape(view.retailError)}</p>${close('dismiss-retail-error','Dismiss error')}</div>` : ''
  const itemDetails = retailRole && selection === job.id
    ? retailInspectorPanel(retailRole.title,retailRole.body,'dismiss-retail-details','Close job details')
    : retailInspector(garbageArt ? undefined : picked,player,view.showActionTimes,view.showStatInfo,view.showComprehensiveInfo)
  return `<section class="overlay venue private${scrollServices ? ' career-venue' : ''}${retail ? ' retail-venue' : ''}" data-venue="${pane}"
    data-venue-layout="${layout}"
    ${workplace ? `data-workplace-venue="${pane}"` : ''} ${warehouseClosed ? 'data-warehouse-closed' : ''}
    data-venue-category="${escape(category ?? '')}" data-venue-selection="${escape(selection ?? '')}" aria-label="${escape(location.name)} venue">
    ${showCash ? `<header class="panel-header"><h2>${escape(location.name)}</h2>
      <span class="${pane === 'casino' ? 'casino-window-cash' : news ? 'press-desk-cash' : 'retail-window-cash'}">Cash ${money(cash,{grouped:true})}</span>
      ${close('close-venue','Close venue')}</header>` : heading(escape(location.name),'close-venue','Close venue')}
    ${ticker}
    <div class="venue-content ${face ? '' : 'unstaffed'}">
      <aside class="rail">
        ${libraryServices.length ? `<div class="venue-tools desktop-venue-picker" role="group" aria-label="Library services">${libraryServices.map(([, ,button])=>button).join('')}</div>
          ${mobilePicker('Library services',libraryServices.map(([value,label])=>[value,label]))}` : ''}
        ${activity?.categories ?? service?.categories ?? categoryControls}
        ${retailSubview ? `<div class="retail-rail-footer">${receiptAndActions}</div>` : receiptAndActions}
      </aside>
      <section class="catalog${scrollServices || retail ? ' career-catalog' : ''}${retail ? ' retail-items' : ''}"${pane === 'employment' ? ' id="office-catalog"' : ''} aria-label="Catalog and services">
        ${context ? `<p class="venue-context">${escape(context)}</p>` : ''}
        ${club && category !== 'roles' ? `<div class="club-stage-composition">${clubStageMarkup({costume:view.stageCostume,
          flourishedAt:view.stageFlourishedAt,reducedMotion:view.stageReducedMotion})}${club.catalog}</div>`
          : activity?.catalog ?? service?.catalog ?? workplace?.catalog ?? ((cinema?.catalog ?? '')+(retail ? retailCatalog(group,player,selection,view.showActionTimes) : '')+(retailRole?.catalog ?? ''))}
        ${hasWork && !workplace && !usesRetailWorkRole ? `<p class="shift">${job.title} · ${money(player.career.hourly)}/hour</p>
          ${view.showJobDescriptions && isSecondaryWorkRole(job.id) ? jobDescriptionMarkup(job.description) : ''}` : ''}
        ${!activity && !service && !workplace && !library && !products.length && !hasWork ? `<p>${player.home === pane ? 'Your home' : escape(location.activity ?? 'No services are open in this demo.')}</p>` : ''}
        ${!player.minutes ? (scrollServices ? '<p>You are out of hours.</p>' : '<p>You are out of hours. You can still shop before leaving.</p>') : ''}
      </section>
      <aside class="right-rail">
        ${face ? portraitMarkup(pane,face,greeting,speaking,player.workerPortrait,view.feedback,warehouseClosed) : ''}
        ${warehouseClosed ? ambientVenueGreeting(greeting) : ''}
        ${face ? '<div class="right-rail-details">' : ''}
        ${previewArt ? `<img class="item-art" src="${previewArt}" alt="${escape(garbageArt ? 'Garbage can' : shown?.item.name ?? '')}">` : cinema?.preview ?? activity?.preview ?? ''}
        ${actionError}
        ${result && !retailResult && !revealingWager ? `<p class="result" role="status">${resultText}${close('dismiss-result','Dismiss result')}</p>` : ''}
        ${retailResult ? retailResultPanel(view.showActionTimes !== false ? retailResult : {...retailResult,detail:undefined})
          : activity?.details ?? service?.details ?? workplace?.details ?? cinema?.details ?? ''}
        ${retailSubview && !retailResult ? itemDetails : ''}
        ${face ? '</div>' : ''}
      </aside>
    </div>
  </section>`
}

export function homeActionResult(type:string,before:Player|null|undefined,after:Player|null|undefined):HomeSceneOptions {
  const resultAction = type === 'relaxForWeek' ? 'relax-week' : type === 'workForWeek' ? 'work-week'
    : type === 'relax' || type === 'garbage' || type === 'work' ? type : undefined
  if (!resultAction || !before || !after) return {resultAction}
  const change = (label:string,difference:number) => difference ? label+' '+(difference>0?'+':'')+difference : ''
  const elapsed = before.minutes-after.minutes
  return {resultAction,resultDetail:[elapsed > 0 ? 'Time used '+weeklyTime(elapsed) : '',
    change('Health',after.health-before.health),change('Happiness',after.happiness-before.happiness)].filter(Boolean).join(' · ')}
}

export function availableHomeSite(player:Player,pane:string|null,site:string|undefined) {
  if (!homeComputer(player,pane)) return
  if (site === 'online' && player.hiring.access.computer) return site
  if (site === 'delivery' && !player.delivery.prime.computerBlocked) return site
  if ((site === 'payments' || site === 'accounts') && player.bank.accessible) return site
}

export function venueCatalogRow(control:Element | null | undefined) {
  if (!(control instanceof HTMLButtonElement)) return
  if (control.matches('.venue[data-venue="uni"] button[data-action="education-tree"]')) return 'button[data-action="education-tree"]'
  if (control.matches('.venue:is([data-venue="uni"],[data-venue="employment"]) button[data-category]')) return `button[data-category="${CSS.escape(control.dataset.category!)}"]`
  if (control.matches('.venue[data-venue="employment"] button[data-office-business]')) {
    return `button[data-office-business="${CSS.escape(control.dataset.officeBusiness!)}"]`
  }
  if (control.matches('.retail-inspector button[data-store-item],.retail-inspector button[data-choose-item]')) {
    const key = control.hasAttribute('data-store-item') ? 'data-store-item' : 'data-choose-item'
    return `.retail-inspector button[${key}="${CSS.escape(control.getAttribute(key)!)}"]`
  }
  if (control.matches('.retail-filters button[data-action], .retail-rail-footer button[data-action], .retail-inspector-header button, .retail-action-error button')) {
    return `.retail-venue button[data-action="${CSS.escape(control.dataset.action!)}"]`
  }
  if (control.matches('.pawn-details button[data-action]')) return `.pawn-details button[data-action="${CSS.escape(control.dataset.action!)}"]`
  if (control.matches('.press-desk-inspector button')) return '.press-desk-inspector button[data-action="dismiss-news-inspector"]'
  if (!control.matches('.venue .catalog button')) return
  const key = ['data-item','data-buy-item','data-service-option','data-course','data-job','data-apply','data-news-action','data-news-submit','data-pawn-key','data-pawn-offer'].find(key => control.hasAttribute(key))
  if (key) return `.catalog button[${key}="${CSS.escape(control.getAttribute(key)!)}"]`
}

// Reconcile the staffed venue in place so the background never leaves the stage.
export function renderPlayerMarkup(board:HTMLElement, markup:string) {
  const restoreBankTicker = preserveBankTicker(board)
  const staged = document.createElement('template')
  staged.innerHTML = markup
  const openDetails = new Set([...board.querySelectorAll<HTMLDetailsElement>('details[data-keep-open][open]')].map(panel=>panel.dataset.keepOpen))
  for (const panel of staged.content.querySelectorAll<HTMLDetailsElement>('details[data-keep-open]')) {
    panel.open = openDetails.has(panel.dataset.keepOpen)
  }
  const oldVenue = board.querySelector<HTMLElement>('.venue')
  const newVenue = staged.content.querySelector<HTMLElement>('.venue')
  const oldBackground = oldVenue?.querySelector('.portrait-background')
  const newBackground = newVenue?.querySelector('.portrait-background')
  if (!oldVenue || !newVenue || oldVenue.dataset.venue !== newVenue.dataset.venue || !oldBackground || !newBackground) {
    board.replaceChildren(staged.content)
    const entered = newVenue && (oldVenue?.dataset.venue !== newVenue.dataset.venue ||
      (newVenue.getAttribute('role') === 'dialog' && newVenue.getAttribute('aria-label') !== oldVenue?.getAttribute('aria-label')))
    if (entered) {
      newVenue.querySelector<HTMLButtonElement>('.panel-header .close')?.focus({preventScroll:true})
    }
    restoreBankTicker()
    return
  }

  const previousPurchase = oldVenue.querySelector<HTMLElement>('.purchase')
  const purchaseText = previousPurchase?.textContent
  const purchaseScroll = previousPurchase?.scrollTop ?? 0
  const inspectorSelector = ':is(.retail-inspector,.press-desk-inspector):not([hidden])'
  const inspector = oldVenue.querySelector(inspectorSelector)
  const nextInspector = newVenue.querySelector(inspectorSelector)
  const sameDetails = oldVenue.dataset.venueCategory === newVenue.dataset.venueCategory &&
    oldVenue.dataset.venueSelection === newVenue.dataset.venueSelection && inspector?.textContent === nextInspector?.textContent
  const inspectorBodySelector = '.retail-inspector-body,.press-desk-inspector-body'
  const oldInspectorBody = inspector?.querySelector<HTMLElement>(inspectorBodySelector)
  const inspectorScroll = sameDetails ? oldInspectorBody?.scrollTop ?? 0 : 0
  const officeScroll = oldVenue.dataset.venue === 'employment' && oldVenue.dataset.venueCategory === newVenue.dataset.venueCategory
    ? ['.rail','.office-businesses'].map(selector=>({selector,scroll:oldVenue.querySelector(selector)?.scrollTop ?? 0})) : []
  const detailsSelector = '.right-rail-details, .right-rail:not(:has(> .right-rail-details))'
  const detailsScroll = sameDetails ? oldVenue.querySelector<HTMLElement>(detailsSelector)?.scrollTop ?? 0 : 0
  const active = document.activeElement
  const rowSelector = oldVenue.contains(active) ? venueCatalogRow(active) : undefined
  const restorePurchaseFocus = active === previousPurchase
  const restoreInspectorFocus = sameDetails && active === oldInspectorBody
  const retailScroll = oldVenue.classList.contains('retail-venue') && newVenue.classList.contains('retail-venue')
    ? ['.retail-filters','.rail',...(oldVenue.dataset.venueCategory === newVenue.dataset.venueCategory ? ['.catalog'] : [])]
      .map(selector=>{
        const region = oldVenue.querySelector(selector)
        return {selector,top:region?.scrollTop ?? 0,left:region?.scrollLeft ?? 0}
      }) : []

  let current = oldBackground
  let replacement = newBackground
  while (current !== board) {
    const parent = current.parentNode!
    const replacementParent = replacement.parentNode!
    const nextChildren = [...replacementParent.childNodes]
    const index = nextChildren.indexOf(replacement)
    for (const child of [...parent.childNodes]) if (child !== current) child.remove()
    current.before(...nextChildren.slice(0,index))
    current.after(...nextChildren.slice(index+1))
    if (parent === board) break
    current = parent as Element
    replacement = replacementParent as Element
  }
  // The venue and backdrop survive, but their surrounding content came from the new markup.
  oldVenue.dataset.venueCategory = newVenue.dataset.venueCategory ?? ''
  oldVenue.dataset.venueSelection = newVenue.dataset.venueSelection ?? ''
  oldVenue.dataset.venueLayout = newVenue.dataset.venueLayout ?? ''
  oldVenue.classList.toggle('career-venue',newVenue.classList.contains('career-venue'))
  oldVenue.classList.toggle('retail-venue',newVenue.classList.contains('retail-venue'))
  oldVenue.toggleAttribute('data-warehouse-closed',newVenue.hasAttribute('data-warehouse-closed'))
  const purchase = oldVenue.querySelector<HTMLElement>('.purchase')
  if (purchase && purchase.textContent === purchaseText) purchase.scrollTop = purchaseScroll
  if (restorePurchaseFocus) purchase?.focus({preventScroll:true})
  const details = oldVenue.querySelector<HTMLElement>(detailsSelector)
  if (details) details.scrollTop = detailsScroll
  const inspectorBody = oldVenue.querySelector<HTMLElement>(inspectorBodySelector)
  if (inspectorBody) {
    inspectorBody.scrollTop = inspectorScroll
    if (restoreInspectorFocus) inspectorBody.focus({preventScroll:true})
  }
  for (const {selector,top,left} of retailScroll) oldVenue.querySelector(selector)?.scrollTo(left,top)
  for (const {selector,scroll} of officeScroll) {
    const region = oldVenue.querySelector(selector)
    if (region) region.scrollTop = scroll
  }
  if (rowSelector) oldVenue.querySelector<HTMLButtonElement>(rowSelector)?.focus({preventScroll:true})
  restoreBankTicker()
}

