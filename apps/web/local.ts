import {destinations} from './phone-destinations.ts'
import {workGreeting,dressWarning} from './work-view.ts'
import {
  apply, createMatch, defaultTargets, districts, locationById, money, projectLocalResults, projectPlayer,
  projectPublic, portraits, portraitForSeat, travelDestinationBlock, type Command, type Match, type Receipt, type TravelMode,
} from '../../packages/game-core/index.ts'
import {defaultOpening,readStartingRules,readTargets,startingRules,targetControls,versionPicker} from './setup-view.ts'
import {defaultRelease,isV21,setRelease} from './release.ts'
import {clearPortraitPreferences,mountPortrait,resetPortrait} from './portrait-map.ts'
import {escape, mapMarkup, previewPortraitRoute,needsCityRoute, placePawns,seatColor} from './map-view.ts'
import {action,availableHomeSite,close,heading,faces,homeActionResult,isRetailSubview,purchaseQuip,renderPlayerMarkup,venueCatalogRow,venueCategories,venueView,type Player} from './venue-view.ts'
import {portraitImage,portraitName,portraitOptions} from './portrait-view.ts'
import {gameAudio,playLocationMusic,travelMusic,venueMusic} from './game-audio.ts'
import {advancedFoodControl,autoEatControl,belongingsCategories,homeComputer,homeComputerNavigation,playerNotices,preserveDeskFocus,rotateBelongingsPreview,type HomeSceneOptions} from './food-view.ts'
import {purchaseCommand,purchaseConfirmation,retailOfferImage,retailOffers,retailPurchase,reviewPurchase,updatePurchasePack,updatePurchaseQuantity,type PurchaseReview,type RetailPurchaseCommand} from './retail-view.ts'
import {clearRetailInspection,focusRetailAction,focusRetailRow,newRetailVisit,retailCategoryChange,retailReceiptText,retailResult} from './retail-visit.ts'
import {housingCommand,housingConfirmation,housingPhone,housingReview,type HousingReview} from './housing-view.ts'
import {courseInspectionCategory,defaultLearning,defaultUniversityCategory,drawCourseLinks,focusInspectedCourse,focusOfficeJob,focusStudyButton,hudAdvancement,learningControls,officeApplication,phoneJobAlerts,readLearning,studyCommand,universityEntryCategory,universityPreferences} from './career-view.ts'
import {hudVitals,phoneScores} from './score-view.ts'
import {compactControllerQuery,dockMapClocks,focusMapShortcut,hudDuration,mapControls,mapShortcutPlacement,mapTimeUpdater,preserveMapShortcutFocus,quickTarget,workplace} from './quick-navigation.ts'
import {bankConfirmation,bankReview,defaultBankDraft,isBankActionType,setBankTickerPaused,updateBankDraft,type BankReview} from './bank-view.ts'
import {focusPawnTitle,pawnConfirmation,pawnReview,repairReview,type PawnReview} from './pawn-view.ts'
import {deliveryConfirmation,deliveryPanel,deliveryPurchaseMessage,deliveryReceipt,deliveryReview,deliveryTipCategory,foodOfferVisible,isDeliveryCategory,isDeliveryMenu,isDeliveryPage,isDeliveryPurchase,isPrimeCategory,newDeliveryDraft,phoneAppLinks,type DeliveryPage,type DeliveryReview} from './delivery-view.ts'
import {caffeineReceipt} from './caffeine-view.ts'
import {buffetReport,rememberedCasinoStake,serviceReceipt,serviceReview,type BuffetReport} from './services-view.ts'
import {cinemaProgram} from './cinema-view.ts'
import {casinoStageResult,casinoStageRevealing,finishCasinoReveal,type CasinoStageResult} from './casino-stage-view.ts'
import {reviewFocus} from './review-focus.ts'
import {applicationFeedback,consultationFeedback,preserveVenueFeedbackFocus,type VenueFeedback} from './venue-feedback.ts'
import {closeVenueOnOutsidePointer} from './venue-outside-pointer.ts'
import {redirectCommand,redirectReview} from './trip-view.ts'
import {playerTravelCam,preloadTravelHeads} from './travel-cam.ts'
import {weeklyTime} from './week-time.ts'
import {missedRideshare,preserveTravelControlFocus,readPhoneTravelChange,readTransport,reviewedTrip,reviewTransport,rideshareTipOptions,selectedTravelMode,transportConfirmation,transportSettings,travelOptions,travelPhone,type TransportReview,type TravelPrompt} from './transport-view.ts'
import {isTravelMode,travelModes,type TransportProfile} from '../../packages/game-core/travel-modes.ts'
import {hiringConfirmation,hiringLink,hiringPanel,newHiringDraft,reviewOnlineHiring,type HiringReview,type OnlineChannel} from './hiring-view.ts'
import {clubCommand,isClubRequest} from './club-view.ts'
import {focusNewsAction,newsResult,newsRivalResponse,newsSubmission,type NewsResult} from './news-view.ts'
import {weekendPlayback} from './weekend-view.ts'
import {visibleTurnNoticeSounds} from './turn-notice-view.ts'
import {weeklyRecapBody} from './recap-view.ts'
import {dismissedNoticeKind} from './player-notices.ts'
import {boardButton,chooseMobileVenueOption,restoreSelectFocus} from './ui-controls.ts'
import {dismissOpeningCard,openingStatus,weekStartView} from './week-start-view.ts'
import {weeklyNoticePage} from './weekly-notice.ts'
import {newspaperView,playTurnBulletin,type TurnBulletin} from './newspaper-view.ts'
import {diagnosticsView} from './diagnostics-view.ts'
import {purchaseMessage,venueEntryQuip,venuePurchaseLine} from './venue-quip.ts'
import {pickClubStageCostume,type ClubStageCostume} from './club-stage-view.ts'
import {devicePresentation,shouldReviewTravel,type ReviewedTripQuote} from './presentation-settings.ts'
import {preserveSettingsSearch,updateSettingsSearch} from './settings-search.ts'
import {tripDeadline,tripRevision} from '../../packages/game-core/travel-redirect.ts'

const board = document.querySelector<HTMLElement>('#board')!
const travelFocus = reviewFocus(board)
const audio = gameAudio(board)
const weekendMusic = weekendPlayback()
const presentation = devicePresentation()
const narrow = matchMedia(compactControllerQuery)
const desktopPanel = matchMedia('(min-width: 1200px) and (min-height: 640px) and (orientation: landscape) and (pointer: fine)')
type Pending = TravelPrompt |
  PurchaseReview |
  {kind:'housing'; review:Exclude<HousingReview,{type:'scheduleLease'}>} |
  {kind:'bank'; review:BankReview} | {kind:'pawn'; review:PawnReview} | {kind:'delivery'; review:DeliveryReview} |
  {kind:'transport';review:TransportReview} |
  {kind:'hiring';review:HiringReview}
let state: Match | undefined
let setup = false
let committedSetup: FormData | undefined
let setupCount = 2
let setupNames = ['','']
let opening = {...defaultOpening}
const seatTargets = Array.from({length:6},()=>({...defaultTargets}))
let setupAdvancedFood = false
let setupTransport:TransportProfile = 'starter'
let learningOptions = defaultLearning
let setupPortraits = Array.from({length:6},(_,index) => portraitForSeat(index+1))
let intro = true
let pane: string | null = null
let category: string | null = null
let selection: string | null = null
let belongings = false
let newspaper:NonNullable<Parameters<typeof newspaperView>[0]>|undefined
const newsSeen = new Set<string>()
let openingFailure: {match:Match;message:string}|undefined
let stageCostume:ClubStageCostume|undefined
let stageFlourishedAt:number|undefined
let deliveryPage: DeliveryPage | null = null
let deliveryDraft = newDeliveryDraft()
let deliveryResult = ''
let serviceStake = '10.00'
const casinoStakes = new Map<number,string>()
let casinoResult:CasinoStageResult|undefined
let lastBuffet:BuffetReport|undefined
let venueFeedback: VenueFeedback|undefined
let newsTarget:number|undefined
let newsOutcome:NewsResult|undefined
let travelNotice = ''
let pawnPreview: string | null = null
let pawnDraft: PawnReview | undefined
let bankOpen = false
let homeComputerOpen = false
let homeScene:HomeSceneOptions = {}
let bankDraft = defaultBankDraft()
let bankTickerPaused = false
let arrearsInput = ''
let housingResult = ''
const universityView = universityPreferences()
let officeLevel = 'all'
let officeBusiness = 'all'
let officeEmployer = ''
let officeHints = false
let preview = 0
let greeting: string | null = null
let speaking = false
let result = ''
let purchase = ''
let resultArt = ''
let retailVisit = newRetailVisit()
let destinationCategory = 'All'
let phone: 'menu' | 'destinations' | 'settings' | 'recap' | 'housing' | 'transport' | 'stats' | null = null
let transportResult = ''
let hiringChannel:OnlineChannel|null = null
let hiringDraft = newHiringDraft()
let hiringResult = ''
let pending: Pending | null = null
let pan = 'city'
let mode: TravelMode | undefined
let greetingTimer: number | undefined
let speechTimer: number | undefined
let tripTimer: number | undefined
let lastFrame = 0
let serial = 0

function dismissGreeting() {
  clearTimeout(greetingTimer)
  clearTimeout(speechTimer)
  greeting = null
  speaking = false
}

function dismissVenueFeedback() {
  venueFeedback = undefined
  dismissGreeting()
}

function clearOfficeInspection() {
  selection = null
  result = ''
  dismissVenueFeedback()
  const catalog = board.querySelector('.career-catalog')
  if (catalog) catalog.scrollTop = 0
}

function say(text:string) {
  dismissGreeting()
  const greetingSeconds = text === dressWarning ? 6 : presentation.preferences.greetingSeconds
  if (greetingSeconds === 0) return
  greeting = text
  speaking = !presentation.reducedMotion
  speechTimer = window.setTimeout(() => {
    speaking = false
    const mouth = board.querySelector<HTMLElement>('.mouth')
    if (mouth) mouth.hidden = true
  },Math.min(3200,greetingSeconds * 1000))
  greetingTimer = window.setTimeout(() => {
    dismissGreeting()
    board.querySelector('.greeting:not([data-venue-feedback])')?.remove()
    const mouth = board.querySelector<HTMLElement>('.mouth')
    if (mouth) mouth.hidden = true
  },greetingSeconds * 1000)
}

function refreshPresentation() {
  if (presentation.reducedMotion) speaking = false
  if (presentation.preferences.greetingSeconds === 0) dismissGreeting()
  render()
}

function clearVenue() {
  venueFeedback = undefined
  newspaper = undefined
  stageCostume = undefined
  stageFlourishedAt = undefined
  homeComputerOpen = false
  homeScene = {}
  newsTarget = undefined
  newsOutcome = undefined
  pane = null
  belongings = false
  bankOpen = false
  bankDraft = defaultBankDraft()
  pawnPreview = null
  pawnDraft = undefined
  officeLevel = 'all'
  officeBusiness = 'all'
  officeEmployer = ''
  officeHints = false
  serviceStake = '10.00'
  casinoResult = undefined
  lastBuffet = undefined
  category = null
  selection = null
  preview = 0
  result = ''
  purchase = ''
  resultArt = ''
  retailVisit = newRetailVisit()
  dismissGreeting()
}

function openVenue(id: string) {
  clearVenue()
  const player = activePlayer()
  pane = id
  if (id === 'casino' && player) serviceStake = casinoStakes.get(player.id) ?? serviceStake
  category = id === 'uni' ? universityEntryCategory(player,universityView.read(player ? String(player.id) : undefined).category)
    : venueCategories(id,player)[0] ?? null
  if (id === 'bare') stageCostume = pickClubStageCostume()
  const closed = id === 'warehouse' && state?.town.warehouseClosed
  const welcome = workGreeting(player,id) ?? venueEntryQuip(closed ? 'warehouse-closed' : id,closed ? '' : faces[id]?.greeting,player?.services.casino ?? undefined)
  if (welcome) say(welcome)
}

function clearPrivate() {
  travelFocus.reset()
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  clearVenue()
  pending = null
  phone = null
  clearTimeout(tripTimer)
  cancelAnimationFrame(lastFrame)
  audio.stop()
  deliveryPage = null
  deliveryDraft = newDeliveryDraft()
  deliveryResult = ''
  travelNotice = ''
  arrearsInput = ''
  housingResult = ''
  mode = undefined
  transportResult = ''
  hiringChannel = null
  hiringDraft = newHiringDraft()
  hiringResult = ''
  pan = 'city'
}

function activePlayer() {
  return state ? projectPlayer(state,state.active) : null
}

type CommandPayload = Command extends infer C ? C extends Command ? Omit<C,'id'|'week'|'seat'> : never : never
function send(payload: CommandPayload, seat?:number): Receipt {
  if (!state) throw Error('Start a game first.')
  const command = {...payload,id:'local-'+ ++serial,week:state.week,seat:seat ?? state.active} as Command
  const exhaustedBefore = state.seats[command.seat - 1].timeExhaustedWeek
  const next = apply(state,command,Date.now())
  state = next.state
  if (next.receipt.settled) clearPrivate()
  if (exhaustedBefore !== command.week && state.seats[command.seat - 1].timeExhaustedWeek === command.week) audio.fx('endturn')
  if (next.receipt.ok && (payload.type === 'travel' || payload.type === 'redirectTravel' || payload.type === 'confirmRedirect')) {
    const trip = activePlayer()?.trip
    if (trip && !trip.hold && needsCityRoute(pan,trip.nodes)) pan = 'city'
  }
  return next.receipt
}

function closeVenue() {
  const receipt = send({type:'closeVenue'})
  if (receipt.ok && !receipt.settled) clearVenue()
  return receipt
}

function remoteVenueOpen() {
  return belongings || homeComputerOpen || (pane === 'library' && bankOpen)
}

function venueDepartureBlocked() {
  return setup || phone || deliveryPage || hiringChannel || newspaper || remoteVenueOpen() ||
    (pane === 'casino' && casinoStageRevealing(casinoResult,presentation.reducedMotion))
}

function changeCamera(next:string,focusSelect = false) {
  const player = activePlayer()
  if (!player || state?.phase !== 'active' || player.startPending || venueDepartureBlocked() ||
      player.trip?.hold || (pending && pending.kind !== 'travel')) {
    render()
    return
  }
  if (next === pan) return
  if (!player.trip && pane) {
    const receipt = closeVenue()
    if (!receipt.ok || receipt.settled) {
      render()
      return
    }
  }
  if (pending?.kind === 'travel') {
    travelFocus.cancel()
    pending = null
  }
  pan = next
  render()
  if (focusSelect) restoreSelectFocus(board.querySelector('.camera select'))
}

closeVenueOnOutsidePointer(board,()=>{
  const player = activePlayer()
  if (!pane || state?.phase !== 'active' || !player || player.startPending || pending || player.trip || venueDepartureBlocked()) return null
  return board.querySelector<HTMLElement>('.venue[data-venue]')
},()=>{
  closeVenue()
  render()
})

function cameraControls() {
  const options = districts.map(({id,name}) => `<option value="${id}" ${pan === id ? 'selected' : ''}>${escape(name)}</option>`)
  return `<label class="camera">Map <select aria-label="Map view"><option value="city">City Map</option>${options.join('')}</select></label>`
}

function setupView() {
  if (!setup) return `<section class="overlay lobby welcome"><h1>FastLaneFamily</h1>
    <div class="play-choices" role="group" aria-label="Ways to play">
      <div>${action('setup','Play on one screen','class="primary"')}<p>Pass the same device after each turn.</p></div>
      <div><a class="play-choice" href="/network?menu=1&amp;play=devices">Take Turns with Different Devices</a><p>Take turns from your own devices, with or without a TV.</p></div>
      <div><a class="play-choice" href="/network?menu=1&amp;play=together">Play at the same time</a><p>Each player has a browser. An extra browser shows the host map.</p></div>
    </div>
    <a class="play-choice secondary-choice" href="/network?menu=1">Join with a room code</a></section>`
  const options = Array.from({length:6},(_,index) => `<option ${setupCount === index+1 ? 'selected' : ''}>${index+1}</option>`)
  const names = Array.from({length:setupCount},(_,index) => {
    const chosen = setupPortraits[index]
    const taken = new Set(setupPortraits.slice(0,setupCount).filter((_,seat) => seat !== index))
    return `<div class="setup-seat"><label>Player ${index+1}<input name="player-${index}" placeholder="Player ${index+1}" maxlength="24" autocomplete="off" value="${escape(setupNames[index] ?? '')}"></label>
      <div class="portrait-picker"><span class="portrait-preview">${portraitImage(chosen,'setup',portraitName(chosen))}</span>
        <select name="portrait-${index}" aria-label="Player ${index+1} portrait">${portraitOptions(chosen,taken)}</select></div>
      ${targetControls(`target-${index}`,seatTargets[index],index+1)}</div>`
  })
  const title = state ? 'New Game' : 'Play on one screen'
  return `<section class="overlay lobby${state ? ' setup-draft' : ''}" role="dialog" aria-label="${title}"${state ? ' aria-modal="true"' : ''}>${heading(title,'cancel-setup','Close setup')}
    <form id="setup"><div class="setup-controls"><label>Players <select name="count" aria-label="Players">${options.join('')}</select></label>${versionPicker(opening)}</div>
      ${startingRules(opening,false)}<div class="setup-names">${names.join('')}</div>
      ${advancedFoodControl(setupAdvancedFood)}
      ${transportSettings(setupTransport)}
      ${learningControls(learningOptions)}
      <div class="setup-buttons"><button type="submit" class="primary">Start game</button>${action('intro-music',intro ? 'Stop intro music' : 'Play intro music')}${state ? action('cancel-setup','Cancel') : ''}</div>
    </form></section>`
}

function turnNoticeView(match:Match) {
  const publicView = projectPublic(match)
  const next = publicView.seats.find(seat => seat.id === match.active)
  const firstTurn = match.active === publicView.seats[0]?.id
  const name = escape(next?.name ?? '')
  return `<section class="overlay gate${firstTurn ? ' week-opening' : ''}" aria-label="${firstTurn ? 'Start of week' : 'Pass the device'}">
    ${firstTurn ? `<h2 id="handoff-week">Week ${match.week} - ${name}</h2>`
      : `<p id="handoff-week">Week ${match.week}</p><h2 id="handoff-player">Pass to ${name}</h2>`}
    ${action('ready','Ready',`class="primary" aria-describedby="${firstTurn ? 'handoff-week' : 'handoff-player handoff-week'}"`)}
  </section>`
}

function openingBulletin(view:ReturnType<typeof projectPublic>|undefined):TurnBulletin|undefined {
  const story = view?.town.news ?? (view && view.week > 1 ? view.eventNews : null)
  if (!view || !story || view.phase !== 'active' || view.active !== view.seats[0]?.id ||
      view.openingUpdatesPending) return
  const key = 'local:'+(view.newsWeek ?? view.week)+':'+story.title
  if (!newsSeen.has(key)) return {key,week:view.newsWeek ?? view.week,headline:story.title,info:story.info}
}

function victoryHeading(match:Match) {
  const names = match.winners.map(id=>escape(match.seats[id - 1].name)).join(' and ')
  return names ? names + (match.winners.length === 1 ? ' wins!' : ' win!') : 'Match complete'
}

function continuationView(match:Match) {
  const next = match.seats[(match.continuation?.[0] ?? 0) - 1]
  return `<section class="overlay gate" aria-label="Continue after a win">
    <h2 data-continuation-seat="${next.id}" tabindex="-1">${victoryHeading(match)}</h2>
    <p>Pass to ${escape(next.name)}. Do you want to keep playing?</p>
    ${action('continue-after-win','Keep playing','class="primary"')}
    ${action('stop-after-win','Stop playing')}
  </section>`
}

function matchResultView(match:Match) {
  const participants = projectLocalResults(match) ?? []
  const goals = [['money','Money'],['comfort','Comfort'],['education','Education'],['career','Career']] as const
  return `<section class="overlay gate" aria-label="Match results">
    <h2>${victoryHeading(match)}</h2>
    <p>Final week ${match.week}</p>
    <table aria-label="Final scores and targets" style="max-width:100%;text-align:left">
      <thead><tr><th scope="col">Player</th>${goals.map(([,name])=>`<th scope="col">${name}</th>`).join('')}</tr></thead>
      <tbody>${participants.map(({name,current,targets})=>`<tr><th scope="row" style="overflow-wrap:anywhere">${escape(name)}</th>
        ${goals.map(([key])=>`<td>${Number(current[key].toFixed(2))}/${targets[key]}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
    ${action('recap','Previous Week Recap')}
    ${action('new-game','New Game')}
  </section>`
}

function displayedCash(player:Player) {
  return casinoResult && casinoStageRevealing(casinoResult,presentation.reducedMotion) ? casinoResult.previousCash : player.cash
}

function playerMapControls(player:Player) {
  const busy = pending || player.trip || phone || deliveryPage || newspaper
  return mapControls(player,state!.town,Date.now(),{map:pan,week:state!.week,cash:displayedCash(player),
    camera:pending?.kind === 'travel' ? undefined : cameraControls(),
    showHealth:presentation.preferences.showStateValues,
    settleOnVenueExit:Boolean(pane && player.settleOnVenueExit),
    travelDisabled:Boolean(pending || player.trip?.hold || phone || deliveryPage || hiringChannel || newspaper),
    phoneDisabled:Boolean(pending || player.trip || phone || deliveryPage || hiringChannel),
    cityDisabled:Boolean(pending || player.trip?.hold || phone || deliveryPage || hiringChannel || newspaper),
    endDisabled:Boolean(busy || hiringChannel)})
}

function playerFrame(player:Player,cam:string) {
  const trip = player.trip
  const label = trip ? (trip.hold ? 'Paused' : travelModes[trip.mode].label) : ''
  return `<div class="player-frame" style="--seat:${seatColor(player.id)}">
    ${cam || portraitImage(player.portrait,'hud')}${label ? `<span class="player-mode">${label}</span>` : ''}
  </div>`
}

function hud(player: Player,side:boolean,cam:string,compactPhone?:string) {
  const recenter = locationById.get(player.location)?.district
  const cash = displayedCash(player)
  const portrait = side ? playerFrame(player,cam) : portraitImage(player.portrait,'hud','',player.trip ? undefined : player.clubOutfit)
  return `<header class="hud private${side ? ' player-panel' : ''}" aria-label="Player controls">
    <div class="who">${portrait}<span>Week ${state!.week}</span><strong>${escape(player.name)}</strong>${audio.toggleControls()}</div>
    <div class="stats"><span>Cash <strong>${money(cash)}</strong></span><span>${isV21() ? 'Time left' : 'Hours'} <strong data-hud-time>${escape(hudDuration(player.minutes))}</strong></span><span>Meals this week <strong>${player.ledger.meals.length}/${player.retail.mealsRequired}</strong></span>${presentation.preferences.showStateValues ? hudVitals(player) : ''}${presentation.preferences.showStatInfo ? hudAdvancement(player) : ''}</div>
    <div class="shortcuts">${action('recenter','Recenter',recenter ? '' : 'disabled')}${compactPhone ? `<span class="map-hud-phone">${compactPhone}</span>` : ''}</div>
  </header>`
}

function phoneView(player: Player) {
  if (deliveryPage) return deliveryPanel(player,deliveryPage,deliveryDraft,deliveryResult,presentation.preferences,
    deliveryPage === 'computer-prime' && homeComputerOpen ? homeComputerNavigation('delivery',player) : '')
  if (!phone) return ''
  const recap = player.recap
  const matchStudyPercent = state?.phase === 'active' ? state.studyPercent ?? 100 : undefined
  const content = phone === 'destinations' ? destinations(player,destinationCategory,'back-phone') : phone === 'settings'
    ? `${presentation.settingsMarkup(audio.controls(),autoEatControl(player),presentation.preferences.debug ? diagnosticsView(player) : '',matchStudyPercent)}
       ${action('back-phone','Back to Phone')}`
    : phone === 'housing' ? `${housingPhone(player,arrearsInput,housingResult)}${action('back-phone','Back to Phone')}`
    : phone === 'transport' ? `${travelPhone(player,transportResult)}${action('back-phone','Back to Phone')}`
    : phone === 'stats' ? `${phoneScores(player,presentation.preferences.showStatInfo)}${action('back-phone','Back to Phone')}`
    : phone === 'recap'
      ? weeklyRecapBody(recap)+(recap ? action('back-phone','Back to Phone') : '')
      : `${action('go-to','Go to')}${action('settings','Game Settings')}${action('phone-stats','Current Stats')}${action('housing','Housing')}${action('travel-phone','Travel')}${action('recap','Previous Week Recap')}${phoneAppLinks(player)}${player.hiring.access.phone ? hiringLink('phone') : ''}${phoneJobAlerts(player)}${action('leave-game','Leave Game')}`
  const title = phone === 'destinations' ? 'Go to' : phone === 'settings' ? 'Game Settings' : phone === 'housing' ? 'Housing' : phone === 'transport' ? 'Travel' : phone === 'recap' ? 'Previous Week Recap' : phone === 'stats' ? 'Current Stats' : 'Phone'
  return `<section class="overlay phone private${phone === 'recap' ? ' weekly-recap' : phone === 'stats' ? ' current-stats' : ''}" role="dialog" aria-label="${title}">${heading(title,phone === 'menu' ? 'close-phone' : 'back-phone','Close '+title)}<div class="phone-content">${content}</div></section>`
}

function reviewView(player:Player,cam:string) {
  if (player.trip?.hold) return redirectReview(player.trip)
  if (pending?.kind === 'rideshare-missed') return missedRideshare(pending.message,'cancel-review',Boolean(player.minutes))
  if (pending?.kind === 'delivery') return deliveryConfirmation(pending.review,'cancel-review')
  if (pending?.kind === 'pawn') return pawnConfirmation(pending.review,'cancel-review')
  if (pending?.kind === 'bank') return bankConfirmation(pending.review,'cancel-review')
  if (pending?.kind === 'housing') return housingConfirmation(pending.review,'cancel-review')
  if (pending?.kind === 'transport') return transportConfirmation(pending.review,'cancel-review')
  if (pending?.kind === 'hiring') return hiringConfirmation(pending.review,'cancel-review')
  if (pending?.kind === 'buy') return purchaseConfirmation(pending,'cancel-review')
  if (pending?.kind === 'travel') {
    const title = locationById.get(pending.destination)!.name
    const travelMode = selectedTravelMode(player,mode)
    const {quote,fallback} = reviewedTrip(player,state!.town,pending.destination,travelMode,pending.tip)
    return `<section class="overlay confirm private" role="dialog" aria-modal="true" aria-label="Travel review">
      ${heading('Travel to '+escape(title),'cancel-review','Close travel review')}
      <div class="review-content">${travelOptions(player,travelMode,'travel-mode')}${rideshareTipOptions(quote?.rideshareTip)}${cameraControls()}
      ${fallback ? `<p>Chauffeur unavailable. This trip uses ${fallback}.</p>` : ''}
      ${quote ? `<p>Travel time <strong>${weeklyTime(quote.minutes)}</strong> · Fare <strong>${money(quote.fare)}</strong></p>${quote.arrives ? '' : '<p>The week ends before you arrive.</p>'}${quote.affordable ? '' : '<p>You cannot afford this fare.</p>'}` : '<p>No route is available.</p>'}
      <footer>${action('cancel-review','Cancel')}${action('confirm-travel','Confirm trip',quote?.affordable ? 'class="primary"' : 'disabled')}</footer></div>
    </section>`
  }
  if (player.trip) return `<aside class="overlay transit private" role="status">${cam}<div>Traveling to ${escape(locationById.get(player.trip.destination)!.name)}
    ${travelNotice ? `<p>${escape(travelNotice)}</p>` : ''}</div>${action('interrupt','Interrupt trip')}</aside>`
  return travelNotice ? `<aside class="overlay transit private" role="status">${escape(travelNotice)}</aside>` : ''
}

function render() {
  travelFocus.capture()
  const restoreTravelControlFocus = preserveTravelControlFocus(board)
  const restoreVenueFeedbackFocus = preserveVenueFeedbackFocus(board,venueFeedback)
  const restoreMapShortcutFocus = preserveMapShortcutFocus(board)
  const restoreDeskFocus = preserveDeskFocus(board)
  const previousPhoneMenu = Boolean(board.querySelector('.phone[aria-label="Phone"]'))
  let publicView = state ? projectPublic(state) : undefined
  if (publicView) preloadTravelHeads(publicView.seats.map(seat=>seat.portrait))
  let player = activePlayer()
  let updates = player && state?.phase === 'active'
    ? playerNotices(player,presentation.reducedMotion,presentation.preferences.showComprehensiveInfo) : ''
  if (!setup && !updates && state?.phase === 'active' && player?.phase === 'playing' &&
      (player.startPending || (publicView?.openingUpdatesPending && player.id === publicView.seats[0]?.id))) {
    if (openingFailure?.match !== state) {
      const receipt = send({type:'acknowledgeWeek'})
      openingFailure = receipt.ok ? undefined : {match:state,message:receipt.message}
    }
    if (openingFailure) updates = openingStatus(openingFailure.message)
    publicView = projectPublic(state)
    player = activePlayer()
  }
  const bulletin = updates ? undefined : openingBulletin(publicView)
  const view = publicView && {...publicView,seats:publicView.seats.filter(seat=>seat.id === publicView.active)}
  const scroll = board.querySelector('.venue-content')?.scrollTop ?? 0
  const catalogScroll = board.querySelector('.career-catalog')?.scrollTop ?? 0
  const hiringScroll = board.querySelector('.hiring-catalog')?.scrollTop ?? 0
  const deliveryScroll = board.querySelector('.delivery-catalog')?.scrollTop ?? 0
  const focusedClose = document.activeElement?.matches('.week-start-panel .close')
  const startScroll = board.querySelector(weeklyNoticePage)?.scrollTop ?? 0
  const reading = Boolean(board.querySelector('.newspaper-reader'))
  const recapScroll = board.querySelector('.weekly-recap .phone-content')?.scrollTop ?? 0
  const restoreSettingsSearch = preserveSettingsSearch(board)
  const oldRedirect = Boolean(board.querySelector('[aria-label="Review redirect"]'))
  const readyWasFocused = document.activeElement?.matches('[data-action="ready"]')
  const hadReady = Boolean(board.querySelector('[data-action="ready"]'))
  const priorChoice = board.querySelector<HTMLElement>('[data-continuation-seat]')?.dataset.continuationSeat
  const oldRedirectAction = document.activeElement instanceof HTMLButtonElement && document.activeElement.closest('[aria-label="Review redirect"]')
    ? document.activeElement.dataset.action : undefined
  const current = document.activeElement instanceof HTMLInputElement ? document.activeElement : undefined
  const newsFocused = document.activeElement instanceof HTMLSelectElement && document.activeElement.name === 'news-target'
  const hiringFocused = document.activeElement instanceof HTMLElement && document.activeElement.closest('.hiring')
    ? document.activeElement : undefined
  const travelModeFocused = current?.name === 'travel-mode' ? current.value : ''
  const controls = player && state?.phase === 'active' && !updates && !bulletin && !setup ? playerMapControls(player) : undefined
  const clocks = dockMapClocks(controls,narrow.matches)
  const side = Boolean(controls && desktopPanel.matches)
  const cam = player && controls ? playerTravelCam(player,presentation.reducedMotion) : ''
  const privatePawn = controls && player ? {home:player.home,seatId:player.id,clubOutfit:player.trip ? undefined : player.clubOutfit} : undefined
  renderPlayerMarkup(board,mapMarkup(pan,view,Boolean(controls && !newspaper),workplace(player),false,controls,privatePawn) + (
    !state ? setupView() : state.phase === 'handoff' ? turnNoticeView(state) : state.phase === 'continuation'
      ? continuationView(state) : state.phase === 'over'
      ? matchResultView(state)+(player ? phoneView(player) : '')
      : player && updates ? weekStartView(state.week,updates,player.name)
      : bulletin ? newspaperView(bulletin,'player')
      : player ? hud(player,side,cam,controls?.phone)+clocks+venueView(player,{pane,category,selection,preview,greeting,speaking,result,
          purchase:pane && isRetailSubview(pane,category,bankOpen) ? retailVisit.receipt : purchase,resultArt,
          purchasedPreview:retailVisit.purchasedPreview,retailResult:retailVisit.outcome,retailError:retailVisit.error,
          belongings,showEducationTree:universityView.read(String(player.id)).showTree,officeLevel,officeBusiness,officeEmployer,officeHints,showActionTimes:presentation.preferences.showActionTimes,showStatInfo:presentation.preferences.showStatInfo,
          showComprehensiveInfo:presentation.preferences.showComprehensiveInfo,
          showJobRequirements:presentation.preferences.showJobRequirements,showJobDescriptions:presentation.preferences.showJobDescriptions,
          bankOpen,bankDraft,bankTickerPaused,homeComputerOpen,homeScene:{...homeScene,campOccupied:view?.town.parkOccupied},arrearsInput,housingResult,pawnPreview,pawnDraft,warehouseClosed:view?.town.warehouseClosed,
          serviceStake,feedback:venueFeedback,casinoResult,buffetReport:lastBuffet,newsTarget,newsResult:newsOutcome,
          stageCostume,stageFlourishedAt,stageReducedMotion:presentation.reducedMotion})
        +(hiringChannel ? hiringPanel(player,hiringChannel,hiringDraft,hiringResult,presentation.preferences,
          hiringChannel === 'computer' && homeComputerOpen ? homeComputerNavigation('online',player) : '') : phoneView(player))+reviewView(player,side ? '' : cam)+newspaperView(newspaper)
      : ''
  ) + (state && setup ? setupView() : ''))
  if (state && setup) {
    for (const child of board.children) {
      if (child instanceof HTMLElement) child.inert = !child.matches('.setup-draft')
    }
  }
  const owner = player ? `local:${player.id}:${state?.week}` : ''
  const noticeSounds = visibleTurnNoticeSounds(board)
  const weekendCue = weekendMusic(owner,Boolean(board.querySelector('.weekend-card')))
  if (setup || !state) audio.use(setup && intro ? {track:'introtheme',owner:'local:setup'} : undefined)
  else if (bulletin) playTurnBulletin(audio,bulletin)
  else if (state.phase === 'active' && player) {
    const locationCue = playLocationMusic(pane,Boolean(deliveryPage && deliveryPage !== 'services'),hiringChannel)
      ? (pane && !player.trip ? venueMusic(pane,owner,player.home) : travelMusic(audio.settings.jones,owner)) : undefined
    audio.use(noticeSounds.some(cue=>cue === 'news' || cue === 'failedtip') ? undefined : weekendCue ?? locationCue)
  } else audio.use()
  if (!bulletin) audio.turnNotices(owner,noticeSounds)
  const startNotices = board.querySelector(weeklyNoticePage)
  if (startNotices) startNotices.scrollTop = startScroll
  if (updates) {
    board.querySelector<HTMLElement>(focusedClose ? '.week-start-panel .close' : weeklyNoticePage+', [data-action="retry-opening"]')?.focus({preventScroll:true})
  }
  if (bulletin) board.querySelector<HTMLElement>('[data-action="continue-turn-bulletin"]')?.focus({preventScroll:true})
  if (!hadReady || readyWasFocused) board.querySelector<HTMLButtonElement>('[data-action="ready"]')?.focus({preventScroll:true})
  const choice = board.querySelector<HTMLElement>('[data-continuation-seat]')
  if (choice && choice.dataset.continuationSeat !== priorChoice) choice.focus({preventScroll:true})
  if (newspaper && !reading) board.querySelector<HTMLButtonElement>('[data-action="close-newspaper"]')?.focus({preventScroll:true})
  const content = board.querySelector('.venue-content')
  if (content) content.scrollTop = scroll
  const careerCatalog = board.querySelector('.career-catalog')
  if (careerCatalog) careerCatalog.scrollTop = catalogScroll
  const hiringCatalog = board.querySelector('.hiring-catalog')
  if (hiringCatalog) {
    hiringCatalog.scrollTop = hiringScroll
    if (hiringFocused?.dataset.hiringJob) hiringCatalog.querySelector<HTMLElement>(`[data-hiring-job="${CSS.escape(hiringFocused.dataset.hiringJob)}"]`)?.focus({preventScroll:true})
    else if (hiringFocused instanceof HTMLSelectElement) restoreSelectFocus(board.querySelector('[name="hiring-venue"]'))
  }
  const deliveryCatalog = board.querySelector('.delivery-catalog')
  if (deliveryCatalog) deliveryCatalog.scrollTop = deliveryScroll
  const recapContent = board.querySelector('.weekly-recap .phone-content')
  if (recapContent) recapContent.scrollTop = recapScroll
  restoreSettingsSearch()
  drawCourseLinks(board)
  if (newsFocused) restoreSelectFocus(board.querySelector('[name="news-target"]'))
  if (travelModeFocused) board.querySelector<HTMLInputElement>(`input[name="travel-mode"][value="${travelModeFocused}"]`)?.focus()
  if (current?.name === 'better-job-alerts') board.querySelector<HTMLInputElement>('[name="better-job-alerts"]')?.focus({preventScroll:true})
  if (current && ['service-stake','office-employer','remote-employer','delivery-search'].includes(current.name) && !pending) {
    const input = board.querySelector<HTMLInputElement>(`input[name="${current.name}"]`)
    input?.focus({preventScroll:true})
    input?.setSelectionRange(current.selectionStart,current.selectionEnd)
  }
  if (player?.trip?.hold) {
    const suggested = oldRedirectAction ?? (!oldRedirect ? 'cancel-redirect' : '')
    if (suggested) board.querySelector<HTMLButtonElement>(`[aria-label="Review redirect"] [data-action="${suggested}"]`)?.focus({preventScroll:true})
  }
  restoreMapShortcutFocus()
  mountPortrait(board,privatePawn && !newspaper ? 'local:' + privatePawn.seatId : '', Boolean(player?.trip))
  if (privatePawn && player && view) previewPortraitRoute(board,player,view.town,pending?.kind === 'travel' ? pending.destination : undefined)
  restoreDeskFocus()
  if (!previousPhoneMenu && phone === 'menu') {
    board.querySelector<HTMLButtonElement>('.phone[aria-label="Phone"] .close')?.focus({preventScroll:true})
  }
  restoreTravelControlFocus()
  travelFocus.rendered()
  // The map is inert until the phone dialog has released focus.
  if (previousPhoneMenu && !phone && !deliveryPage) focusMapShortcut(board,'phone')
  restoreVenueFeedbackFocus()
  if (!view) return
  cancelAnimationFrame(lastFrame)
  const updateTime = mapTimeUpdater(board,player)
  const frame = () => {
    const now = Date.now()
    placePawns(board,pan,view,now,!presentation.reducedMotion)
    updateTime?.(now)
    if (view.seats.some(seat => seat.trip)) lastFrame = requestAnimationFrame(frame)
  }
  frame()
}

function armTripDeadline() {
  clearTimeout(tripTimer)
  const trip = activePlayer()?.trip
  if (!trip) return
  const revision = tripRevision(trip)
  tripTimer = window.setTimeout(() => {
    const current = activePlayer()?.trip
    if (!current || current.id !== trip.id || tripRevision(current) !== revision) return
    if (current.hold) {
      const command = redirectCommand(current,'expireRedirect')!
      send(command)
      armTripDeadline()
      render()
    } else settleTravel(current.id)
  },Math.max(0,tripDeadline(trip)-Date.now()+6))
}

function settleTravel(tripId:string, interrupted = false) {
  const player = activePlayer()
  const trip = player?.trip
  if (!trip || trip.id !== tripId || trip.hold) return
  clearTimeout(tripTimer)
  const result = send({type:interrupted ? 'interruptTravel' : 'finishTravel',tripId,routeRevision:tripRevision(trip)})
  travelNotice = result.ok ? '' : result.message
  if (result.arrived) {
    if (narrow.matches) pan = locationById.get(result.arrived)!.district
    openVenue(result.arrived)
  }
  if (activePlayer()?.trip) armTripDeadline()
  render()
}

function startTrip(quote:ReviewedTripQuote|null) {
  if (!quote?.affordable) return
  const receipt = send({type:'travel',destination:quote.destination,mode:quote.mode,quoteVersion:quote.version,rideshareTip:quote.rideshareTip})
  if (!receipt.ok) {
    travelNotice = receipt.message
    return
  }
  if (receipt.rideshareMissed) {
    pending = {kind:'rideshare-missed',destination:quote.destination,message:receipt.message}
    return
  }
  pending = null
  hiringChannel = null
  phone = null
  clearVenue()
  if (receipt.arrived) openVenue(receipt.arrived)
  travelNotice = ''
  armTripDeadline()
}

function gameAction(payload: CommandPayload, cue: string, art = '') {
  const before = activePlayer()
  const receipt = send(payload)
  audio.actionCue(receipt,cue)
  if (!receipt.ok && cue === 'work' && workGreeting(before,pane ?? '')) say(dressWarning)
  if (pane && isRetailSubview(pane,category,bankOpen) &&
      (payload.type === 'garbage' || payload.type === 'work' || payload.type === 'workForWeek')) {
    if (!receipt.ok) {
      retailVisit.error = receipt.message
      return
    }
    retailVisit.revision++
    selection = null
    result = ''
    resultArt = art
    retailVisit.error = ''
    retailVisit.outcome = retailResult(payload.type === 'workForWeek' ? 'work-for-week' : payload.type,receipt,
      (before?.minutes ?? 0) - (activePlayer()?.minutes ?? 0))
    return
  }
  if (pane === 'news' && receipt.ok) {
    selection = null
    newsOutcome = undefined
    dismissGreeting()
  }
  result = receipt.message
  resultArt = art
  if (pane === 'slum' || pane === 'gated' || pane === 'west-park' || pane === 'river-park') {
    homeScene = receipt.ok ? homeActionResult(payload.type,before,activePlayer()) : {}
    homeComputerOpen = false
  }
}

function showNewsOutcome(outcome:NewsResult) {
  selection = null
  result = ''
  resultArt = ''
  newsOutcome = outcome
  if (outcome.speech) say(outcome.speech)
  else dismissGreeting()
  travelFocus.commitReceipt('.venue .press-desk-inspector [role="status"]',outcome.message)
}

function buyRetail(command:RetailPurchaseCommand,player:Player) {
  const receipt = send(command)
  if (!pane || activePlayer()?.id !== player.id) return
  if (!receipt.ok) {
    retailVisit.error = receipt.message
    return
  }
  selection = command.type === 'buyPhone' ? command.itemId : command.item
  const item = player.shop.find(item=>item.id === selection)
  retailVisit.purchasedPreview = selection
  retailVisit.outcome = undefined
  retailVisit.error = ''
  retailVisit.revision++
  retailVisit.receipt = command.type === 'buyPhone' ? deliveryReceipt(receipt,command) : caffeineReceipt(retailReceiptText(receipt,command,item),player.retail.caffeine,
    activePlayer()?.retail.caffeine,presentation.preferences.showActionTimes || presentation.preferences.showComprehensiveInfo)
  result = ''
  resultArt = ''
  say(purchaseQuip(pane,selection,item))
  audio.actionCue(receipt,'buy')
  travelFocus.commitReceipt('.venue .purchase',retailVisit.receipt)
  newspaper = receipt.newspaper
}

function commitPawn(review:PawnReview,player:Player|null) {
  const receipt = send(review.command)
  if (!receipt.ok) {
    result = receipt.message
    return
  }
  if (review.command.type === 'repairAppliance') {
    result = receipt.message
    const quip = venuePurchaseLine('pawn',review.command.type)
    if (quip) say(quip)
    return
  }
  pawnPreview = review.itemId
  purchase = receipt.message
  result = ''
  travelFocus.commitReceipt('.venue .purchase',receipt.message)
  if (review.command.type === 'buyPawn') {
    say(purchaseQuip('pawn',review.itemId,player?.pawn.listings.find(listing=>listing.item.id === review.itemId)?.item))
  } else if (review.command.type === 'redeemPawn') {
    const quip = venuePurchaseLine('pawn',review.command.type)
    if (quip) say(quip)
  }
  if (review.command.type === 'buyPawn' || review.command.type === 'redeemPawn') audio.fx('buy')
}

board.addEventListener('click',event => {
  if (!(event.target instanceof Element)) return
  if (board.querySelector('.week-start-panel') && !event.target.closest('.week-start-panel')) return
  const button = boardButton(event.target)
  if (greeting && !phone && !pending && !deliveryPage && !hiringChannel && pane && isRetailSubview(pane,category,bankOpen) &&
      event.target.closest('.retail-venue') && button?.dataset.action !== 'dismiss-greeting') {
    dismissGreeting()
    board.querySelector('.greeting:not([data-venue-feedback])')?.remove()
    const mouth = board.querySelector<HTMLElement>('.mouth')
    if (mouth) mouth.hidden = true
  }
  if (!button || button.disabled) return
  if (setup && !button.closest('.lobby')) return
  if (audio.toggle(button.dataset.audio)) {
    render()
    board.querySelector<HTMLButtonElement>(`[data-audio="${button.dataset.audio}"]`)?.focus({preventScroll:true})
    return
  }
  if (deliveryPage && !button.closest('.delivery-panel,.confirm')) return
  if (hiringChannel && !button.closest('.hiring,.confirm')) return
  const {item,owned,course,job,study,apply:application,action:name,buyItem,chooseItem,storeItem,phoneService,serviceOption,
    deliveryPage:nextDeliveryPage,deliveryItem,deliveryPicker} = button.dataset
  if (state && board.querySelector('[data-action="continue-turn-bulletin"]')) {
    const bulletin = openingBulletin(projectPublic(state))
    if (name === 'continue-turn-bulletin' && bulletin) {
      newsSeen.add(bulletin.key)
      render()
    }
    return
  }
  const retailItem = buyItem ?? storeItem
  if (name === 'cancel-setup') {
    closeSetup()
    return
  }
  if (name === 'continue-after-win' || name === 'stop-after-win') {
    const seat = state?.continuation?.[0]
    if (!state || !seat) return
    send({type:'chooseContinuation',enabled:name === 'continue-after-win',victory:state.winners.length},seat)
    render()
    return
  }
  if (name === 'leave-game' && phone === 'menu' && !pending) {
    if (window.confirm('Leave Game? This ends the local game for everyone on this device.')) location.replace('/')
    return
  }
  if (name === 'new-game' && state?.phase === 'over') {
    opening.gameVersion = defaultRelease
    setup = true
    render()
    board.querySelector<HTMLSelectElement>('#setup [name="count"]')?.focus()
    return
  }
  const priorReview = pending
  const player = activePlayer()
  if (name === 'home-computer-site' && player && !pending && !phone && !player.trip && homeComputerOpen) {
    if (button.getAttribute('aria-current') === 'page') return
    const site = availableHomeSite(player,pane,button.dataset.homeSite)
    if (!site) return
    hiringChannel = site === 'online' ? 'computer' : null
    deliveryPage = site === 'delivery' ? 'computer-prime' : null
    bankOpen = site === 'payments' || site === 'accounts'
    category = bankOpen ? site === 'payments' ? 'payments' : 'savings' : null
    selection = null
    if (hiringChannel) { hiringDraft = newHiringDraft(); hiringResult = '' }
    if (deliveryPage) { deliveryDraft = newDeliveryDraft(); deliveryResult = '' }
    render()
    board.querySelector<HTMLElement>('.home-computer-nav [aria-current="page"]')?.focus({preventScroll:true})
    return
  }
  const go = quickTarget(button,player,state?.town,Date.now())
  if (pane === 'casino' && casinoStageRevealing(casinoResult,presentation.reducedMotion)) return
  const dismissed = dismissedNoticeKind(name)
  if (player && dismissed) {
    send({type:'dismissWeeklyNotice',notice:dismissed})
    board.querySelector(weeklyNoticePage)?.scrollTo(0,0)
    render()
    board.querySelector<HTMLElement>('.private-notices button')?.focus({preventScroll:true})
    return
  }
  if (board.querySelector('.week-start-panel')) {
    if (name === 'retry-opening') { openingFailure = undefined; render() }
    return
  }
  if (newspaper) {
    if (name !== 'close-newspaper' && name !== 'phone') return
    newspaper = undefined
    if (name === 'phone') phone = 'menu'
    render()
    return
  }
  if (button.dataset.camera && player && !phone) {
    if (button.dataset.camera === 'city') resetPortrait()
    changeCamera(button.dataset.camera)
    return
  }
  const careerPlanTrip = name === 'go-to-university' && hiringChannel && player?.career.planTarget?.id === hiringDraft.selection
  const phoneTrip = (phone === 'destinations' && name === 'phone-destination') || name === 'phone-workplace' && phone === 'stats' && go === workplace(player)
  if (go && player && (!phone || careerPlanTrip || phoneTrip) && !deliveryPage && !pending) {
    if (phoneTrip) { phone = null; resetPortrait() }
    const blocked = go !== player.location && state?.town.events?.workplaceProtest?.venue === go
      ? travelDestinationBlock(state.town,go) : undefined
    if (blocked) {
      travelNotice = blocked
      render()
      return
    }
    if (go !== player.location && pane && player.settleOnVenueExit) {
      closeVenue()
      render()
      return
    }
    if (go === 'uni' && name === 'go-to-university' && player.career.plan) {
      universityView.update(String(player.id),{category:'career-plan'})
    }
    travelNotice = ''
    if (player.trip) {
      if (player.trip.hold || player.trip.destination === go) return
      const receipt = send({type:'redirectTravel',destination:go,tripId:player.trip.id,routeRevision:tripRevision(player.trip)})
      travelNotice = receipt.ok ? '' : receipt.message
      armTripDeadline()
    } else if (player.location === go) {
      if (pane === go && !careerPlanTrip && !phoneTrip) return
      if (careerPlanTrip || phoneTrip) {
        hiringChannel = null
        phone = null
      }
      openVenue(go)
    }
    else {
      const trip = reviewedTrip(player,state!.town,go,selectedTravelMode(player,mode))
      if (shouldReviewTravel(presentation.preferences.confirmTravelDestination,Boolean(button.dataset.quick),trip)) {
        if ((phoneTrip || button.dataset.quick) && trip.quote && needsCityRoute(pan,trip.quote.nodes)) pan = 'city'
        pending = {kind:'travel',destination:go}
      } else if (trip.quote?.affordable) startTrip(trip.quote)
      else travelNotice = trip.quote ? `You need ${money(trip.quote.fare)} for the fare.`
        : player.minutes ? 'No route is available.' : 'No time left this week.'
    }
  } else if ((item || owned) && player && !pending && !phone && !deliveryPage) {
    if (pane && isRetailSubview(pane,category,bankOpen)) {
      clearRetailInspection(retailVisit)
    }
    selection = button.matches('.retail-item-title,.workplace-role-title') && selection === item ? null : item ?? owned ?? null
    result = ''
    resultArt = ''
  } else if (name === 'setup') {
    opening.gameVersion = defaultRelease
    setup = true
  }
  else if (name === 'intro-music') intro = button.textContent === 'Play intro music'
  else if (name === 'ready') {
    audio.stop()
    send({type:'ready'})
    pan = presentation.startMap(activePlayer()?.location)
  } else if (name === 'recenter' && player) {
    resetPortrait()
    changeCamera(locationById.get(player.location)?.district ?? 'city')
    return
  }
  else if (name === 'phone') phone = 'menu'
  else if (name === 'go-to' && phone === 'menu') { destinationCategory = 'All'; phone = 'destinations' }
  else if (name === 'close-phone') phone = null
  else if (name === 'phone-stats' && phone === 'menu') {
    phone = 'stats'
    render()
    board.querySelector<HTMLButtonElement>('.phone-content [data-action="back-phone"]')?.focus()
    return
  }
  else if (name === 'settings') phone = 'settings'
  else if (name === 'open-hiring' && player && !pending && !player.trip) {
    const channel = button.dataset.hiringChannel
    if ((channel !== 'computer' && channel !== 'phone') || !player.hiring.access[channel]) return
    travelFocus.openNestedPanel('hiring',button)
    hiringChannel = channel
    hiringDraft = newHiringDraft()
    hiringResult = ''
  }
  else if (name === 'close-hiring' && !pending) hiringChannel = null
  else if ((name === 'hiring-jobs' || name === 'hiring-applications') && hiringChannel && !pending) {
    hiringDraft.tab = name === 'hiring-jobs' ? 'jobs' : 'applications'
    hiringDraft.selection = null
    hiringResult = ''
    const list = board.querySelector('.hiring-catalog')
    if (list) list.scrollTop = 0
  }
  else if (button.dataset.hiringJob && hiringChannel && !pending) {
    hiringDraft.selection = button.dataset.hiringJob
    hiringResult = ''
  }
  else if (name === 'save-career-plan' && hiringChannel && player && hiringDraft.selection && !pending) {
    const receipt = send({type:'careerPlan',job:hiringDraft.selection,channel:hiringChannel,quoteVersion:player.version})
    hiringResult = receipt.message
    if (receipt.ok) universityView.update(String(player.id),{category:'career-plan'})
  }
  else if ((name === 'file-online-job' || name === 'review-job-offer') && hiringChannel && player && !pending) {
    const review = reviewOnlineHiring(player,hiringDraft.selection,hiringChannel,name === 'review-job-offer')
    if (review) pending = {kind:'hiring',review}
  }
  else if (name === 'watch-job' && player && !pending) {
    const job = hiringChannel ? hiringDraft.selection : button.dataset.watchJob
    if (!job || !player.hiring.access.watch) return
    const receipt = send({type:'watchJob',job,enabled:!player.hiring.watched.includes(job),quoteVersion:player.version})
    if (hiringChannel) hiringResult = receipt.message
    else result = receipt.message
  }
  else if (name === 'confirm-hiring' && pending?.kind === 'hiring') {
    const {review} = pending
    pending = null
    const receipt = send(review.command)
    hiringResult = receipt.message
    audio.actionCue(receipt,receipt.hired ? 'gotjob' : undefined)
  }
  else if (name === 'travel-phone' && player?.phase === 'playing' && !player.trip) {
    phone = 'transport'
    transportResult = ''
    render()
    restoreSelectFocus(board.querySelector('select[name="phone-travel-mode"]'))
    return
  }
  else if ((name === 'review-scooter' || name === 'review-bike') && phone === 'transport' && player && !pending) {
    const review = reviewTransport(player,name === 'review-bike' ? 'repairBike' : 'repairScooter')
    if (review) pending = {kind:'transport',review}
  }
  else if (name === 'confirm-transport' && pending?.kind === 'transport') {
    const {review} = pending
    pending = null
    const receipt = send(review.command)
    transportResult = receipt.ok ? purchaseMessage(receipt.message,'transport',review.command.type) : receipt.message
    if (receipt.ok) {
      mode = undefined
      audio.actionCue(receipt,'buy')
    }
  }
  else if (name === 'housing' && player?.phase === 'playing') {
    phone = 'housing'
    arrearsInput = ''
    housingResult = ''
  }
  else if (name === 'recap') phone = 'recap'
  else if (name === 'back-phone' && phone === 'stats') {
    backFromStats()
    return
  }
  else if (name === 'back-phone') phone = 'menu'
  else if (name === 'open-delivery' && player && !pending && !player.trip && isDeliveryPage(nextDeliveryPage)) {
    if (!deliveryPage) travelFocus.openNestedPanel('delivery',button)
    deliveryPage = nextDeliveryPage
    deliveryDraft = newDeliveryDraft()
    deliveryResult = ''
  } else if (name === 'close-delivery' && !pending) deliveryPage = null
  else if (deliveryPicker && deliveryPage && !pending) {
    deliveryDraft.selection = deliveryPicker
    deliveryResult = ''
  } else if (isDeliveryPurchase(name) && player && !pending && !player.trip) {
    const review = deliveryReview(player,name,deliveryItem ?? phoneService,deliveryDraft,deliveryPage,presentation.preferences.showStatInfo)
    if (review) pending = {kind:'delivery',review}
  } else if ((name === 'confirm-redirect' || name === 'cancel-redirect') && player?.trip?.hold) {
    const command = redirectCommand(player.trip,name === 'confirm-redirect' ? 'confirmRedirect' : 'cancelRedirect')!
    if (name === 'cancel-redirect') travelFocus.cancel()
    const receipt = send(command)
    travelNotice = receipt.ok ? '' : receipt.message
    armTripDeadline()
  } else if (player && !pending && !phone && !deliveryPage && !player.trip &&
      ((name === 'play-film' && pane === 'cinema') ||
       (name === 'book-treatment' && pane === 'hospital' && venueFeedback?.kind !== 'consultation') ||
       (name === 'play-casino' && pane === 'casino' && !casinoStageRevealing(casinoResult,presentation.reducedMotion)))) {
    const option = name === 'book-treatment' ? button.dataset.treatment : name === 'play-film' ? button.dataset.film : selection
    const review = serviceReview(player,pane,option ?? null,serviceStake)
    if (!review) return
    if (name === 'play-casino') dismissGreeting()
    const receipt = send(review.command)
    result = serviceReceipt(receipt,review)
    lastBuffet = buffetReport(receipt)
    if (receipt.ok) resultArt = ''
    if (review.command.type === 'casinoWager') {
      const stage = player ? casinoStageResult(receipt,review.command.game,player.cash) : undefined
      casinoResult = stage
      if (stage) finishCasinoReveal(stage,presentation.reducedMotion,()=>{ if (casinoResult === stage) render() })
    }
    if (receipt.ok && review.command.type === 'medicalVisit') {
      selection = review.command.treatment
      dismissGreeting()
      venueFeedback = consultationFeedback(review.command.treatment,receipt)
    }
    if (receipt.ok && review.command.type === 'watchFilm') {
      clearRetailInspection(retailVisit)
      selection = review.command.poster
      say(purchaseQuip('cinema',review.command.poster))
    }
    if (receipt.ok && review.command.type === 'casinoBuffet') say(purchaseQuip('casino',review.command.type))
    audio.actionCue(receipt,
      review.command.type === 'watchFilm' || review.command.type === 'medicalVisit' ? 'buy' : undefined)
  } else if (name === 'confirm-delivery' && pending?.kind === 'delivery') {
    const {review} = pending
    pending = null
    const receipt = send(review.command)
    const authoritativeMessage = caffeineReceipt(deliveryReceipt(receipt,review.command),player?.retail.caffeine,
      activePlayer()?.retail.caffeine,presentation.preferences.showActionTimes || presentation.preferences.showComprehensiveInfo)
    const message = receipt.ok ? deliveryPurchaseMessage(authoritativeMessage,review.command,player) : authoritativeMessage
    if (review.command.type === 'activatePhone') {
      result = message
      if (receipt.ok) selection = 'phone-active'
    }
    else deliveryResult = message
    if (receipt.ok) travelFocus.commitReceipt(review.command.type === 'activatePhone' ? '.venue .result' : '.delivery-panel .purchase',message)
    if (review.command.type !== 'cancelFood') audio.actionCue(receipt,'buy')
  }
  else if ((name === 'schedule-lease' || name === 'prepay-rent' || name === 'remote-prepay-rent' || name === 'pay-arrears') && player && !pending && !player.trip) {
    const remote = name === 'remote-prepay-rent'
    const type = name === 'schedule-lease' ? 'scheduleLease' : name === 'pay-arrears' ? 'payRentArrears' : 'prepayRent'
    const review = housingReview(player,type,arrearsInput,remote)
    if (typeof review === 'string') {
      if (type === 'payRentArrears' || remote) housingResult = review
      else purchase = review
    } else if (review.type === 'scheduleLease') {
      if (pane === review.quote.home) {
        const receipt = send(housingCommand(review))
        purchase = receipt.ok ? purchaseMessage(receipt.message,pane,review.type) : receipt.message
        travelFocus.commitReceipt('.venue .purchase',purchase)
      }
    } else pending = {kind:'housing',review}
  } else if (name === 'confirm-housing' && pending?.kind === 'housing') {
    const {review} = pending
    pending = null
    const receipt = send(housingCommand(review))
    if (review.type === 'payRentArrears' || (review.type === 'prepayRent' && review.remote)) {
      housingResult = receipt.ok && player ? purchaseMessage(receipt.message,player.home,review.type) : receipt.message
      if (receipt.ok) arrearsInput = ''
    } else purchase = receipt.ok && player ? purchaseMessage(receipt.message,player.home,review.type) : receipt.message
  } else if (name === 'confirm-bank' && pending?.kind === 'bank') {
    const {review} = pending
    pending = null
    const receipt = send(review.command)
    if (receipt.ok) {
      purchase = receipt.message
      result = ''
      travelFocus.commitReceipt('.venue .purchase',receipt.message)
      if (review.command.type === 'buyShares') {
        if (pane === 'bank' || pane === 'library') {
          const quip = venuePurchaseLine(pane,review.command.type)
          if (quip) say(quip)
        } else purchase = purchaseMessage(receipt.message,'bank',review.command.type)
      }
      if (review.command.type === 'depositSavings' || review.command.type === 'withdrawSavings') bankDraft.amount = ''
    } else result = receipt.message
  } else if (name === 'confirm-pawn' && pending?.kind === 'pawn') {
    const {review} = pending
    pending = null
    commitPawn(review,player)
  }
  else if (name === 'cancel-review') {
    if (pending) travelFocus.cancel()
    pending = null
  }
  else if ((name === 'rideshare-retry' || name === 'rideshare-alternate') && pending?.kind === 'rideshare-missed' && player?.minutes) {
    mode = name === 'rideshare-retry' ? 'rideshare' : 'walk'
    pending = {kind:'travel',destination:pending.destination,tip:10}
  }
  else if (name === 'confirm-travel' && player && pending?.kind === 'travel') {
    const {quote} = reviewedTrip(player,state!.town,pending.destination,selectedTravelMode(player,mode),pending.tip)
    startTrip(quote)
  }
  else if (name === 'interrupt' && player?.trip) {
    settleTravel(player.trip.id,true)
    return
  }
  else if (name === 'dismiss-greeting') dismissVenueFeedback()
  else if (name === 'dismiss-news-inspector' && pane === 'news' && !pending && !phone) {
    const origin = newsOutcome?.type ?? selection
    selection = null
    newsOutcome = undefined
    render()
    focusNewsAction(board,origin)
    return
  }
  else if (name === 'dismiss-retail-details') {
    const origin = selection
    selection = null
    retailVisit.revision++
    render()
    if (belongings && origin) board.querySelector<HTMLElement>(`[data-owned="${CSS.escape(origin)}"]`)?.focus({preventScroll:true})
    else focusRetailRow(board,origin)
    return
  }
  else if (name === 'dismiss-retail-error') retailVisit.error = ''
  else if (name === 'dismiss-result') {
    const origin = retailVisit.outcome?.kind
    retailVisit.outcome = undefined
    result = ''
    resultArt = ''
    homeScene = {}
    if (origin) {
      render()
      focusRetailAction(board,origin)
      return
    }
  } else if (name === 'close-venue' && !pending && !phone && !deliveryPage) {
    closeVenue()
  } else if (name === 'end' && player && !pending && !player.trip && !phone && !deliveryPage) {
    send({type:'endWeek'})
  }
  else if (pane && player && !pending && !phone && !deliveryPage) {
    const {bankTab,stock,bankAction,bankFull,pawnTab,pawnKey,repair} = button.dataset
    if (name === 'close-home-inspector' && homeScene.inspector) {
      const opener = homeScene.inspector === 'rent' ? 'show-rent-info' : 'show-lease-info'
      homeScene = {}
      render()
      board.querySelector<HTMLButtonElement>(`[data-action="${opener}"]`)?.focus({preventScroll:true})
      return
    } else if ((name === 'show-rent-info' || name === 'show-lease-info') && (pane === 'slum' || pane === 'gated')) {
      if ((name === 'show-rent-info') !== (player.home === pane)) return
      homeScene = {inspector:name === 'show-rent-info' ? 'rent' : 'lease'}
      homeComputerOpen = bankOpen = false
      result = resultArt = ''
      render()
      board.querySelector<HTMLButtonElement>('.home-inspector-header .close')?.focus({preventScroll:true})
      return
    } else if (name === 'open-computer' && homeComputer(player,pane)) {
      homeScene = {}
      result = resultArt = ''
      homeComputerOpen = true
    } else if (name === 'close-computer' && homeComputerOpen) {
      homeComputerOpen = false
      bankOpen = false
    } else if (serviceOption && venueFeedback?.kind !== 'consultation') {
      if (pane === 'cinema') clearRetailInspection(retailVisit)
      selection = serviceOption
      result = ''
      resultArt = ''
      casinoResult = undefined
      dismissGreeting()
    } else if (name === 'casino-max' && pane === 'casino') {
      serviceStake = (player.cash/100).toFixed(2)
      const saved = rememberedCasinoStake(serviceStake)
      if (saved) casinoStakes.set(player.id,saved)
    } else if (name === 'pawn-tab') {
      category = pawnTab ?? null
      selection = null
      pawnPreview = null
      pawnDraft = undefined
      result = ''
    } else if (name === 'pawn-direct' && pane === 'pawn') {
      const review = pawnReview(player,category,button.dataset.pawnOffer ?? null)
      if (review && (review.command.type === 'buyPawn' || review.command.type === 'redeemPawn')) {
        selection = null
        commitPawn(review,player)
      }
    } else if (pawnKey) {
      selection = selection === pawnKey ? null : pawnKey
      pawnPreview = null
      pawnDraft = undefined
      result = ''
      dismissGreeting()
    } else if (name === 'pawn-action' && pane === 'pawn') {
      const key = button.dataset.pawnOffer ?? null
      const review = pawnReview(player,category,key)
      if (!review || (review.command.type !== 'pawnAppliance' && review.command.type !== 'sellAppliance')) return
      pawnDraft = review
      selection = key
      pawnPreview = null
      result = ''
      dismissGreeting()
      render()
      board.querySelector<HTMLButtonElement>('[data-action="confirm-pawn-inline"]')?.focus({preventScroll:true})
      return
    } else if (name === 'cancel-pawn-inline' && pawnDraft) {
      const key = selection
      selection = null
      pawnDraft = undefined
      render()
      focusPawnTitle(board,key)
      return
    } else if (name === 'confirm-pawn-inline' && pawnDraft) {
      const review = pawnDraft
      selection = null
      pawnDraft = undefined
      commitPawn(review,player)
    } else if (repair) {
      const copy = player.food.appliances.find(entry => entry.id === Number(repair))
      const review = copy && repairReview(player,copy)
      if (review) pending = {kind:'pawn',review}
    } else if (name === 'bank-ticker-toggle') {
      bankTickerPaused = !bankTickerPaused
      setBankTickerPaused(board,bankTickerPaused)
      return
    } else if (name === 'open-bank' || name === 'close-bank' || name === 'bank-tab') {
      if (pane === 'library') {
        clearRetailInspection(retailVisit)
        resultArt = ''
        preview = 0
      }
      bankOpen = name !== 'close-bank'
      category = name === 'close-bank' && pane === 'library' ? venueCategories(pane,player)[0] ?? null : bankTab ?? null
      selection = null
      result = ''
      if (name === 'close-bank' && !homeComputerOpen) purchase = ''
    } else if (stock) {
      selection = stock
      bankDraft.shares = '1'
      result = ''
      dismissGreeting()
    } else if (isBankActionType(bankAction)) {
      const review = bankReview(player,bankAction,selection,bankDraft,bankFull === 'true')
      if (typeof review === 'string') result = review
      else pending = {kind:'bank',review}
    } else if (pane === 'news' && button.dataset.newsAction) {
      selection = selection === button.dataset.newsAction ? null : button.dataset.newsAction
      newsOutcome = undefined
      result = ''
      resultArt = ''
      dismissGreeting()
    } else if (pane === 'news' && name === 'submit-news') {
      const type = button.dataset.newsSubmit
      const response = newsRivalResponse(player,type,newsTarget)
      if (response) showNewsOutcome(response)
      else {
        const command = newsSubmission(player,type,newsTarget)
        if (!command) return
        const receipt = send(command)
        const current = activePlayer()
        if (pane !== 'news' || current?.id !== player.id) return
        showNewsOutcome(newsResult(command.type,receipt,player.minutes - current.minutes))
      }
    } else if (name === 'club-action' && pane === 'bare' && isClubRequest(button.dataset.clubAction)) {
      const command = clubCommand(player,button.dataset.clubAction)
      if (command) {
        const receipt = send(command)
        result = receipt.message
        if (receipt.ok && command.type === 'relaxAtClub') stageFlourishedAt = Date.now()
        if (receipt.ok && (receipt.amount ?? 0) > 0 && (command.type === 'payClubCover' || command.type === 'relaxAtClub')) {
          const quip = venuePurchaseLine('bare',command.type)
          if (quip) say(quip)
        }
        audio.actionCue(receipt,command.type === 'workClub' ? 'work' : command.type === 'relaxAtClub' ? 'relax' : undefined)
      }
    } else if (name === 'save-career-plan' || name === 'clear-career-plan') {
      const job = name === 'clear-career-plan' ? null : button.dataset.planJob
      if (job === undefined) return
      const receipt = send({type:'careerPlan',job,quoteVersion:player.version})
      result = receipt.message
      if (receipt.ok) {
        universityView.update(String(player.id),{category:job === null ? defaultUniversityCategory : 'career-plan'})
        if (job === null) {
          category = defaultUniversityCategory
          selection = null
        }
      }
    } else if (name === 'education-tree' && pane === 'uni') {
      const key = String(player.id)
      universityView.update(key,{showTree:!universityView.read(key).showTree})
    } else if (name === 'office-business' && pane === 'employment') {
      officeBusiness = button.dataset.officeBusiness ?? 'all'
      officeEmployer = ''
      clearOfficeInspection()
    } else if (name === 'close-office-details' && pane === 'employment') {
      const previous = selection
      selection = null
      result = ''
      dismissVenueFeedback()
      render()
      focusOfficeJob(board,previous)
      return
    } else if (name === 'career-category') {
      const nextCategory = button.dataset.category ?? null
      if (pane === 'employment' && (category ?? 'all') === nextCategory) return
      category = nextCategory
      if (pane === 'employment') clearOfficeInspection()
      else {
        if (pane === 'uni') universityView.update(String(player.id),{category})
        selection = null
        result = ''
        const catalog = board.querySelector('.career-catalog')
        if (catalog) catalog.scrollTop = 0
      }
    } else if (course || job) {
      selection = job && job === selection ? null : course ?? job ?? null
      result = ''
      venueFeedback = undefined
      dismissGreeting()
      if (course && button.hasAttribute('data-course-prerequisite')) {
        category = courseInspectionCategory(player,category,course)
        universityView.update(String(player.id),{category})
        render()
        focusInspectedCourse(board,course)
        return
      }
    } else if (application && pane === 'employment') {
      const command = officeApplication(player,application)
      if (!command) return
      selection = application
      dismissVenueFeedback()
      const receipt = send(command)
      result = receipt.message
      venueFeedback = applicationFeedback(application,receipt)
      audio.actionCue(receipt,receipt.hired || receipt.raised ? 'gotjob' : 'nojob')
    } else if (study && pane === 'uni') {
      const command = studyCommand(player,study)
      if (!command) return
      const prerequisite = button.hasAttribute('data-study-prerequisite')
      if (!prerequisite) selection = study
      const selected = selection ?? study
      const receipt = send(command)
      result = receipt.message
      if (receipt.ok && (receipt.amount ?? 0) > 0) say(purchaseQuip('uni',command.course))
      render()
      focusStudyButton(board,study,prerequisite,selected)
      return
    } else if (name === 'belongings' && player.location === player.home) {
      belongings = true
      category = belongingsCategories.find(name=>name===button.dataset.belongingsCategory) ?? 'All'
      homeScene = {}
      selection = null
      result = ''
    } else if (name === 'back-apartment') {
      belongings = false
      selection = null
      result = ''
    } else if (name?.startsWith('belongings-category-')) {
      category = belongingsCategories[Number(name.slice('belongings-category-'.length))]
      selection = null
      result = ''
    } else if (name === 'eat-stock' || name === 'discard-stock') {
      const receipt = send({type:name === 'eat-stock' ? 'eatStock' : 'discardStock',entry:Number(button.dataset.entry)})
      result = receipt.message
      resultArt = ''
      homeScene = {}
    } else if (name === 'use-gear' || name === 'choose-costume') {
      const item = button.dataset.gear ?? button.dataset.costume
      if (!item || !belongings) return
      const receipt = send({type:name === 'use-gear' ? 'useGear' : 'chooseCostume',item,quoteVersion:player.version})
      result = receipt.message
    } else if (name?.startsWith('category-')) {
      const next = venueCategories(pane,player)[Number(name.slice(9))]
      if (!next || next === category) return
      const shared = isRetailSubview(pane,category,bankOpen) && isRetailSubview(pane,next,bankOpen)
      const transition = retailCategoryChange(player,category,next,selection,preview)
      category = next
      selection = shared ? transition.selection : null
      preview = shared && pane !== 'cinema' ? transition.preview : 0
      clearRetailInspection(retailVisit,shared)
      result = ''
      if (!retailVisit.outcome) resultArt = ''
      const catalog = board.querySelector('.retail-items')
      if (catalog) catalog.scrollTop = 0
    } else if (chooseItem) {
      const review = reviewPurchase(player,chooseItem)
      if (review?.item.packs?.length || review?.item.quantities?.length) pending = review
    } else if (retailItem) {
      const command = retailPurchase(player,retailItem,Boolean(storeItem))
      if (command) buyRetail(command,player)
    } else if (name === 'work') gameAction({type:'work'},'work')
    else if (name === 'work-for-week') gameAction({type:'workForWeek'},'work')
    else if (name === 'garbage') gameAction({type:'garbage'},'eatgarbage','garbage-can')
    else if (name === 'relax' || name === 'relax-for-week') gameAction({type:name === 'relax' ? 'relax' : 'relaxForWeek'},'relax')
  } else if (name === 'confirm-buy' && pending?.kind === 'buy' && player) {
    const command = purchaseCommand(pending)
    pending = null
    buyRetail(command,player)
  } else return
  if (!priorReview && pending) travelFocus.open(button)
  render()
})

board.addEventListener('input',event => {
  const input = event.target
  if (input instanceof HTMLInputElement) {
    if (input.name === 'settings-search') updateSettingsSearch(input)
    else if (input.name === 'delivery-search' && deliveryPage === 'food' && !pending) {
      deliveryDraft.search = input.value
      if (!activePlayer()?.delivery.food.offers.some(offer=>offer.item.id === deliveryDraft.selection && foodOfferVisible(offer,deliveryDraft))) {
        deliveryDraft.selection = null
      }
      render()
    } else if (input.name === 'office-employer' && pane === 'employment' && !pending) {
      officeEmployer = input.value
      officeBusiness = 'all'
      clearOfficeInspection()
      render()
    } else if (input.name === 'remote-employer' && hiringChannel && !pending) {
      hiringDraft.employer = input.value
      hiringDraft.selection = null
      const catalog = board.querySelector('.hiring-catalog')
      if (catalog) catalog.scrollTop = 0
      render()
    } else if (input.name === 'arrears-amount') arrearsInput = input.value
    else if (input.name === 'service-stake' && !pending && !casinoStageRevealing(casinoResult,presentation.reducedMotion)) {
      serviceStake = input.value
      const player = activePlayer()
      const saved = rememberedCasinoStake(serviceStake)
      if (player && saved) casinoStakes.set(player.id,saved)
      render()
    }
    else updateBankDraft(input,bankDraft)
  }
})

board.addEventListener('change',event => {
  const input = event.target
  if (input instanceof HTMLSelectElement && input.name === 'destination-category') {
    destinationCategory = input.value
    render()
    restoreSelectFocus(board.querySelector('select[name="destination-category"]'))
    return
  }
  if (input instanceof HTMLSelectElement && input.name === 'rideshare-tip' && pending?.kind === 'travel') {
    pending.tip = input.value === '0' ? 0 : 10
    render()
    return
  }
  if (input instanceof HTMLSelectElement && chooseMobileVenueOption(input)) return
  const travelPlayer = phone === 'transport' && !pending ? activePlayer() : null
  const travelChange = travelPlayer && readPhoneTravelChange(input,travelPlayer.version)
  if (travelChange) {
    const receipt = send(travelChange)
    transportResult = receipt.ok && (receipt.amount ?? 0) > 0
      ? purchaseMessage(receipt.message,'transport','hireChauffeur') : receipt.message
    if (receipt.ok) mode = undefined
    render()
    return
  }
  if (input instanceof HTMLInputElement && input.name === 'office-hints' && pane === 'employment' && !pending) {
    officeHints = input.checked
    if (venueFeedback?.kind === 'application') dismissVenueFeedback()
    render()
    board.querySelector<HTMLInputElement>('[name="office-hints"]')?.focus({preventScroll:true})
    return
  }
  if (input instanceof HTMLSelectElement && (input.name === 'office-job-level' || input.name === 'office-business') &&
      pane === 'employment' && !pending && !phone) {
    if (input.name === 'office-business') {
      officeBusiness = input.value
      officeEmployer = ''
    } else officeLevel = input.value
    clearOfficeInspection()
    render()
    restoreSelectFocus(board.querySelector(`select[name="${input.name}"]`))
    return
  }
  if (input instanceof HTMLSelectElement && input.name === 'purchase-pack' && pending?.kind === 'buy') {
    updatePurchasePack(pending,input.value)
    render()
    restoreSelectFocus(board.querySelector('select[name="purchase-pack"]'))
    return
  }
  if (input instanceof HTMLSelectElement && input.name === 'purchase-quantity' && pending?.kind === 'buy') {
    updatePurchaseQuantity(pending,input.value)
    render()
    restoreSelectFocus(board.querySelector('select[name="purchase-quantity"]'))
    return
  }
  if (input instanceof HTMLSelectElement && input.name === 'news-target' && pane === 'news' && !pending && !phone) {
    newsTarget = Number(input.value) || undefined
    render()
    restoreSelectFocus(board.querySelector('select[name="news-target"]'))
    return
  }
  if (input instanceof HTMLSelectElement && input.name === 'hiring-venue' && hiringChannel) {
    hiringDraft.venue = input.value
    hiringDraft.selection = null
    const list = board.querySelector('.hiring-catalog')
    if (list) list.scrollTop = 0
    render()
    return
  }
  if (input instanceof HTMLSelectElement && updateBankDraft(input,bankDraft)) return
  if (input instanceof HTMLSelectElement && input.name === 'prime-category' && deliveryPage && !pending && isPrimeCategory(input.value)) {
    deliveryDraft.primeCategory = input.value
    deliveryDraft.selection = null
    render()
    return
  }
  if (input instanceof HTMLSelectElement && deliveryPage === 'food' && !pending) {
    if (input.name === 'delivery-menu' && isDeliveryMenu(input.value)) {
      deliveryDraft.category = input.value
      if (input.value !== 'all') deliveryDraft.tipCategory = input.value
      deliveryDraft.selection = null
      deliveryDraft.single = false
    } else if (input.name === 'delivery-tip-category' && isDeliveryCategory(input.value)) deliveryDraft.tipCategory = input.value
    else if (input.name === 'delivery-serving') deliveryDraft.single = input.value === 'single'
    else if (input.name === 'delivery-tip' && activePlayer()?.phase === 'playing') {
      const receipt = send({type:'deliveryTip',category:deliveryTipCategory(deliveryDraft),percent:Number(input.value),quoteVersion:activePlayer()!.version})
      if (!receipt.ok) deliveryResult = receipt.message
    } else return
    render()
    return
  }
  if (input instanceof HTMLSelectElement && input.form?.id === 'setup') {
    readSetupDraft(new FormData(input.form!),setupCount)
    const chosen = new Set<string>()
    for (let index = 0; index < setupCount; index++) {
      if (chosen.has(setupPortraits[index])) setupPortraits[index] = portraits.find(({id}) => !chosen.has(id))!.id
      chosen.add(setupPortraits[index])
    }
    render()
    restoreSelectFocus(board.querySelector(`#setup select[name="${input.name}"]`))
  } else if (input instanceof HTMLSelectElement && input.name === 'match-study-percent' && phone === 'settings' && !pending) {
    const player = activePlayer()
    if (state?.phase === 'active' && player?.phase === 'playing') {
      send({type:'setStudyPercent',percent:Number(input.value),quoteVersion:player.version})
      render()
      restoreSelectFocus(board.querySelector('select[name="match-study-percent"]'))
    }
  } else if (input instanceof HTMLSelectElement && input.matches('.camera select')) {
    changeCamera(input.value,true)
  } else if (input instanceof HTMLInputElement) {
    if (input.name === 'advanced-food') setupAdvancedFood = input.checked
    else if (input.name === 'meal-destination' && pending?.kind === 'buy') {
      pending.store = input.value === 'store'
    } else if (input.dataset.setting === 'auto-eat' && activePlayer()?.phase === 'playing') {
      send({type:'setAutoEat',enabled:input.checked})
      render()
    } else if (input.name === 'better-job-alerts' && phone === 'menu' && activePlayer()?.phase === 'playing') {
      send({type:'setBetterJobAlerts',enabled:input.checked})
      render()
    } else if (input.name === 'travel-mode' && isTravelMode(input.value)) {
      mode = input.value
      render()
    } else if (audio.change(input)) {
      render()
    } else if (presentation.change(input)) {
      if (input.dataset.setting === 'greeting') {
        input.value = String(presentation.preferences.greetingSeconds)
        if (!presentation.preferences.greetingSeconds) dismissGreeting()
      } else refreshPresentation()
    }
  }
})

function readSetupDraft(form:FormData,visibleSeats:number) {
  opening = readStartingRules(form)
  learningOptions = readLearning(form)
  setupTransport = readTransport(form)
  setupAdvancedFood = form.get('advanced-food') === 'on'
  setupCount = Number(form.get('count'))
  for (let index = 0; index < visibleSeats; index++) {
    setupNames[index] = String(form.get('player-'+index) ?? '')
    setupPortraits[index] = String(form.get('portrait-'+index) ?? portraitForSeat(index+1))
    seatTargets[index] = readTargets(form,`target-${index}`)
  }
}

function closeSetup() {
  setup = false
  for (const child of board.children) {
    if (child instanceof HTMLElement) child.inert = false
  }
  if (committedSetup) {
    setupNames = []
    for (let index = 0; index < setupPortraits.length; index++) {
      setupPortraits[index] = portraitForSeat(index+1)
      seatTargets[index] = {...defaultTargets}
    }
    readSetupDraft(committedSetup,Number(committedSetup.get('count')))
  }
  render()
  const opener = state ? '[data-action="new-game"]' : '[data-action="setup"]'
  board.querySelector<HTMLButtonElement>(opener)?.focus()
}

board.addEventListener('submit',event => {
  if (!setup || !(event.target instanceof HTMLFormElement) || event.target.id !== 'setup') return
  event.preventDefault()
  const form = new FormData(event.target)
  const names = Array.from({length:setupCount},(_,index) => String(form.get('player-'+index) ?? ''))
  const selections = Array.from({length:setupCount},(_,index) => String(form.get('portrait-'+index) ?? ''))
  const {gameVersion,...rules} = readStartingRules(form)
  state = createMatch({names,portraits:selections,mode:'local',economyVersion:2,grid:gameVersion === '2.3' || gameVersion === '2.4',marketWages:gameVersion === '2.4',...rules,targets:names.map((_,index)=>readTargets(form,`target-${index}`)),
    advancedFood:form.get('advanced-food') === 'on',transportProfile:readTransport(form),...readLearning(form)})
  setRelease(gameVersion,state.town.grid)
  clearPortraitPreferences()
  openingFailure = undefined
  newsSeen.clear()
  committedSetup = form
  readSetupDraft(form,setupCount)
  setup = false
  universityView.clear()
  casinoStakes.clear()
  clearPrivate()
  pan = presentation.startMap(activePlayer()?.location)
  render()
})

function backFromStats() {
  phone = 'menu'
  render()
  board.querySelector<HTMLButtonElement>('.phone [data-action="phone-stats"]')?.focus()
}

document.addEventListener('keydown',event => {
  if (event.key !== 'Escape' || event.repeat) return
  if (event.target instanceof Element && event.target !== document.body && !board.contains(event.target)) return
  if (setup) {
    event.preventDefault()
    closeSetup()
    return
  }
  if (state?.phase !== 'active' || dismissOpeningCard(board,event)) return
  const bulletinClose = board.querySelector<HTMLButtonElement>('[data-action="continue-turn-bulletin"]')
  if (bulletinClose) {
    event.preventDefault()
    bulletinClose.click()
    return
  }
  if (newspaper) newspaper = undefined
  else if (pending) {
    event.preventDefault()
    travelFocus.cancel()
    pending = null
  }
  else if (activePlayer()?.trip?.hold) {
    event.preventDefault()
    travelFocus.cancel()
    const command = redirectCommand(activePlayer()!.trip!,'cancelRedirect')!
    send(command)
    armTripDeadline()
  }
  else if (deliveryPage) deliveryPage = null
  else if (hiringChannel) hiringChannel = null
  else if (!phone && bankOpen && (homeComputerOpen || pane === 'library')) {
    bankOpen = false
    if (pane === 'library') {
      category = venueCategories(pane,activePlayer())[0] ?? null
      selection = null
    }
  }
  else if (!phone && homeComputerOpen) homeComputerOpen = false
  else if (phone === 'stats') {
    event.preventDefault()
    backFromStats()
    return
  }
  else if (phone) phone = phone === 'menu' ? null : 'menu'
  else if (pane && board.querySelector<HTMLButtonElement>('.home-inspector-header .close')) {
    event.preventDefault()
    board.querySelector<HTMLButtonElement>('.home-inspector-header .close')?.click()
    return
  }
  else if (venueFeedback || greeting) dismissVenueFeedback()
  else if (pane) {
    event.preventDefault()
    const newsClose = board.querySelector<HTMLButtonElement>('.venue .press-desk-inspector [data-action="dismiss-news-inspector"]')
    if (newsClose?.getClientRects().length) {
      newsClose.click()
      return
    }
    const retailClose = board.querySelector<HTMLButtonElement>('.venue :is([data-action="dismiss-retail-details"],[data-action="dismiss-retail-error"],.retail-action-result [data-action="dismiss-result"])')
    if (retailClose?.getClientRects().length) {
      retailClose.click()
      return
    }
    const inspector = board.querySelector<HTMLElement>('.venue .right-rail :is(.retail-inspector,.office-job-details,.workplace-role-inspector,.pawn-details)')
    if (inspector?.getClientRects().length) {
      const opener = venueCatalogRow(board.querySelector(`.venue button[aria-controls="${CSS.escape(inspector.id)}"][aria-expanded="true"]`))
      selection = null
      if (pane === 'pawn') pawnDraft = undefined
      render()
      if (opener) board.querySelector<HTMLButtonElement>(`.venue ${opener}`)?.focus({preventScroll:true})
      return
    }
    closeVenue()
  } else return
  render()
})

window.setInterval(() => {
  if (presentation.reducedMotion || !pane || selection || pending || phone || deliveryPage || resultArt ||
      retailVisit.purchasedPreview || retailVisit.outcome) return
  if (belongings) {
    rotateBelongingsPreview(board)
    return
  }
  const player = activePlayer()
  if (pane === 'cinema') {
    if (!player || cinemaProgram(player,category,null,preview).count < 2) return
    preview++
    render()
    return
  }
  const group = player ? retailOffers(player,category) : []
  const image = board.querySelector<HTMLImageElement>('.item-art')
  if (!image || group.length < 2) return
  const offer = group[++preview % group.length]
  image.src = retailOfferImage(offer,pane)
  image.alt = offer.item.name
},2400)

presentation.watch(refreshPresentation)
narrow.addEventListener('change',render)
desktopPanel.addEventListener('change',render)
mapShortcutPlacement.addEventListener('change',render)
render()

