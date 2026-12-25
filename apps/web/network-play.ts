import {destinations} from './phone-destinations.ts'
import {workGreeting,dressWarning} from './work-view.ts'
import {districts,locationById,money,travelDestinationBlock,type Command,type Receipt,type TravelMode} from '../../packages/game-core/index.ts'
import {defaultTargets,portraitForSeat} from '../../packages/game-core/index.ts'
import {defaultOpening,readStartingRules,readTargets,startingRules,targetControls} from './setup-view.ts'
import {defaultRelease,isV21,isV24,setRelease,type GameVersion} from './release.ts'
import {rejoinControls,type PendingRejoin} from './rejoin-view.ts'
import {mountPortrait,resetPortrait} from './portrait-map.ts'
import {announcePublicTravel,escape,mapMarkup,previewPortraitRoute,needsCityRoute,placePawns,publicClosureMarkup,publicSeatStatusMarkup,publicTravelMarkup,publicVenueLabel,publicWeekLabel,seatColor,timeExpiredOnBoard,updatePublicTravel,type BoardView} from './map-view.ts'
import {action,availableHomeSite,faces,heading,homeActionResult,isRetailSubview,purchaseQuip,renderPlayerMarkup,venueCatalogRow,venueCategories,venueView,type Player,type VenueState} from './venue-view.ts'
import {portraitImage,portraitName,portraitOptions} from './portrait-view.ts'
import {gameAudio,playLocationMusic,travelMusic,venueMusic} from './game-audio.ts'
import {advancedFoodControl,autoEatControl,belongingsCategories,homeComputer,homeComputerNavigation,playerNotices,preserveDeskFocus,rotateBelongingsPreview} from './food-view.ts'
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
import {buffetReport,rememberedCasinoStake,serviceReceipt,serviceReview} from './services-view.ts'
import {cinemaProgram} from './cinema-view.ts'
import {casinoStageResult,casinoStageRevealing,finishCasinoReveal} from './casino-stage-view.ts'
import {reviewFocus} from './review-focus.ts'
import {applicationFeedback,consultationFeedback,preserveVenueFeedbackFocus} from './venue-feedback.ts'
import {closeVenueOnOutsidePointer} from './venue-outside-pointer.ts'
import {redirectCommand,redirectReview} from './trip-view.ts'
import {playerTravelCam,preloadTravelHeads,tvTravelCams,type TravelLook} from './travel-cam.ts'
import {weeklyTime} from './week-time.ts'
import {missedRideshare,preserveTravelControlFocus,readPhoneTravelChange,readTransport,reviewedTrip,reviewTransport,rideshareTipOptions,selectedTravelMode,transportConfirmation,transportSettings,travelOptions,travelPhone,type TransportReview,type TravelPrompt} from './transport-view.ts'
import {isTravelMode,type TransportProfile} from '../../packages/game-core/travel-modes.ts'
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
import {publicNews} from './public-news.ts'
import {screenAwake} from './screen-awake.ts'
import {diagnosticsView} from './diagnostics-view.ts'
import {purchaseMessage,venueEntryQuip,venuePurchaseLine} from './venue-quip.ts'
import {pickClubStageCostume} from './club-stage-view.ts'
import {devicePresentation,shouldReviewTravel,type ReviewedTripQuote} from './presentation-settings.ts'
import {preserveSettingsSearch,updateSettingsSearch} from './settings-search.ts'
import {tripRevision} from '../../packages/game-core/travel-redirect.ts'
import {captureTurn,heldProjection,turnCastViewer,type CastFrame,type CastPacket} from './turn-cast.ts'
import {mapAnimationClock} from './map-animation-clock.ts'
import {turnCastAudioOutput,turnCastAudioPublisher,turnCastAudioScreen} from './turn-cast-audio.ts'
import {tvPanelContent,tvPanelScroll} from './tv-panel-scroll.ts'
import './network.css'

type Presence = 'connected' | 'recovering' | 'dropped' | 'removed'
type RoomMode = 'simultaneous' | 'turn-based' | 'turn-cast' | 'device-turns'
type WaitingBoard = Pick<BoardView,'week'|'phase'|'active'|'winners'>
type Seat = {id:number;name:string;portrait:string;presence:Presence}
type Snapshot = {
  travelLooks?:Record<number,TravelLook>;
  gameVersion?:GameVersion; grid?:boolean; blocked?:{id:number;name:string}[];
  type:'snapshot'; role:'host'|'player'; code:string; capacity:number; revision:number; serverTime:number;
  mode?:RoomMode; manager?:boolean; hidePlayerTurns?:boolean;
  endedByHost?:boolean; bulletin?:TurnBulletin|null;
  canContinue?:boolean; retired?:boolean;
  game:BoardView|WaitingBoard|null; seats:Seat[]; seat?:number; player?:Player|null; timeExhaustedWeek?:number;
  pending?:PendingRejoin[];
}
type Admission = {gameVersion?:GameVersion;code:string;capacity:number;open:boolean;ended?:boolean;openSeats:number;mode?:RoomMode;dropped:{id:number;name:string}[];
  hidePlayerTurns?:boolean;portraits?:{taken:string[];automatic:string}}
type Reply = {snapshot?:Snapshot;receipt?:Receipt;recoverySecret?:string;pending?:boolean}
type Form = 'home'|'devices'|'host'|'host-turn-based'|'host-turn-cast'|'host-device-turns'|'join'|'recover'
type Prompt = TravelPrompt |
  PurchaseReview |
  {kind:'housing';review:Exclude<HousingReview,{type:'scheduleLease'}>} |
  {kind:'bank';review:BankReview} |
  {kind:'pawn';review:PawnReview} |
  {kind:'delivery';review:DeliveryReview} |
  {kind:'transport';review:TransportReview} |
  {kind:'hiring';review:HiringReview} |
  {kind:'kick';seat:number;name:string;week:number;block?:boolean} | {kind:'end-game'}
type Payload = Command extends infer C ? C extends Command ? Omit<C,'id'|'week'|'seat'> : never : never

const board = document.querySelector<HTMLElement>('#board')!
const animationClock = mapAnimationClock()
const castViewer = turnCastViewer(board,animationClock.now)
const panelScroll = tvPanelScroll(board)
const travelFocus = reviewFocus(board)
const castAudio = turnCastAudioPublisher(scheduleCast,()=>snapshot?.mode === 'turn-cast' && canPlay(snapshot))
const sound = gameAudio(board,castAudio.observer)
const castOutput = turnCastAudioOutput(sound)
const displayAudio = turnCastAudioScreen('host',syncHostAudio)
const awake = screenAwake(board)
const hostNews = publicNews(board,sound,render,()=>displayAudio.enabled())
const weekendMusic = weekendPlayback()
const presentation = devicePresentation()
const small = matchMedia(compactControllerQuery)
const emptyVenue = ():VenueState & {retail:ReturnType<typeof newRetailVisit>} => ({
  pane:null,category:null,selection:null,preview:0,greeting:null,speaking:false,result:'',purchase:'',resultArt:'',
  belongings:false,serviceStake:'10.00',retail:newRetailVisit(),
})

const launch = new URL(location.href).searchParams
const returningFromTV = launch.get('from') === 'tv'
let menuRequested = launch.get('menu') === '1'
const requestedMode = menuRequested ? launch.get('play') : null
const launchScreens:Record<string,Form> = {turns:'host-turn-based','tv-turns':'host-turn-cast','device-turns':'host-device-turns',devices:'devices',together:'host'}
let screen:Form = requestedMode && Object.hasOwn(launchScreens,requestedMode) ? launchScreens[requestedMode] : 'home'
let snapshot:Snapshot|null = null
let admission:Admission|null = null
let code = ''
let chosenSeat:number|null = null
let joinName = ''
let joinPortrait = ''
let joinTargets = {...defaultTargets}
let hostCapacity = 2
let opening = {...defaultOpening}
let advancedFood = false
let hidePlayerTurns = false
let setupTransport:TransportProfile = 'starter'
let learningOptions = defaultLearning
let intro = true
const introMusic = {track:'introtheme',owner:'network:setup'}
let approval = false
let rejected = false
let notice = ''
let admissionTimer:number|undefined
let recoverySecret = ''
let tvRoom: string|undefined
let hostInfoMinimized = false
let tvControlsOpen = false
let socket:WebSocket|undefined
let reconnectTimer:number|undefined
let approvalTimer:number|undefined
let signal = ''
let revisionTime = 0
let sessionEpoch = 0
let refreshingSession:number|undefined
let frame = 0
let camera = 'city'
let transport:TravelMode|undefined
let venue = emptyVenue()
let prompt:Prompt|null = null
let destinationCategory = 'All'
let phone = false
let destinationPanel = false
let statsPanel = false
let settings = false
let transportPanel = false
let transportResult = ''
let hiringChannel:OnlineChannel|null = null
let hiringDraft = newHiringDraft()
let hiringResult = ''
let housingPanel = false
let arrearsInput = ''
let housingResult = ''
const universityView = universityPreferences(true)
const casinoStakes = new Map<string,string>()
let management = false
let newspaper:NonNullable<Parameters<typeof newspaperView>[0]>|undefined
let deliveryPage: DeliveryPage | null = null
let deliveryDraft = newDeliveryDraft()
let deliveryResult = ''
let pawnPreview: string | null = null
let bankOpen = false
let bankDraft = defaultBankDraft()
let bankTickerPaused = false
let busy = false
let greetingTimer:number|undefined
let talkTimer:number|undefined
let recap = false
let interruptedTrip:string|undefined
let watchingTurn = false
let castFrame:CastFrame|null = null
let castTimer:number|undefined
let lastCast = ''

function publicGame(room:Snapshot|null) {
  return room?.game && 'town' in room.game ? room.game : null
}

function openingUpdates(room:Snapshot|null) {
  const game = publicGame(room)
  return Boolean(room?.player?.startPending || (game?.openingUpdatesPending &&
    game.seats[0]?.id === room?.player?.id))
}

function allowsTurnCast(room:Snapshot|null) {
  return room?.mode === 'turn-cast' || (room?.mode === 'device-turns' && !room.hidePlayerTurns)
}

function sendWatch() {
  if (snapshot?.role === 'player' && allowsTurnCast(snapshot) && socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({type:'cast-watch',enabled:watchingTurn}))
  }
}

function showCast() {
  const room = snapshot
  const watching = allowsTurnCast(room) && (room?.role === 'host' || (watchingTurn && !canPlay(room)))
  castViewer.update(watching && !signal ? castFrame : null,publicGame(room),room?.role === 'host')
  if (room?.role === 'host') syncHostAudio()
}

function syncHostAudio() {
  const room = snapshot
  if (room?.role !== 'host') return
  if (!room.game) {
    sound.use(intro ? introMusic : undefined)
    return
  }
  const frame = !signal && room.game?.phase === 'active' && room.game.active === castFrame?.seat &&
    room.game.week === castFrame.week ? castFrame : null
  const outputEnabled = displayAudio.enabled()
  if (room.mode === 'turn-cast' && room.bulletin) {
    castOutput.sync(undefined,'')
    playTurnBulletin(sound,room.bulletin,outputEnabled)
    return
  }
  const enabled = outputEnabled && !hostNews.alertKey()
  if (!castOutput.sync(frame?.audio,frame ? `${room.code}:${frame.seat}:${frame.week}` : '',revisionTime,enabled)) hostNews.syncAudio()
}

function canCastTurn(room:Snapshot|null) {
  // Opening updates stay private on devices without a shared TV.
  return allowsTurnCast(room) && canPlay(room) && !room?.bulletin &&
    (room?.mode === 'turn-cast' || (!openingUpdates(room) && !board.querySelector('.week-start-panel')))
}

function scheduleCast() {
  if (castTimer !== undefined || !canCastTurn(snapshot) || socket?.readyState !== WebSocket.OPEN || signal) return
  castTimer = window.setTimeout(()=>{
    castTimer = undefined
    const room = snapshot
    if (!room?.game || !canCastTurn(room) || socket?.readyState !== WebSocket.OPEN || signal ||
        (room.mode === 'turn-cast' && isV24() && document.hidden)) return
    if (socket.bufferedAmount > 0) {
      scheduleCast()
      return
    }
    const packet = JSON.stringify({type:'cast-frame',week:room.game.week,revision:room.revision,...captureTurn(board),
      audio:room.mode === 'turn-cast' ? castAudio.capture() : undefined})
    if (packet === lastCast) return
    socket.send(packet)
    lastCast = packet
  },120)
}

new MutationObserver(records=>{
  if (records.some(({target,attributeName})=>!(target instanceof Element &&
    (target.matches('.pawn') && ['style','data-facing','hidden'].includes(attributeName ?? '') || attributeName === 'data-still')))) scheduleCast()
}).observe(board,{subtree:true,childList:true,characterData:true,attributes:true})
for (const event of ['input','change','scroll','cast-picker-change']) board.addEventListener(event,scheduleCast,true)

function clearGreeting() {
  clearTimeout(greetingTimer)
  clearTimeout(talkTimer)
  venue.greeting = null
  venue.speaking = false
}

function dismissVenueFeedback() {
  venue.feedback = undefined
  clearGreeting()
}

function clearOfficeInspection() {
  venue.selection = null
  venue.result = ''
  dismissVenueFeedback()
  const catalog = board.querySelector('.career-catalog')
  if (catalog) catalog.scrollTop = 0
}

function say(message:string) {
  clearGreeting()
  const greetingSeconds = message === dressWarning ? 6 : presentation.preferences.greetingSeconds
  if (greetingSeconds === 0) return
  venue.greeting = message
  venue.speaking = !presentation.reducedMotion
  talkTimer = window.setTimeout(() => {
    venue.speaking = false
    const mouth = board.querySelector<HTMLElement>('.mouth')
    if (mouth) mouth.hidden = true
  },Math.min(3200,greetingSeconds*1000))
  greetingTimer = window.setTimeout(() => {
    board.querySelector('.greeting:not([data-venue-feedback])')?.remove()
    const mouth = board.querySelector<HTMLElement>('.mouth')
    if (mouth) mouth.hidden = true
    clearGreeting()
  },greetingSeconds*1000)
}

function refreshPresentation() {
  if (presentation.reducedMotion) venue.speaking = false
  if (presentation.preferences.greetingSeconds === 0) clearGreeting()
  render()
}

function controllerSeatScope(room:Snapshot|null) {
  return room?.role === 'player' && room.seat !== undefined ? `${room.code}:${room.seat}` : undefined
}

function rememberSeatStake(raw:string) {
  const seat = controllerSeatScope(snapshot)
  const stake = rememberedCasinoStake(raw)
  if (seat && stake) casinoStakes.set(seat,stake)
}

function showVenue(id:string,recenter = true) {
  newspaper = undefined
  if (recenter && small.matches) camera = locationById.get(id)?.district ?? 'city'
  clearGreeting()
  bankOpen = false
  bankDraft = defaultBankDraft()
  pawnPreview = null
  const player = snapshot?.player
  const seat = controllerSeatScope(snapshot)
  venue = {...emptyVenue(),pane:id,category:id === 'uni'
    ? universityEntryCategory(player,universityView.read(seat).category) : venueCategories(id,player)[0] ?? null,
    stageCostume:id === 'bare' ? pickClubStageCostume() : undefined}
  if (id === 'casino' && seat) venue.serviceStake = casinoStakes.get(seat) ?? venue.serviceStake
  const closed = id === 'warehouse' && publicGame(snapshot)?.town.warehouseClosed
  const welcome = workGreeting(player,id) ?? venueEntryQuip(closed ? 'warehouse-closed' : id,closed ? '' : faces[id]?.greeting,player?.services.casino ?? undefined)
  if (welcome) say(welcome)
}

function startTrip(quote:ReviewedTripQuote|null) {
  if (busy || !quote?.affordable) return
  prompt = null
  void transact(async () => {
    const receipt = await playerAction({type:'travel',destination:quote.destination,mode:quote.mode,quoteVersion:quote.version,rideshareTip:quote.rideshareTip})
    if (receipt.rideshareMissed) {
      prompt = {kind:'rideshare-missed',destination:quote.destination,message:receipt.message}
      return
    }
    clearGreeting()
    if (snapshot?.player?.trip) venue = emptyVenue()
    hiringChannel = null
    phone = false
    statsPanel = false
  })
}

function resetPrivate() {
  destinationPanel = false
  travelFocus.reset()
  newspaper = undefined
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  sound.stop()
  clearGreeting()
  venue = emptyVenue()
  prompt = null
  phone = false
  statsPanel = false
  settings = false
  transportPanel = false
  transport = undefined
  transportResult = ''
  hiringChannel = null
  hiringDraft = newHiringDraft()
  hiringResult = ''
  housingPanel = false
  arrearsInput = ''
  housingResult = ''
  recap = false
  deliveryPage = null
  deliveryDraft = newDeliveryDraft()
  deliveryResult = ''
  pawnPreview = null
  bankOpen = false
  bankDraft = defaultBankDraft()
  interruptedTrip = undefined
}

function canManage(room:Snapshot|null) {
  return room?.role === 'host' || room?.manager === true
}

function canPlay(room:Snapshot|null) {
  const {role,game,player,seat} = room ?? {}
  return role === 'player' && game?.phase === 'active' && player?.phase === 'playing' &&
    (game.active === null || game.active === seat)
}

function continuationChoices(room:Snapshot) {
  if (room.game?.phase !== 'continuation') return ''
  if (room.canContinue) {
    const disabled = busy || signal ? 'disabled' : ''
    return `<p>Do you want to keep playing?</p>
      ${action('continue-after-win','Keep playing',`class="primary" ${disabled}`)}
      ${action('stop-after-win','Stop playing',disabled)}`
  }
  return '<p>Waiting for the remaining players to choose.</p>'
}

function update(next:Snapshot) {
  if (snapshot?.code === next.code && snapshot.role === next.role && next.revision < snapshot.revision) return
  if (next.role === 'host' && next.endedByHost && next.game?.phase === 'over') {
    location.replace('/network')
    return
  }
  const previous = snapshot
  if (next.code !== previous?.code || next.role !== previous?.role || (next.gameVersion === '2.4' && next.bulletin) ||
      next.game?.phase !== previous?.game?.phase ||
      next.game?.active !== previous?.game?.active || next.game?.week !== previous?.game?.week) {
    castFrame = null
    lastCast = ''
  }
  if (next.code !== previous?.code) {
    castViewer.clear()
    watchingTurn = false
    hostInfoMinimized = false
    tvControlsOpen = false
    prompt = null
  }
  const player = next.player
  const prior = previous?.player
  revisionTime = next.serverTime - Date.now()
  animationClock.sync(next.serverTime)
  snapshot = next
  setRelease(next.gameVersion ?? '2', next.game && 'town' in next.game ? next.game.town.grid : next.grid)
  if (menuRequested) {
    const normalEntry = new URL(location.href)
    normalEntry.searchParams.delete('menu')
    history.replaceState(null,'',normalEntry)
    menuRequested = false
  }
  code = next.code
  rejected = false
  notice = ''
  approval = false

  if (next.role === 'player') {
    if ((canPlay(previous) && !canPlay(next)) || previous?.game?.week !== next.game?.week) {
      resetPrivate()
      management = false
    }
    if (player && canPlay(next)) {
      if (!canPlay(previous) || !prior || prior.startedWeek !== player.startedWeek) {
        sound.stop()
        camera = presentation.startMap(player.location)
        if (player.settleOnVenueExit && locationById.has(player.location)) showVenue(player.location)
      } else if (prior.trip && !player.trip) {
        if (prior.trip.id !== interruptedTrip && player.location === prior.trip.destination) showVenue(player.location)
        interruptedTrip = undefined
      }
      const trip = player.trip
      if (trip && !trip.hold && (!prior?.trip || trip.id !== prior.trip.id || tripRevision(trip) !== tripRevision(prior.trip)) &&
        needsCityRoute(camera,trip.nodes)) camera = 'city'
    }
  }
  render()
  if (!signal && previous?.code === next.code && previous.role === next.role) {
    const week = previous.game?.week
    const exhausted = next.role === 'player'
      ? next.timeExhaustedWeek === week && previous.timeExhaustedWeek !== week
      : next.mode === 'turn-cast' && displayAudio.enabled() && timeExpiredOnBoard(publicGame(previous),publicGame(next))
    if (exhausted) sound.fx('endturn')
  }
}

function removed(reason:string) {
  sessionEpoch++
  snapshot = null
  setRelease(defaultRelease)
  castFrame = null
  watchingTurn = false
  rejected = true
  signal = ''
  clearTimeout(reconnectTimer)
  resetPrivate()
  management = false
  if (document.hasFocus()) history.replaceState(null,'','/network')
  notice = reason
  render()
}

function connect() {
  if (socket?.readyState === WebSocket.OPEN || socket?.readyState === WebSocket.CONNECTING || !snapshot) return
  const transportUrl = new URL('/live',location.href)
  transportUrl.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const live = new WebSocket(transportUrl)
  socket = live
  live.addEventListener('open',() => {
    if (socket !== live) return
    signal = ''
    lastCast = ''
    sendWatch()
    render()
  })
  live.addEventListener('message',event => {
    if (socket !== live) return
    const packet = JSON.parse(String(event.data)) as Snapshot | CastPacket | {type:'removed'|'replaced'}
    if (packet.type === 'snapshot') update(packet)
    if (packet.type === 'cast') {
      const game = snapshot?.game
      const next = packet.frame
      if (next && (game?.phase !== 'active' || next.seat !== game.active || next.week !== game.week)) return
      castFrame = next ?? (snapshot?.role === 'host' ? heldProjection(castFrame,publicGame(snapshot),snapshot) : null)
      if (snapshot?.role === 'player' && allowsTurnCast(snapshot) && game?.phase === 'active' && !canPlay(snapshot)) {
        renderCastWaiting(snapshot)
      } else showCast()
    }
    if (packet.type === 'removed') removed('You were removed by the host.')
    if (packet.type === 'replaced') removed(snapshot?.role === 'host'
      ? 'Host controls moved to another browser.' : 'This seat was recovered on another device.')
  })
  live.addEventListener('close',() => {
    if (socket !== live || !snapshot) return
    signal = 'Connection lost. Reconnecting…'
    castFrame = null
    render()
    clearTimeout(reconnectTimer)
    reconnectTimer = window.setTimeout(refreshSession,900)
  })
}

async function refreshSession() {
  const room = snapshot
  const epoch = sessionEpoch
  if (!room || refreshingSession === epoch) return
  clearTimeout(reconnectTimer)
  refreshingSession = epoch
  try {
    const {snapshot:next} = await readSession(room.code)
    if (epoch !== sessionEpoch || snapshot?.code !== room.code || !next || next.code !== room.code) return
    if (next.role === 'player' && next.seats.find(seat=>seat.id === next.seat)?.presence !== 'connected') {
      const previous = socket
      socket = undefined
      previous?.close()
    }
    if (signal || next.revision > snapshot.revision) update(next)
  } catch (error) {
    if (epoch === sessionEpoch && error instanceof ApiError && [400,401,403,404,410].includes(error.status)) {
      removed('This connection ended. Enter the room code to recover a dropped seat.')
    }
  } finally {
    if (refreshingSession === epoch) refreshingSession = undefined
    if (epoch === sessionEpoch) connect()
  }
}

window.addEventListener('pageshow',event=>{ if (event.persisted) void refreshSession() })
window.addEventListener('online',()=>{ void refreshSession() })
document.addEventListener('visibilitychange',()=>{
  if (document.visibilityState === 'visible') {
    void refreshSession()
    if (snapshot?.mode === 'turn-cast' && isV24()) {
      lastCast = ''
      scheduleCast()
    }
  }
})

class ApiError extends Error {
  constructor(message:string,readonly status:number) { super(message) }
}
async function request<T>(path:string, body?:unknown):Promise<T> {
  const response = await fetch(path,body === undefined ? {} : {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(payload.error ?? 'Could not connect to the room server.',response.status)
  return payload as T
}

async function readSession(expectedCode?:string) {
  try {
    return await request<Reply>('/api/session')
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error
    return request<Reply>('/api/session/resume',{code:expectedCode})
  }
}

async function transact(task:() => Promise<void>) {
  if (busy) return
  const epoch = sessionEpoch
  busy = true
  notice = ''
  try {
    await task()
  } catch (error) {
    if (epoch === sessionEpoch) notice = error instanceof Error ? error.message : 'The request failed.'
  } finally {
    busy = false
    render()
  }
}

async function host(path:string, body:unknown) {
  const epoch = sessionEpoch
  const reply = await request<Reply>(path,body)
  if (epoch !== sessionEpoch) return
  if (reply.recoverySecret) recoverySecret = reply.recoverySecret
  if (reply.snapshot) {
    update(reply.snapshot)
    connect()
  }
}

function followApproval() {
  clearTimeout(approvalTimer)
  approvalTimer = window.setTimeout(async () => {
    if (!approval) return
    try {
      const reply = await request<Reply>('/api/recovery')
      if (reply.snapshot) {
        update(reply.snapshot)
        connect()
        return
      }
    } catch (error) {
      if (error instanceof ApiError && error.status !== 503) {
        approval = false
        admission = null
        chosenSeat = null
        screen = 'home'
        notice = error.message
        render()
        return
      }
    }
    followApproval()
  },850)
}

const unavailablePortrait = 'That portrait has become unavailable. Choose another portrait.'

function watchAdmission() {
  clearTimeout(admissionTimer)
  if (snapshot || screen !== 'join' || !admission || admission.ended || approval || rejected) return
  admissionTimer = window.setTimeout(async () => {
    const previous = admission
    try {
      if (snapshot || screen !== 'join' || !previous || busy || approval || rejected || document.hidden) return
      const next = await request<Admission>('/api/admission',{code:previous.code})
      if (snapshot || screen !== 'join' || admission !== previous || busy || approval || rejected) return
      const canJoin = next.open && next.openSeats > 0
      const couldJoin = previous.open && previous.openSeats > 0
      const seatsChanged = JSON.stringify(next.dropped) !== JSON.stringify(previous.dropped)
      admission = next
      if (chosenSeat !== null && !next.dropped.some(seat=>seat.id === chosenSeat)) chosenSeat = null
      if (couldJoin !== canJoin || (!canJoin && (seatsChanged || previous.open !== next.open || previous.ended !== next.ended))) {
        render()
        return
      }
      if (seatsChanged) {
        board.querySelector('[data-dropped-seats]')!.innerHTML = droppedSeatPicker(next.dropped)
      }
      const form = board.querySelector<HTMLFormElement>('form[data-form="join"]')
      const picker = form?.querySelector<HTMLSelectElement>('select[name="portrait"]')
      if (!form || !picker || !next.portraits) return
      const taken = new Set(next.portraits.taken)
      for (const option of picker.options) option.disabled = taken.has(option.value)
      const status = form.querySelector<HTMLElement>('[data-portrait-status]')!
      const message = taken.has(picker.value) && notice !== unavailablePortrait ? unavailablePortrait : ''
      if (status.textContent !== message) status.textContent = message
      if (!picker.value && next.portraits.automatic !== previous.portraits?.automatic) {
        const portrait = next.portraits.automatic
        const preview = form.querySelector('.portrait-picker img')
        if (preview) preview.outerHTML = portraitImage(portrait,'setup',portraitName(portrait))
      }
    } catch {
      // Joining and rejoining still check the current roster when a refresh fails.
    } finally {
      watchAdmission()
    }
  },5000)
}

function seatForm(kind:'join'|'create-turn-based'|'create-device-turns', fallback:string) {
  const portrait = joinPortrait || fallback
  const taken = new Set(kind === 'join' ? admission?.portraits?.taken : [])
  return `<form data-form="${kind}">
    <label>Player name <input name="name" maxlength="24" value="${escape(joinName)}" required autocomplete="off"></label>
    <div class="portrait-picker"><span class="portrait-preview">${portraitImage(portrait,'setup',portraitName(portrait))}</span>
      <select name="portrait" aria-label="Player portrait"><option value="">Automatic</option>${portraitOptions(joinPortrait,taken)}</select></div>
    ${kind === 'join' ? `<p class="room-notice" data-portrait-status role="status">${taken.has(joinPortrait) && notice !== unavailablePortrait ? unavailablePortrait : ''}</p>` : ''}
    ${targetControls('target',joinTargets)}
    ${kind === 'create-device-turns' ? `${capacityPicker(2)}
      <label class="food-setting"><input type="checkbox" name="hide-player-turns"${hidePlayerTurns ? ' checked' : ''}> Hide player turns</label>
      <p>When enabled, waiting players can only see whose turn it is.</p>` : ''}
    ${kind !== 'join' ? startingRules(opening)+advancedFoodControl(advancedFood)+transportSettings(setupTransport)+learningControls(learningOptions) : ''}
    <div class="setup-buttons"><button class="primary" type="submit">${kind === 'join' ? 'Join room' : 'Create room'}</button>${kind === 'join' ? '' : action('intro-music','Play intro music')}</div>
    </form>`
}

function capacityPicker(minimum:number) {
  return `<label>Player capacity <select name="capacity">${[1,2,3,4,5,6].filter(n=>n >= minimum).map(n =>
    `<option ${n === hostCapacity ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`
}

function droppedSeatPicker(seats:Admission['dropped']) {
  if (!seats.length) return ''
  return `<section aria-label="Select a dropped seat">
      <h3>Select a dropped seat</h3><div class="seat-picker">${seats.map(({id,name}) =>
        action('pick:'+id,`Seat ${id} · ${escape(name)}`,`aria-pressed="${chosenSeat === id}"`)).join('')}</div>
      ${chosenSeat !== null ? action('rejoin',`Rejoin Seat ${chosenSeat}`,'class="primary"') : ''}
      </section>`
}

function roomAdmission() {
  if (!admission) return ''
  const joinable = admission.open && admission.openSeats > 0
  const title = joinable ? 'Join room ' : 'Rejoin room '
  const nextPortrait = admission.portraits?.automatic ?? portraitForSeat(admission.capacity-admission.openSeats+1)
  const status = admission.ended ? 'This game has ended.' : admission.open ? 'This lobby is full.' : 'No dropped seats are available.'
  const details = joinable ? seatForm('join',nextPortrait) : admission.dropped.length ? '' : `<p role="status">${status}</p>`
  const style = admission.mode === 'turn-based' ? '<p>Two players take turns in separate browsers.</p>' :
    admission.mode === 'turn-cast' ? '<p>Players take turns. During your turn, the TV and anyone watching can see your game screen, including cash and inventory.</p>' :
    admission.mode === 'device-turns' ? (admission.hidePlayerTurns ? '<p>Players take turns. Waiting devices only show whose turn it is.</p>' :
      '<p>Players take turns. Anyone who chooses to watch can see the active game screen, including cash and inventory.</p>') :
    '<p>Players act at the same time. The host has a separate map screen.</p>'
  return heading(title+escape(code),'home','Close room lookup')+`<p>Game version V${escape(admission.gameVersion ?? '2')}</p>`+style+`<section data-dropped-seats>${droppedSeatPicker(admission.dropped)}</section>`+details
}

function entryView() {
  const status = notice ? `<p class="room-notice" role="status">${escape(notice)}</p>` : ''
  const turnCastSetup = screen === 'host-turn-cast'
  const hostSetup = !rejected && !approval && (screen === 'host' || turnCastSetup)
  let content = `${heading('Play across browsers','local','Return to play menu')}
    <form data-form="find"><label>Join with a room code <input aria-label="Room code" name="code" value="${escape(code)}" maxlength="12" required autocomplete="off" autocapitalize="characters"></label><button type="submit" class="primary">Find room</button></form>
    <div class="play-choices" role="group" aria-label="Start a new room">
      <div>${action('devices','Take Turns with Different Devices')}<p>Take turns from your own devices, with or without a TV.</p></div>
      <div>${action('host','Play at the same time')}<p>You host the map on a separate screen. Each player joins from their own browser.</p></div>
    </div>
    <div class="room-entry-actions">${menuRequested ? action('resume-room','Resume room') : ''}${action('recover','Recover a host')}${action('host-turn-based','Take turns on two browsers')}</div>`
  if (rejected) content = `${heading('Room disconnected','local','Return to local game')}${action('home','Find a room')}`
  else if (approval) content = `${heading('Waiting for host approval','cancel-recovery','Cancel recovery')}<p>Ask the host to approve your request in person.</p>`
  else if (screen === 'devices') content = `${heading('Take Turns with Different Devices','home','Back to room menu')}
    <div class="play-choices" role="group" aria-label="Choose a display">
      <div>${action('host-turn-cast','With a TV')}<p>The TV shows the active turn. Each player uses their own device.</p></div>
      <div>${action('host-device-turns','Without a TV')}<p>You play first. Players can watch on their own device if turns are visible.</p></div>
    </div>`
  else if (hostSetup) content = `${heading(turnCastSetup ? 'Take turns with a TV' : 'Play at the same time',turnCastSetup ? 'devices' : 'home','Back to room menu')}
    <div class="host-setup-primary"><button type="submit" form="host-room-setup" class="primary">Create room</button></div>
    <div class="host-setup-settings" role="region" aria-label="Room settings" tabindex="0">
      <p>${turnCastSetup ? 'Share the room code with two or more players. The TV shows the active game screen, including cash and inventory.' :
        'This browser shows the host map. Each player joins from their own browser and plays at the same time.'}</p>
      <form id="host-room-setup" data-form="create">
        ${capacityPicker(turnCastSetup ? 2 : 1)}
        ${startingRules(opening)}
        ${advancedFoodControl(advancedFood)}
        ${learningControls(learningOptions)}
        ${transportSettings(setupTransport)}
        <div class="setup-buttons">${action('intro-music','Play intro music')}</div>
      </form>
    </div>
    <div class="host-setup-scroll" role="group" aria-label="Scroll room settings" hidden>
      ${action('host-settings-up','Scroll up')}
      ${action('host-settings-down','Scroll down')}
    </div>`
  else if (screen === 'host-turn-based') content = `${heading('Take turns on two browsers','home','Back to room menu')}
    <p>You play first. Share the room code with one other player. End Week passes control to the other browser.</p>${seatForm('create-turn-based',portraitForSeat(1))}`
  else if (screen === 'host-device-turns') content = `${heading('Take turns without a TV','devices','Back to display options')}
    <p>You play first. Share the room code with the other players. End Week passes control to the next device.</p>${seatForm('create-device-turns',portraitForSeat(1))}`
  else if (screen === 'recover') content = `${heading('Recover a host','home','Close host recovery')}
    <form data-form="recover"><label>Room code <input name="code" required maxlength="12" autocomplete="off"></label>
    <label>Recovery secret <input type="password" name="secret" required autocomplete="off"></label><button type="submit" class="primary">Recover host</button></form>`
  else if (screen === 'join') content = roomAdmission()
  return `<section class="overlay room-entry${hostSetup ? ' host-setup' : ''}">${content}${status}</section>`
}

function sizeHostSetup(scrollTop?:number) {
  const settings = board.querySelector<HTMLElement>('.host-setup-settings')
  const controls = board.querySelector<HTMLElement>('.host-setup-scroll')
  if (!settings || !controls) return
  const previousScroll = scrollTop ?? settings.scrollTop
  controls.hidden = true
  controls.hidden = settings.scrollHeight <= settings.clientHeight + 1
  settings.scrollTop = previousScroll
}

function blockedControls(room:Snapshot) {
  return (room.blocked ?? []).map(seat=>action('unblock:'+seat.id,'Allow '+escape(seat.name)+' to rejoin')).join('')
}

function exitControl(room:Snapshot) {
  return room.game && room.game.phase !== 'over' ? action('leave-game','Leave Game') : action('room-menu','Room menu')
}

function turnStatus(seat:Seat) {
  return seat.presence === 'dropped' ? 'Waiting for '+escape(seat.name)+' to rejoin.' : escape(seat.name)+' is playing their turn.'
}

function kickoff() {
  const game = snapshot?.game
  if (!game || game.phase === 'over') return ''
  if (prompt?.kind !== 'kick') return ''
  return `<section class="overlay confirm room-kick" role="dialog" aria-label="Kick player">
    ${heading('Kick player','cancel','Close kick confirmation')}
    <div class="review-content"><p>Remove ${escape(prompt.name)} (Seat ${prompt.seat}) from Week ${prompt.week}?</p>
    <p>This permanently resets their job, money, belongings and progress. If allowed back, they start fresh on a future turn.</p>
    <fieldset><legend>Prevent player from rejoining?</legend><label><input type="radio" name="block" value="yes"${prompt.block ? " checked" : ""}> Yes</label><label><input type="radio" name="block" value="no"${prompt.block ? "" : " checked"}> No</label></fieldset>
    <footer>${action('cancel','Cancel')}${action('confirm-kick','Confirm kick','class="primary"')}</footer></div>
  </section>`
}

function endGameReview(room:Snapshot) {
  if (prompt?.kind !== 'end-game' || !room.game || room.game.phase === 'over') return ''
  return `<section class="overlay confirm room-kick" role="dialog" aria-modal="true" aria-label="End game">
    ${heading('End game','cancel','Close end game confirmation')}
    <div class="review-content"><p>End the game in room ${escape(room.code)} for everyone? No winner will be declared.</p>
    <footer>${action('cancel','Cancel')}${action('confirm-end-game','End game for everyone','class="primary"')}</footer></div>
  </section>`
}

function recoveryDownload() {
  return recoverySecret ? action('download','Download host recovery secret') : ''
}

function hostView(room:Snapshot) {
  const game = publicGame(room)
  const winner = room.seats.filter(seat => game?.winners.includes(seat.id)).map(seat => escape(seat.name)).join(' and ')
  const started = Boolean(game)
  const ended = game?.phase === 'over'
  const active = room.mode === 'turn-cast' && game?.phase === 'active' ? room.seats.find(seat=>seat.id === game.active) : undefined
  const ready = room.seats.length >= (room.mode === 'turn-cast' ? 2 : 1)
  const seatCards = room.seats.map(seat => {
    const current = game?.seats.find(entry => entry.id === seat.id)
    const position = publicVenueLabel(current,game?.phase)
    return `<li data-seat="${seat.id}" style="--pawn:${seatColor(seat.id)}"><div class="roster-player">${portraitImage(seat.portrait,'roster')}<div><strong><span class="public-seat-number">Seat ${seat.id}</span> · ${escape(seat.name)}</strong>
      ${publicSeatStatusMarkup(current,seat.presence)}${position ? `<span id="public-location-${seat.id}" data-public-location>${escape(position)}</span>` : ''}${publicTravelMarkup(current)}</div></div>
      ${!started || ended || seat.presence === 'removed' ? '' : action('kick:'+seat.id,'Kick player',`aria-label="Kick player ${escape(seat.name)}"${position ? ` aria-describedby="public-location-${seat.id}"` : ''}`)}</li>`
  })
  const hidden = hostInfoMinimized ? ' hidden' : ''
  const status = room.endedByHost ? 'Game ended by host'
    : game?.phase === 'continuation' ? `${winner} won. Waiting for the remaining players to choose.`
    : ended ? (winner ? winner + ' won' : 'Room closed') : publicWeekLabel(game)
  const join = started ? '' : action('start','Start game',ready ? 'class="primary"' : 'disabled')
  const tv = ended ? '' : tvRoom === room.code
    ? `<a class="tv-launch" href="/display"${returningFromTV ? '' : ' target="fastlane-tv" rel="noopener"'}>Open TV display</a>`
    : action('enable-tv','Enable TV display')
  if (room.mode === 'turn-cast') {
    const open = tvControlsOpen
    const activeLocation = active && publicVenueLabel(game?.seats.find(seat => seat.id === active.id),game?.phase)
    return `<div class="host-info cast-host-info"><section class="room-banner" aria-label="TV room status">
      <h1>Room <strong>${escape(room.code)}</strong></h1>
      <p class="tv-week">${status} · ${room.seats.length}/${room.capacity} players</p>
      ${active ? `<p class="tv-active-turn">${turnStatus(active)}</p>` : ''}
      ${activeLocation ? `<p class="tv-active-location">${escape(activeLocation)}</p>` : ''}
      ${join}${!started ? tv : ''}${ended ? '<a class="tv-launch" href="/network">New game</a>' : ''}
    </section><div class="tv-footer-actions">
      ${action('toggle-host-info','<span aria-hidden="true">⚙</span>',`class="tv-controls-icon" aria-label="TV controls" title="TV controls" aria-expanded="${open}" aria-controls="host-info-controls"`)}
    </div><section class="tv-room-panel" id="host-info-controls" aria-label="TV controls"${open ? '' : ' hidden'}>
      ${tvPanelContent(`<section class="room-roster" aria-label="Room roster"><h2>Players</h2><ul>${seatCards.join('')}</ul>${rejoinControls(room.pending ?? [])}${blockedControls(room)}</section>
      ${publicClosureMarkup(game)}${hostNews.summary()}
      <div class="tv-room-controls">
        ${action('enable-tv-audio','Enable TV audio')}${sound.musicControl()}${sound.soundControl()}${awake.markup()}${started ? tv : ''}
        ${started && !ended ? action('end-game','End game') : ''}${recoveryDownload()}${ended ? '' : action('room-menu','Room menu')}
      </div>`)}
    </section></div>${newspaperView(room.bulletin,'projection')}${kickoff()}${endGameReview(room)}`
  }
  return `<div class="host-info"><section class="room-banner" aria-label="Host room controls"><h1>Room <strong>${escape(room.code)}</strong></h1>
    ${action('toggle-host-info',hostInfoMinimized ? 'Show host info' : 'Minimize host info',`aria-expanded="${!hostInfoMinimized}" aria-controls="host-info-details host-info-controls"`)}
    ${started && !ended ? action('end-game','End game') : ''}
    ${ended ? '<a class="tv-launch" href="/network">New game</a>' : ''}
    ${active ? `<p role="status">${turnStatus(active)}</p>` : ''}
    <div class="tv-room-controls" id="host-info-controls"${hidden}>
    <p>${status} · ${room.seats.length}/${room.capacity} players</p>
    ${publicClosureMarkup(game)}
    ${sound.musicControl()}${sound.soundControl()}${awake.markup()}
    ${join}
    ${recoveryDownload()}
    ${tv}
    ${ended ? '' : action('room-menu','Room menu')}
    </div></section><div id="host-info-details"${hidden}>
    <section class="room-roster" aria-label="Room roster"><h2>Players</h2><ul>${seatCards.join('')}</ul>
    ${rejoinControls(room.pending ?? [])}${blockedControls(room)}
    </section>
    ${hostNews.summary()}</div></div>${hostNews.alert()}
    ${kickoff()}${endGameReview(room)}`
}

function turnRoster(room:Snapshot, kick = false) {
  return `<ul class="turn-roster">${room.seats.map(seat => `<li data-seat="${seat.id}">
    <div class="roster-player">${portraitImage(seat.portrait,'roster')}<div><strong>Seat ${seat.id} · ${escape(seat.name)}</strong>
    <span>${escape(seat.presence)}${room.game?.phase === 'active' && room.game.active === seat.id ? ' · Taking their turn' : ''}</span></div></div>
    ${kick && seat.id !== room.seat && seat.presence !== 'removed' ? action('kick:'+seat.id,'Kick player',`aria-label="Kick player ${escape(seat.name)}"`) : ''}</li>`).join('')}</ul>`
}

function turnManagement(room:Snapshot) {
  if (!room.manager || !management) return ''
  if (prompt?.kind === 'kick') return kickoff()
  return `<section class="overlay turn-management" role="dialog" aria-label="Room controls">
    ${heading('Room controls','close-management','Close room controls')}
    <div class="turn-management-content"><p>Room ${escape(room.code)}</p>${turnRoster(room,room.game?.phase !== 'over')}
    ${rejoinControls(room.pending ?? [])}${blockedControls(room)}${recoveryDownload()}${exitControl(room)}</div></section>`
}

function localMapControls() {
  return `<label class="camera">Map <select aria-label="Map view"${busy ? ' disabled' : ''}><option value="city">City Map</option>${districts.map(({id,name}) =>
    `<option value="${id}" ${camera === id ? 'selected' : ''}>${escape(name)}</option>`).join('')}</select></label>`
}

function review(player:Player) {
  if (player.trip?.hold) return redirectReview(player.trip)
  if (prompt?.kind === 'rideshare-missed') return missedRideshare(prompt.message,'cancel',Boolean(player.minutes))
  if (prompt?.kind === 'delivery') return deliveryConfirmation(prompt.review,'cancel')
  if (prompt?.kind === 'pawn') return pawnConfirmation(prompt.review,'cancel')
  if (prompt?.kind === 'bank') return bankConfirmation(prompt.review,'cancel')
  if (prompt?.kind === 'housing') return housingConfirmation(prompt.review,'cancel')
  if (prompt?.kind === 'travel') {
    const destination = locationById.get(prompt.destination)!
    const travelMode = selectedTravelMode(player,transport)
    const {quote,fallback} = reviewedTrip(player,publicGame(snapshot)!.town,prompt.destination,travelMode,prompt.tip)
    return `<section class="overlay confirm private" role="dialog" aria-modal="true" aria-label="Travel review">
      ${heading('Travel to '+escape(destination.name),'cancel','Close travel review')}
      <div class="review-content">${travelOptions(player,travelMode,'transport')}${rideshareTipOptions(quote?.rideshareTip)}${localMapControls()}
      ${fallback ? `<p>Chauffeur unavailable. This trip uses ${fallback}.</p>` : ''}
      ${quote ? `<p>Travel time <strong>${weeklyTime(quote.minutes)}</strong> · Fare <strong>${money(quote.fare)}</strong></p>` : '<p>No route is available.</p>'}
      ${quote && !quote.arrives ? '<p>The week ends before you arrive.</p>' : ''}
      ${quote && !quote.affordable ? '<p>You cannot afford this fare.</p>' : ''}
      <footer>${action('cancel','Cancel')}${action('confirm-travel','Confirm trip',quote?.affordable ? 'class="primary"' : 'disabled')}</footer></div></section>`
  }
  if (prompt?.kind === 'buy') return purchaseConfirmation(prompt,'cancel')
  if (prompt?.kind === 'transport') return transportConfirmation(prompt.review,'cancel')
  if (prompt?.kind === 'hiring') return hiringConfirmation(prompt.review,'cancel')
  if (player.trip) return `<aside class="overlay transit private" role="status">${playerTravelCam(player,presentation.reducedMotion)}<div>Traveling to ${escape(locationById.get(player.trip.destination)!.name)}</div>
    ${action('interrupt','Interrupt trip')}</aside>`
  return ''
}

function recapView(player:Player) {
  if (deliveryPage) return deliveryPanel(player,deliveryPage,deliveryDraft,deliveryResult,presentation.preferences,
    deliveryPage === 'computer-prime' && venue.homeComputerOpen ? homeComputerNavigation('delivery',player) : '')
  if (!recap && !phone && !settings && !housingPanel && !transportPanel) return ''
  const history = player.recap
  const title = destinationPanel ? 'Go to' : recap ? 'Previous Week Recap' : settings ? 'Game Settings' : housingPanel ? 'Housing' : transportPanel ? 'Travel' : statsPanel ? 'Current Stats' : 'Phone'
  const contents = destinationPanel ? destinations(player,destinationCategory,'close-phone') : settings ? `${presentation.settingsMarkup(sound.controls(),autoEatControl(player),presentation.preferences.debug ? diagnosticsView(player) : '')}
    ${action('close-phone','Back to Phone')}`
    : housingPanel ? `${housingPhone(player,arrearsInput,housingResult)}${action('close-phone','Back to Phone')}`
    : transportPanel ? `${travelPhone(player,transportResult,busy)}${action('close-phone','Back to Phone')}` : recap ? weeklyRecapBody(history)
    : statsPanel ? `${phoneScores(player,presentation.preferences.showStatInfo)}${action('close-phone','Back to Phone')}`
    : `${action('go-to','Go to')}${action('settings','Game Settings')}${action('phone-stats','Current Stats')}${action('housing','Housing')}${action('travel-phone','Travel')}${action('recap','Previous Week Recap')}${phoneAppLinks(player)}${player.hiring.access.phone ? hiringLink('phone') : ''}${phoneJobAlerts(player)}${action('leave-game','Leave Game')}`
  return `<section class="overlay phone private${recap ? ' weekly-recap' : statsPanel && title === 'Current Stats' ? ' current-stats' : ''}" role="dialog" aria-label="${title}">${heading(title,'close-phone','Close '+title)}<div class="phone-content">${contents}</div></section>`
}

function displayedCash(player:Player) {
  const stage = venue.casinoResult
  return venue.casinoPendingCash ?? (stage && casinoStageRevealing(stage,presentation.reducedMotion) ? stage.previousCash : player.cash)
}

function controllerMapControls(player:Player,town:BoardView['town'],week:number) {
  const disabled = Boolean(prompt || player.trip || phone || deliveryPage || hiringChannel || busy || signal || management)
  const travelDisabled = Boolean(prompt || player.trip?.hold || phone || deliveryPage || hiringChannel || busy || signal || management || newspaper)
  return mapControls(player,town,Date.now()+revisionTime,{map:camera,week,cash:displayedCash(player),
    camera:prompt?.kind === 'travel' ? undefined : localMapControls(),
    showHealth:presentation.preferences.showStateValues,
    settleOnVenueExit:Boolean(venue.pane && player.settleOnVenueExit),
    travelDisabled,phoneDisabled:disabled,cityDisabled:travelDisabled,endDisabled:disabled || Boolean(newspaper)})
}

function controllerView(room:Snapshot,clocks:string,updates:string,compactPhone?:string) {
  const {player} = room
  const game = publicGame(room)
  const seat = room.seats.find(entry => entry.id === room.seat)
  const turns = room.mode === 'turn-based' || room.mode === 'turn-cast' || room.mode === 'device-turns'
  const managerButton = room.manager && game ? action('management','Room controls',prompt || phone ? 'disabled' : '') : ''
  if (!game || !player || !canPlay(room)) {
    const winner = room.seats.filter(player => game?.winners.includes(player.id)).map(player => escape(player.name)).join(' and ')
    const creatorInLobby = room.manager && !game
    const active = turns && game?.phase === 'active' ? room.seats.find(entry => entry.id === game.active) : undefined
    const canStart = room.seats.length >= 2
    const summary = !game ? creatorInLobby ? canStart ? 'Ready to start' : 'Waiting for another player' : 'Waiting for host to start'
      : game.phase === 'over' ? (room.endedByHost ? 'Game ended by host' : winner ? winner + ' won' : 'Room closed')
      : game.phase === 'continuation' ? winner + ' won'
      : room.retired ? 'Your game is complete'
      : game.phase === 'briefing' ? `Week ${game.week} briefing`
      : turns ? active ? active.presence === 'dropped' ? turnStatus(active) : 'Waiting for '+escape(active.name) : 'Waiting for your turn'
      : 'Waiting for other players'
    return `<section class="overlay gate" aria-label="Player waiting area"><p>Room ${escape(room.code)} · Seat ${room.seat}</p>
      <h2 data-waiting-summary tabindex="-1">${summary}</h2>${turns && game?.phase === 'active' ? `<p>Week ${game.week}</p>` : ''}
      ${continuationChoices(room)}
      ${!turns && game?.phase === 'active' && player?.phase === 'finished' && seat?.presence === 'connected' && !signal
        ? '<p>You’re connected. Your week is complete.</p>' : ''}
      ${turns && !game ? turnRoster(room) : `<p>${escape(seat?.name ?? '')}</p>`}
      ${creatorInLobby ? `${canStart ? '' : '<p>Share the room code. Players can select Find room in their browser.</p>'}${action('start','Start game',canStart ? 'class="primary"' : 'disabled')}${recoveryDownload()}${rejoinControls(room.pending ?? [])}${blockedControls(room)}` : managerButton}
      ${exitControl(room)}
      ${player?.recap ? action('recap','Previous Week Recap') : ''}
      </section>${player ? recapView(player) : ''}${turnManagement(room)}`
  }
  if (room.bulletin) return newspaperView(room.bulletin,'player')
  if (updates) return weekStartView(game.week,updates,player.name)
  const cash = displayedCash(player)
  return `<header class="hud private" aria-label="Player controls">
    <div class="who">${portraitImage(player.portrait,'hud','',player.trip ? undefined : player.clubOutfit)}<span>Week ${game.week}</span><strong>${escape(player.name)}</strong>${turns ? '<span class="your-turn" role="status" tabindex="-1">Your turn</span>' : ''}${sound.toggleControls()}</div>
    <div class="stats"><span>Cash <strong>${money(cash)}</strong></span><span>${isV21() ? 'Time left' : 'Hours'} <strong data-hud-time>${escape(hudDuration(player.minutes))}</strong></span><span>Meals this week <strong>${player.ledger.meals.length}/${player.retail.mealsRequired}</strong></span>${presentation.preferences.showStateValues ? hudVitals(player) : ''}${presentation.preferences.showStatInfo ? hudAdvancement(player) : ''}</div>
    <div class="shortcuts">${action('recenter','Recenter')}${compactPhone ? `<span class="map-hud-phone">${compactPhone}</span>` : ''}${managerButton}</div></header>${clocks}
    ${venueView(player,{...venue,
      purchase:venue.pane && isRetailSubview(venue.pane,venue.category,bankOpen) ? venue.retail.receipt : venue.purchase,
      purchasedPreview:venue.retail.purchasedPreview,retailResult:venue.retail.outcome,retailError:venue.retail.error,
      showEducationTree:universityView.read(controllerSeatScope(room)).showTree,showActionTimes:presentation.preferences.showActionTimes,
      showJobRequirements:presentation.preferences.showJobRequirements,showJobDescriptions:presentation.preferences.showJobDescriptions,
      showStatInfo:presentation.preferences.showStatInfo,showComprehensiveInfo:presentation.preferences.showComprehensiveInfo,
      bankOpen,bankDraft,bankTickerPaused,arrearsInput,housingResult,pawnPreview,warehouseClosed:game.town.warehouseClosed,stageReducedMotion:presentation.reducedMotion,
      homeScene:{...venue.homeScene,campOccupied:game.town.parkOccupied}})}
    ${hiringChannel ? hiringPanel(player,hiringChannel,hiringDraft,hiringResult,presentation.preferences,
      hiringChannel === 'computer' && venue.homeComputerOpen ? homeComputerNavigation('online',player) : '') : recapView(player)}${review(player)}${turnManagement(room)}${newspaperView(newspaper)}`
}

function renderCastWaiting(room:Snapshot) {
  const game = room.game
  const active = game?.phase === 'active' ? room.seats.find(seat=>seat.id === game.active) : undefined
  const winners = room.seats.filter(seat=>game?.winners.includes(seat.id)).map(seat=>escape(seat.name)).join(' and ')
  const summary = game?.phase === 'over' ? (winners ? winners+' won' : 'Room closed')
    : game?.phase === 'continuation' ? winners+' won' : room.retired ? 'Your game is complete'
    : game?.phase === 'briefing' ? `Week ${game.week} briefing` :
    active ? `${turnStatus(active)}` : 'Waiting for your turn'
  const canWatch = allowsTurnCast(room) && game?.phase === 'active'
  const watch = canWatch ? action('watch-turn',watchingTurn ? 'Stop watching' : 'Watch turn',`aria-pressed="${watchingTurn}"`) : ''
  const manage = room.manager && game?.phase !== 'over' ? action('management','Room controls') : ''
  const content = (canWatch && watchingTurn && castFrame && !signal
    ? `<div class="cast-watch-controls"><p role="status">${summary}</p>${watch}${manage}</div>`
    : `<section class="overlay gate" aria-label="Player waiting area"><h2 data-waiting-summary tabindex="-1">${summary}</h2>
      ${continuationChoices(room)}${watch}${manage}${exitControl(room)}${signal || notice ? `<p role="status">${escape(signal || notice)}</p>` : ''}</section>`) + turnManagement(room)
  let overlay = board.querySelector<HTMLElement>(':scope > .cast-waiting')
  if (!overlay) {
    board.innerHTML = '<div class="cast-waiting"></div>'
    overlay = board.querySelector<HTMLElement>('.cast-waiting')!
  }
  if (overlay.dataset.content !== content) {
    const focus = document.activeElement
    const activeAction = focus instanceof HTMLElement && overlay.contains(focus) ? focus.dataset.action : undefined
    const prior = overlay.querySelector('[data-waiting-summary]')?.textContent
    overlay.dataset.content = content
    overlay.innerHTML = content
    const action = activeAction && overlay.querySelector<HTMLElement>(`[data-action="${CSS.escape(activeAction)}"]`)
    if (action) action.focus({preventScroll:true})
    else {
      const waiting = overlay.querySelector<HTMLElement>('[data-waiting-summary]')
      if (waiting && waiting.textContent !== prior) waiting.focus({preventScroll:true})
    }
  }
  board.classList.toggle('cast-watching',canWatch && watchingTurn)
  showCast()
}

let openingAttempt = ''

function render() {
  board.classList.toggle('cast-host',snapshot?.mode === 'turn-cast' && snapshot.role === 'host')
  sound.profile(snapshot?.mode === 'turn-cast' && snapshot.role === 'player' ? 'tv-controller' : 'default')
  displayAudio.room(snapshot?.mode === 'turn-cast' && snapshot.role === 'host' && snapshot.game?.phase !== 'over' ? snapshot.code : undefined)
  const waitingCast = snapshot?.role === 'player' && snapshot.game && !canPlay(snapshot) &&
    ((snapshot.mode === 'device-turns' && snapshot.hidePlayerTurns) || (allowsTurnCast(snapshot) && snapshot.game.phase === 'active'))
  if (waitingCast && snapshot) {
    cancelAnimationFrame(frame)
    sound.use()
    renderCastWaiting(snapshot)
    return
  }
  board.classList.remove('cast-watching')
  travelFocus.capture()
  const restoreTravelControlFocus = preserveTravelControlFocus(board)
  const restoreVenueFeedbackFocus = preserveVenueFeedbackFocus(board,venue.feedback)
  const restoreMapShortcutFocus = preserveMapShortcutFocus(board)
  const restoreDeskFocus = preserveDeskFocus(board)
  const previousPhoneMenu = Boolean(board.querySelector('.phone[aria-label="Phone"]'))
  const view = publicGame(snapshot) ?? undefined
  const host = snapshot?.role === 'host'
  if (view) preloadTravelHeads(view.seats.map(seat=>seat.portrait))
  awake.update(host && view?.phase !== 'over')
  hostNews.update(host && snapshot?.mode !== 'turn-cast' ? snapshot?.code : undefined,view)
  const playing = canPlay(snapshot)
  const playerBulletin = playing ? snapshot?.bulletin : undefined
  const map = host ? 'city' : camera
  const contentScroll = board.querySelector('.venue-content')?.scrollTop ?? 0
  const hostSetupScroll = board.querySelector('.host-setup-settings')?.scrollTop ?? 0
  const catalogScroll = board.querySelector('.career-catalog')?.scrollTop ?? 0
  const hiringScroll = board.querySelector('.hiring-catalog')?.scrollTop ?? 0
  const deliveryScroll = board.querySelector('.delivery-catalog')?.scrollTop ?? 0
  const hadWeekStart = Boolean(board.querySelector('.week-start-panel'))
  const previousWait = board.querySelector('[data-waiting-summary]')?.textContent
  const hadTurn = Boolean(board.querySelector('.your-turn'))
  const startScroll = board.querySelector(weeklyNoticePage)?.scrollTop ?? 0
  const reading = Boolean(board.querySelector('.newspaper-reader'))
  const recapScroll = board.querySelector('.weekly-recap .phone-content')?.scrollTop ?? 0
  const restoreSettingsSearch = preserveSettingsSearch(board)
  const oldRedirect = Boolean(board.querySelector('[aria-label="Review redirect"]'))
  const tvControlsShown = board.classList.contains('cast-host')
  const hostInfoScroll = tvControlsShown ? panelScroll.top() : board.querySelector('.host-info')?.scrollTop ?? 0
  const focused = document.activeElement instanceof HTMLElement && board.contains(document.activeElement) ? document.activeElement : null
  const focusedHostSetting = host && focused instanceof HTMLInputElement && focused.closest('.tv-room-panel') ? focused : null
  const activeAction = venueCatalogRow(focused) || focused?.dataset.mapIcon ? undefined : focused?.dataset.action
  const activeName = focused instanceof HTMLInputElement ? focused.name : ''
  const activeValue = focused instanceof HTMLInputElement ? focused.value : ''
  const privatePlayer = snapshot?.player
  const updates = playing && privatePlayer && !playerBulletin
    ? playerNotices(privatePlayer,presentation.reducedMotion,presentation.preferences.showComprehensiveInfo) : ''
  const pendingKey = playing && view && privatePlayer && !updates && !playerBulletin && openingUpdates(snapshot)
    ? [sessionEpoch,snapshot?.code,privatePlayer.id,view.week].join(':') : ''
  const retry = pendingKey && openingAttempt === pendingKey && !busy && !signal
  const opening = updates || (pendingKey ? openingStatus(retry ? notice || 'Could not open the week.' : '') : '')
  const controls = playing && view && privatePlayer && !opening && !playerBulletin
    ? controllerMapControls(privatePlayer,view.town,view.week) : undefined
  const clocks = dockMapClocks(controls,small.matches)
  const privatePawn = controls && privatePlayer ? {home:privatePlayer.home,seatId:privatePlayer.id,clubOutfit:privatePlayer.trip ? undefined : privatePlayer.clubOutfit} : undefined
  const world = mapMarkup(map,view,Boolean(controls && !newspaper),workplace(privatePlayer),host,controls,privatePawn)
  const content = !snapshot ? entryView() :
    (host ? hostView(snapshot) : controllerView(snapshot,clocks,opening,controls?.phone)) +
    (!retry && (notice || signal) ? `<p class="room-status" role="status">${escape(notice || signal)}</p>` : '')
  if (host) {
    let mapLayer = board.querySelector<HTMLElement>('.host-world')
    let overlayLayer = board.querySelector<HTMLElement>('.host-overlays')
    if (!mapLayer || !overlayLayer) {
      board.innerHTML = '<div class="host-world"></div><div class="host-overlays"></div>'
      mapLayer = board.querySelector<HTMLElement>('.host-world')!
      overlayLayer = board.querySelector<HTMLElement>('.host-overlays')!
      mapLayer.innerHTML = world
    } else {
      const next = document.createElement('template')
      next.innerHTML = world
      const displayed = mapLayer.querySelector('.map-frame')!
      displayed.querySelector('.pawns')!.replaceWith(next.content.querySelector('.pawns')!)
      displayed.querySelectorAll('.closure, .road-protesters').forEach(mark => mark.remove())
      displayed.append(...next.content.querySelectorAll('.closure, .road-protesters'))
    }
    const showTravel = !tvControlsOpen && !prompt && !signal && !snapshot?.endedByHost && !snapshot?.bulletin && !hostNews.alertKey()
    overlayLayer.innerHTML = content + (showTravel ? tvTravelCams(view,snapshot?.travelLooks,presentation.reducedMotion) : '')
  } else {
    renderPlayerMarkup(board,world+content)
  }
  sizeHostSetup(hostSetupScroll)
  announcePublicTravel(board,host && !snapshot?.endedByHost ? snapshot?.code : undefined,view)
  const player = snapshot?.player
  const owner = player ? `network:${snapshot?.code}:${player.id}:${view?.week}` : ''
  const noticeSounds = playing && !signal ? visibleTurnNoticeSounds(board) : []
  const weekendCue = weekendMusic(owner,Boolean(board.querySelector('.weekend-card')) && !signal)
  const setupMusic = !snapshot && !approval && !rejected &&
    (screen === 'host' || screen === 'host-turn-based' || screen === 'host-turn-cast' || screen === 'host-device-turns')
  if (host) syncHostAudio()
  else if (playerBulletin) playTurnBulletin(sound,playerBulletin,!signal)
  else if (intro && (setupMusic || snapshot?.manager && !snapshot.game)) sound.use(introMusic)
  else if (playing && player && !signal) {
    const locationCue = playLocationMusic(venue.pane,Boolean(deliveryPage && deliveryPage !== 'services'),hiringChannel)
      ? (venue.pane && !player.trip ? venueMusic(venue.pane,owner,player.home) : travelMusic(sound.settings.jones,owner)) : undefined
    sound.use(noticeSounds.some(cue=>cue === 'news' || cue === 'failedtip') ? undefined : weekendCue ?? locationCue)
  } else sound.use()
  if (!host && !playerBulletin) sound.turnNotices(owner,noticeSounds)
  const startNotices = board.querySelector(weeklyNoticePage)
  if (startNotices) startNotices.scrollTop = startScroll
  if (opening && (!hadWeekStart || retry || focused?.matches(weeklyNoticePage))) {
    board.querySelector<HTMLElement>(weeklyNoticePage+', [data-action="retry-opening"]')?.focus({preventScroll:true})
  }
  if (newspaper && !reading) board.querySelector<HTMLButtonElement>('[data-action="close-newspaper"]')?.focus({preventScroll:true})
  const body = board.querySelector('.venue-content')
  if (body) body.scrollTop = contentScroll
  const careerCatalog = board.querySelector('.career-catalog')
  if (careerCatalog) careerCatalog.scrollTop = catalogScroll
  const hiringCatalog = board.querySelector('.hiring-catalog')
  if (hiringCatalog) {
    hiringCatalog.scrollTop = hiringScroll
    if (focused?.dataset.hiringJob) hiringCatalog.querySelector<HTMLElement>(`[data-hiring-job="${CSS.escape(focused.dataset.hiringJob)}"]`)?.focus({preventScroll:true})
    else if (focused instanceof HTMLSelectElement && focused.name === 'hiring-venue') {
      restoreSelectFocus(board.querySelector('[name="hiring-venue"]'))
    }
  }
  const deliveryCatalog = board.querySelector('.delivery-catalog')
  if (deliveryCatalog) deliveryCatalog.scrollTop = deliveryScroll
  const recapContent = board.querySelector('.weekly-recap .phone-content')
  if (recapContent) recapContent.scrollTop = recapScroll
  restoreSettingsSearch()
  drawCourseLinks(board)
  if (focused instanceof HTMLSelectElement && focused.name === 'news-target') {
    restoreSelectFocus(board.querySelector('[name="news-target"]'))
  }
  const hostInfo = board.querySelector('.host-info')
  if (tvControlsShown) panelScroll.sync(hostInfoScroll)
  else if (hostInfo) hostInfo.scrollTop = hostInfoScroll
  if (activeAction) {
    Array.from(board.querySelectorAll<HTMLElement>('button[data-action]')).find(button => button.dataset.action === activeAction)?.focus({preventScroll:true})
  } else if (focusedHostSetting) {
    const setting = focusedHostSetting.dataset.setting
    const selector = setting ? `[data-setting="${CSS.escape(setting)}"]` : '[data-screen-awake]'
    board.querySelector<HTMLElement>(`.tv-room-panel ${selector}`)?.focus({preventScroll:true})
  } else if (focused?.matches('.tv-panel-content')) {
    board.querySelector<HTMLElement>('.tv-panel-content')?.focus({preventScroll:true})
  } else if (activeName === 'transport' || activeName === 'meal-destination') {
    board.querySelector<HTMLInputElement>(`input[name="${activeName}"][value="${activeValue}"]`)?.focus({preventScroll:true})
  } else if (activeName === 'better-job-alerts') {
    board.querySelector<HTMLInputElement>('[name="better-job-alerts"]')?.focus({preventScroll:true})
  } else if (['arrears-amount','bank-amount','bank-shares','service-stake','office-employer','remote-employer','delivery-search'].includes(activeName) && focused instanceof HTMLInputElement) {
    const input = board.querySelector<HTMLInputElement>(`input[name="${activeName}"]`)
    input?.focus({preventScroll:true})
    input?.setSelectionRange(focused.selectionStart,focused.selectionEnd)
  }
  if (!oldRedirect && player?.trip?.hold) board.querySelector<HTMLButtonElement>('[aria-label="Review redirect"] [data-action="cancel-redirect"]')?.focus({preventScroll:true})
  if (snapshot?.mode && snapshot.mode !== 'simultaneous' && view?.phase === 'active' && !management) {
    const waiting = board.querySelector<HTMLElement>('[data-waiting-summary]')
    const yourTurn = board.querySelector<HTMLElement>('.your-turn')
    if (waiting && (waiting.textContent !== previousWait || focused?.matches('[data-waiting-summary]'))) waiting.focus({preventScroll:true})
    if (yourTurn && (!hadTurn || focused?.matches('.your-turn'))) yourTurn.focus({preventScroll:true})
  }
  restoreMapShortcutFocus()
  mountPortrait(board,privatePawn && !newspaper ? snapshot?.code + ':' + privatePawn.seatId : '', Boolean(privatePlayer?.trip))
  if (privatePawn && privatePlayer && view) previewPortraitRoute(board,privatePlayer,view.town,prompt?.kind === 'travel' ? prompt.destination : undefined)
  restoreDeskFocus()
  if (!previousPhoneMenu && phone && !deliveryPage && !hiringChannel) {
    board.querySelector<HTMLButtonElement>('.phone[aria-label="Phone"] .close')?.focus({preventScroll:true})
  }
  restoreTravelControlFocus()
  travelFocus.rendered()
  // The map is inert until the phone dialog has released focus.
  if (previousPhoneMenu && !phone && !deliveryPage) focusMapShortcut(board,'phone')
  restoreVenueFeedbackFocus()
  showCast()
  if (playerBulletin && !board.contains(document.activeElement)) {
    const selector = focused?.matches('.newspaper-page') ? '.newspaper-page' : '[data-action="continue-turn-bulletin"]'
    board.querySelector<HTMLElement>(selector)?.focus({preventScroll:true})
  }
  scheduleCast()
  // A dismissal can arrive over both HTTP and the live connection. Wait for
  // the in-flight action to settle, and never auto-repeat a rejected request.
  if (pendingKey && openingAttempt !== pendingKey && !busy && !signal) {
    openingAttempt = pendingKey
    void transact(async () => { await playerAction({type:'acknowledgeWeek'}) })
  }
  cancelAnimationFrame(frame)
  if (!view) return
  const updateTime = mapTimeUpdater(board,privatePlayer)
  const animate = () => {
    const now = Date.now()+revisionTime
    placePawns(board,map,view,animationClock.now(),!presentation.reducedMotion)
    updateTime?.(now)
    if (host) updatePublicTravel(board,view,now)
    if (view.seats.some(seat => seat.trip)) frame = requestAnimationFrame(animate)
  }
  animate()
}

async function playerAction(payload:Payload) {
  const epoch = sessionEpoch
  const room = snapshot
  const allowed = payload.type === 'chooseContinuation' ? room?.canContinue : canPlay(room)
  if (!room?.game || room.seat === undefined || signal || !allowed) {
    throw new Error('You cannot act until your turn is active.')
  }
  const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(36)).join('-')
  const command = {...payload,id,week:room.game.week,seat:room.seat} as Command
  const submit = () => request<Reply>('/api/action',{command})
  let reply
  try {
    reply = await submit()
  } catch (error) {
    if (!(error instanceof TypeError) || epoch !== sessionEpoch) throw error
    reply = await submit()
  }
  if (epoch !== sessionEpoch) throw new Error('This seat is no longer connected.')
  const receipt = reply.receipt
  if (!receipt?.ok && (payload.type === 'work' || payload.type === 'workForWeek') && workGreeting(room.player,venue.pane ?? '')) say(dressWarning)
  if (!receipt?.ok) throw new Error(receipt?.message ?? 'The action was rejected.')
  if (reply.snapshot) update(reply.snapshot)
  return receipt
}

function closeVenue(onClosed?:()=>void) {
  if (!venue.pane || busy || !canPlay(snapshot)) return
  const visit = venue
  const cameraControl = board.querySelector<HTMLSelectElement>('.camera select')
  if (cameraControl) cameraControl.disabled = true
  return transact(async () => {
    const receipt = await playerAction({type:'closeVenue'})
    if (venue !== visit) return
    clearGreeting()
    venue = emptyVenue()
    if (!receipt.settled && canPlay(snapshot)) onClosed?.()
  })
}

function venueDepartureBlocked() {
  return phone || deliveryPage || hiringChannel || newspaper || management || recap || settings || housingPanel || transportPanel ||
    venue.belongings || venue.homeComputerOpen || (venue.pane === 'library' && bankOpen) ||
    (venue.pane === 'casino' && casinoStageRevealing(venue.casinoResult,presentation.reducedMotion))
}

function changeCamera(next:string,focusSelect = false) {
  const player = snapshot?.player
  if (!canPlay(snapshot) || !player || player.startPending || busy || signal || venueDepartureBlocked() ||
      player.trip?.hold || (prompt && prompt.kind !== 'travel')) {
    render()
    return
  }
  if (next === camera) return
  const showView = () => {
    if (prompt?.kind === 'travel') {
      travelFocus.cancel()
      prompt = null
    }
    camera = next
  }
  const restoreFocus = () => {
    if (focusSelect) restoreSelectFocus(board.querySelector('.camera select'))
  }
  if (!player.trip && venue.pane) {
    void closeVenue(showView)?.then(restoreFocus)
  } else {
    showView()
    render()
    restoreFocus()
  }
}

closeVenueOnOutsidePointer(board,()=>{
  const player = snapshot?.player
  if (!venue.pane || !canPlay(snapshot) || !player || player.startPending || busy || signal || prompt || player.trip || venueDepartureBlocked()) return null
  return board.querySelector<HTMLElement>('.venue[data-venue]')
},()=>{ void closeVenue() })

function commitPawn(review:PawnReview,player:Player) {
  const storefront = venue
  return transact(async () => {
    const receipt = await playerAction(review.command)
    if (venue !== storefront || snapshot?.player?.id !== player.id) return
    if (review.command.type === 'repairAppliance') {
      venue.result = receipt.message
      const quip = venuePurchaseLine('pawn',review.command.type)
      if (quip) say(quip)
      return
    }
    pawnPreview = review.itemId
    venue.purchase = receipt.message
    venue.result = ''
    travelFocus.commitReceipt('.venue .purchase',receipt.message)
    if (review.command.type === 'buyPawn') {
      say(purchaseQuip('pawn',review.itemId,player.pawn.listings.find(listing=>listing.item.id === review.itemId)?.item))
    } else if (review.command.type === 'redeemPawn') {
      const quip = venuePurchaseLine('pawn',review.command.type)
      if (quip) say(quip)
    }
    if (review.command.type === 'buyPawn' || review.command.type === 'redeemPawn') sound.fx('buy')
  })
}

function showNewsOutcome(outcome:NewsResult) {
  venue.selection = null
  venue.result = ''
  venue.resultArt = ''
  venue.newsResult = outcome
  if (outcome.speech) say(outcome.speech)
  else clearGreeting()
  if (!phone) travelFocus.commitReceipt('.venue .press-desk-inspector [role="status"]',outcome.message)
}

function buyRetail(command:RetailPurchaseCommand,player:Player) {
  const storefront = venue
  const revision = venue.retail.revision
  const week = snapshot?.game?.week
  const seat = controllerSeatScope(snapshot)
  const sameVisit = () => venue === storefront && canPlay(snapshot) && snapshot?.player?.id === player.id &&
    snapshot?.game?.week === week && controllerSeatScope(snapshot) === seat
  void transact(async () => {
    let receipt:Receipt
    try {
      receipt = await playerAction(command)
    } catch (error) {
      if (sameVisit() && venue.retail.revision === revision) {
        venue.retail.error = error instanceof Error ? error.message : 'The purchase was rejected.'
      }
      return
    }
    if (!sameVisit()) return
    const id = command.type === 'buyPhone' ? command.itemId : command.item
    const item = player.shop.find(item=>item.id === id)
    venue.retail.receipt = command.type === 'buyPhone' ? deliveryReceipt(receipt,command) : caffeineReceipt(retailReceiptText(receipt,command,item),player.retail.caffeine,
      snapshot?.player?.retail.caffeine,presentation.preferences.showActionTimes || presentation.preferences.showComprehensiveInfo)
    sound.actionCue(receipt,'buy')
    if (venue.retail.revision !== revision) return
    venue.selection = id
    venue.retail.purchasedPreview = id
    venue.retail.outcome = undefined
    venue.retail.error = ''
    venue.result = ''
    venue.resultArt = ''
    say(purchaseQuip(storefront.pane ?? player.location,id,item))
    if (!phone) travelFocus.commitReceipt('.venue .purchase',venue.retail.receipt)
    newspaper = receipt.newspaper
  })
}

function download() {
  if (!recoverySecret) return
  const url = URL.createObjectURL(new Blob([code+'\n'+recoverySecret+'\n'],{type:'text/plain'}))
  const link = document.createElement('a')
  link.href = url
  link.download = 'FastLaneFamily-host-'+code+'.txt'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url),1000)
  recoverySecret = ''
}

board.addEventListener('submit',event => {
  const form = event.target
  if (!(form instanceof HTMLFormElement)) return
  event.preventDefault()
  const params = new FormData(form)
  void transact(async () => {
    if (form.dataset.form === 'find') {
      code = String(params.get('code')).trim().toUpperCase()
      admission = await request<Admission>('/api/admission',{code})
      chosenSeat = null
      joinName = ''
      joinPortrait = ''
      joinTargets = {...defaultTargets}
      screen = 'join'
      watchAdmission()
    } else if (form.dataset.form === 'join' || form.dataset.form === 'create-turn-based' || form.dataset.form === 'create-device-turns') {
      const portrait = form.querySelector<HTMLSelectElement>('select[name="portrait"]')!.value
      joinName = String(params.get('name')).trim()
      joinPortrait = portrait
      joinTargets = readTargets(params,'target')
      const identity = {name:joinName,portrait:portrait || undefined,targets:joinTargets}
      if (form.dataset.form === 'join') {
        try {
          await host('/api/join',{code,...identity})
        } catch (error) {
          if (error instanceof ApiError && error.status === 409) {
            admission = await request<Admission>('/api/admission',{code}).catch(()=>admission)
          }
          throw error
        }
      }
      else {
        const deviceTurns = form.dataset.form === 'create-device-turns'
        await host('/api/rooms',{mode:deviceTurns ? 'device-turns' : 'turn-based',...identity,...readStartingRules(params),
          ...(deviceTurns ? {capacity:Number(params.get('capacity')),hidePlayerTurns:params.has('hide-player-turns')} : {}),
          advancedFood:params.get('advanced-food') === 'on',transportProfile:readTransport(params),...readLearning(params)})
      }
    } else if (form.dataset.form === 'create') {
      await host('/api/rooms',{mode:screen === 'host-turn-cast' ? 'turn-cast' : 'simultaneous',capacity:Number(params.get('capacity')),...readStartingRules(params),
        advancedFood:params.get('advanced-food') === 'on',transportProfile:readTransport(params),...readLearning(params)})
    } else if (form.dataset.form === 'recover') {
      await host('/api/host/recover',{code:String(params.get('code')).trim().toUpperCase(),secret:String(params.get('secret')).trim()})
    }
  })
})

board.addEventListener('input',event => {
  const input = event.target
  if (input instanceof HTMLInputElement) {
    if (input.name === 'settings-search') updateSettingsSearch(input)
    else if (input.name === 'delivery-search' && deliveryPage === 'food' && !prompt) {
      deliveryDraft.search = input.value
      if (!snapshot?.player?.delivery.food.offers.some(offer=>offer.item.id === deliveryDraft.selection && foodOfferVisible(offer,deliveryDraft))) {
        deliveryDraft.selection = null
      }
      render()
    } else if (input.name === 'office-employer' && venue.pane === 'employment' && !prompt) {
      venue.officeEmployer = input.value
      venue.officeBusiness = 'all'
      clearOfficeInspection()
      render()
    } else if (input.name === 'remote-employer' && hiringChannel && !prompt) {
      hiringDraft.employer = input.value
      hiringDraft.selection = null
      const catalog = board.querySelector('.hiring-catalog')
      if (catalog) catalog.scrollTop = 0
      render()
    } else if (input.name === 'arrears-amount') arrearsInput = input.value
    else if (input.name === 'service-stake' && !prompt && !busy && !casinoStageRevealing(venue.casinoResult,presentation.reducedMotion)) {
      venue.serviceStake = input.value
      rememberSeatStake(input.value)
      render()
    }
    else updateBankDraft(input,bankDraft)
  }
})

board.addEventListener('change',event => {
  const input = event.target
  if (input instanceof HTMLInputElement && input.name === 'block' && prompt?.kind === 'kick') prompt.block = input.value === 'yes'
  if (input instanceof HTMLSelectElement && input.name === 'destination-category') {
    destinationCategory = input.value
    render()
    restoreSelectFocus(board.querySelector('select[name="destination-category"]'))
    return
  }
  if (input instanceof HTMLSelectElement && chooseMobileVenueOption(input)) return
  const travelPlayer = transportPanel && canPlay(snapshot) && !prompt ? snapshot?.player : null
  const travelChange = travelPlayer && readPhoneTravelChange(input,travelPlayer.version)
  if (travelPlayer && travelChange) {
    if (busy) {
      render()
      return
    }
    const controls = board.querySelector<HTMLFieldSetElement>('.phone .transport-modes')
    if (controls) controls.disabled = true
    void transact(async () => {
      const receipt = await playerAction(travelChange)
      if (snapshot?.player?.id !== travelPlayer.id || !transportPanel) return
      transportResult = (receipt.amount ?? 0) > 0
        ? purchaseMessage(receipt.message,'transport','hireChauffeur') : receipt.message
      transport = undefined
    }).then(() => {
      const name = travelChange.type === 'choosePhoneTravelMode' ? 'phone-travel-mode' : 'remember-transport'
      if (document.activeElement !== document.body) return
      const control = board.querySelector<HTMLElement>(`.phone [name="${name}"]`)
      if (control instanceof HTMLSelectElement) restoreSelectFocus(control)
      else control?.focus({preventScroll:true})
    })
    return
  }
  if (input instanceof HTMLInputElement && input.name === 'office-hints' && venue.pane === 'employment' && !prompt) {
    venue.officeHints = input.checked
    if (venue.feedback?.kind === 'application') dismissVenueFeedback()
    render()
    board.querySelector<HTMLInputElement>('[name="office-hints"]')?.focus({preventScroll:true})
    return
  }
  if (input instanceof HTMLSelectElement && (input.name === 'office-job-level' || input.name === 'office-business') &&
      venue.pane === 'employment' && !prompt && !phone) {
    if (input.name === 'office-business') {
      venue.officeBusiness = input.value
      venue.officeEmployer = ''
    } else venue.officeLevel = input.value
    clearOfficeInspection()
    render()
    restoreSelectFocus(board.querySelector(`select[name="${input.name}"]`))
    return
  }
  if (input instanceof HTMLSelectElement && input.name === 'purchase-pack' && prompt?.kind === 'buy') {
    updatePurchasePack(prompt,input.value)
    render()
    restoreSelectFocus(board.querySelector('select[name="purchase-pack"]'))
    return
  }
  if (input instanceof HTMLSelectElement && input.name === 'purchase-quantity' && prompt?.kind === 'buy') {
    updatePurchaseQuantity(prompt,input.value)
    render()
    restoreSelectFocus(board.querySelector('select[name="purchase-quantity"]'))
    return
  }
  if (input instanceof HTMLSelectElement && input.name === 'news-target' && venue.pane === 'news' && !prompt && !phone) {
    venue.newsTarget = Number(input.value) || undefined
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
  if (input instanceof HTMLSelectElement && input.name === 'prime-category' && deliveryPage && !prompt && isPrimeCategory(input.value)) {
    deliveryDraft.primeCategory = input.value
    deliveryDraft.selection = null
    render()
    return
  }
  if (input instanceof HTMLSelectElement && deliveryPage === 'food' && !prompt) {
    if (input.name === 'delivery-menu' && isDeliveryMenu(input.value)) {
      deliveryDraft.category = input.value
      if (input.value !== 'all') deliveryDraft.tipCategory = input.value
      deliveryDraft.selection = null
      deliveryDraft.single = false
    } else if (input.name === 'delivery-tip-category' && isDeliveryCategory(input.value)) deliveryDraft.tipCategory = input.value
    else if (input.name === 'delivery-serving') deliveryDraft.single = input.value === 'single'
    else if (input.name === 'delivery-tip' && snapshot?.player && canPlay(snapshot)) {
      const quoteVersion = snapshot.player.version
      void transact(async () => {
        await playerAction({type:'deliveryTip',category:deliveryTipCategory(deliveryDraft),percent:Number(input.value),quoteVersion})
      })
      return
    } else return
    render()
    return
  }
  if (input instanceof HTMLSelectElement && input.matches('.camera select')) {
    changeCamera(input.value,true)
  } else if (input instanceof HTMLSelectElement && input.name === 'rideshare-tip' && prompt?.kind === 'travel') {
    prompt.tip = input.value === '0' ? 0 : 10
    render()
  } else if (input instanceof HTMLInputElement && input.name === 'transport' && isTravelMode(input.value)) {
    transport = input.value
    render()
  } else if (input instanceof HTMLInputElement && input.name === 'advanced-food') {
    advancedFood = input.checked
  } else if (input instanceof HTMLInputElement && input.name === 'hide-player-turns') {
    hidePlayerTurns = input.checked
  } else if (input instanceof HTMLSelectElement && input.name === 'capacity' && input.form) {
    hostCapacity = Number(input.value)
  } else if (input instanceof HTMLSelectElement && input.name === 'transportProfile' && input.form) {
    setupTransport = readTransport(new FormData(input.form))
  } else if ((input instanceof HTMLSelectElement || input instanceof HTMLInputElement) &&
      input.form && ['gameVersion','home','startingCash','seed','openingProfile','initialScene','cbcPenalty'].includes(input.name) &&
      input.validity.valid) {
    opening = readStartingRules(new FormData(input.form))
  } else if (input instanceof HTMLInputElement && input.name === 'meal-destination' && prompt?.kind === 'buy') {
    prompt.store = input.value === 'store'
  } else if (input instanceof HTMLInputElement && input.dataset.setting === 'auto-eat' && canPlay(snapshot)) {
    void transact(async () => { await playerAction({type:'setAutoEat',enabled:input.checked}) })
  } else if (input instanceof HTMLInputElement && input.name === 'better-job-alerts' && canPlay(snapshot)) {
    if (busy) render()
    else void transact(async () => { await playerAction({type:'setBetterJobAlerts',enabled:input.checked}) })
  } else if (input instanceof HTMLInputElement && presentation.change(input)) {
    if (input.dataset.setting === 'greeting') {
      input.value = String(presentation.preferences.greetingSeconds)
      if (!presentation.preferences.greetingSeconds) clearGreeting()
    } else refreshPresentation()
  } else if (input instanceof HTMLSelectElement && input.form && (input.name === 'studyPercent' || input.name === 'careerTime')) {
    learningOptions = readLearning(new FormData(input.form))
  } else if (input instanceof HTMLSelectElement && input.name === 'portrait' && input.form) {
    const fields = new FormData(input.form)
    joinName = String(fields.get('name') ?? '')
    joinPortrait = input.value
    if (notice === unavailablePortrait) notice = ''
    joinTargets = readTargets(fields,'target')
    if (fields.has('startingCash')) opening = readStartingRules(fields)
    learningOptions = readLearning(fields)
    if (fields.has('transportProfile')) setupTransport = readTransport(fields)
    render()
    restoreSelectFocus(board.querySelector('select[name=portrait]'))
  } else if (input instanceof HTMLInputElement && sound.change(input)) {
    render()
  }
})

board.addEventListener('click',event => {
  if (!(event.target instanceof Element)) return
  const button = boardButton(event.target)
  if (venue.greeting && !phone && !prompt && !deliveryPage && !hiringChannel && venue.pane &&
      isRetailSubview(venue.pane,venue.category,bankOpen) && event.target.closest('.retail-venue') &&
      button?.dataset.action !== 'dismiss-greeting') {
    clearGreeting()
    board.querySelector('.greeting:not([data-venue-feedback])')?.remove()
    const mouth = board.querySelector<HTMLElement>('.mouth')
    if (mouth) mouth.hidden = true
  }
  if (!button || button.disabled) return
  if (snapshot?.role === 'player' && snapshot.bulletin && canPlay(snapshot)) {
    const {code,bulletin} = snapshot
    if (button.dataset.action === 'continue-turn-bulletin') {
      void transact(async()=>{
        const reply = await request<Reply>('/api/bulletin/continue',{code,key:bulletin.key})
        if (reply.snapshot && snapshot?.code === code) update(reply.snapshot)
      })
    }
    return
  }
  if (panelScroll.handle(button.dataset.action)) return
  if (sound.toggle(button.dataset.audio)) {
    render()
    board.querySelector<HTMLButtonElement>(`[data-audio="${button.dataset.audio}"]`)?.focus({preventScroll:true})
    return
  }
  if (deliveryPage && !button.closest('.delivery-panel,.confirm')) return
  if (hiringChannel && !button.closest('.hiring,.confirm')) return
  const {action:name,item,owned,course,job,study,apply:application,bankAction,bankFull,bankTab,stock,pawnTab,pawnKey,repair,
    buyItem,chooseItem,storeItem,phoneService,deliveryPage:nextDeliveryPage,deliveryItem,deliveryPicker,serviceOption} = button.dataset
  if (snapshot?.role === 'host' && hostNews.handle(name)) return
  const retailItem = buyItem ?? storeItem
  if (name === 'host-settings-up' || name === 'host-settings-down') {
    const settings = board.querySelector<HTMLElement>('.host-setup-settings')
    if (settings) {
      const direction = name === 'host-settings-down' ? 1 : -1
      settings.scrollTop += direction*Math.max(1,Math.floor(settings.clientHeight*.8))
    }
    return
  }
  const priorReview = prompt
  const room = snapshot
  const player = room?.player
  if (name === 'continue-after-win' || name === 'stop-after-win') {
    if (room?.canContinue && room.game?.phase === 'continuation') {
      const victory = room.game.winners.length
      void transact(async()=>{ await playerAction({type:'chooseContinuation',enabled:name === 'continue-after-win',victory}) })
    }
    return
  }
  if (name === 'home-computer-site' && player && canPlay(room) && !busy && !prompt && !phone && !player.trip && venue.homeComputerOpen) {
    if (button.getAttribute('aria-current') === 'page') return
    const site = availableHomeSite(player,venue.pane,button.dataset.homeSite)
    if (!site) return
    hiringChannel = site === 'online' ? 'computer' : null
    deliveryPage = site === 'delivery' ? 'computer-prime' : null
    bankOpen = site === 'payments' || site === 'accounts'
    venue.category = bankOpen ? site === 'payments' ? 'payments' : 'savings' : null
    venue.selection = null
    if (hiringChannel) { hiringDraft = newHiringDraft(); hiringResult = '' }
    if (deliveryPage) { deliveryDraft = newDeliveryDraft(); deliveryResult = '' }
    render()
    board.querySelector<HTMLElement>('.home-computer-nav [aria-current="page"]')?.focus({preventScroll:true})
    return
  }
  const game = publicGame(room)
  const go = quickTarget(button,player,game?.town,Date.now()+revisionTime)
  if (venue.pane === 'casino' && casinoStageRevealing(venue.casinoResult,presentation.reducedMotion)) return
  const dismissed = dismissedNoticeKind(name)
  if (canPlay(room) && dismissed) {
    if (busy) return
    board.querySelector(weeklyNoticePage)?.scrollTo(0,0)
    void transact(async () => { await playerAction({type:'dismissWeeklyNotice',notice:dismissed}) }).then(() => {
      board.querySelector<HTMLElement>('.private-notices button')?.focus({preventScroll:true})
    })
    return
  }
  if (canPlay(room) && board.querySelector('.week-start-panel')) {
    if (name === 'retry-opening' && !busy && !signal) {
      openingAttempt = ''
      render()
    }
    return
  }
  if (newspaper) {
    if (name !== 'close-newspaper' && name !== 'phone') return
    newspaper = undefined
    if (name === 'phone') phone = true
    render()
    return
  }
  if (name === 'local') location.href = '/'
  else if (name === 'enable-tv-audio' && snapshot?.role === 'host') sound.unlock()
  else if (name === 'toggle-host-info' && snapshot?.role === 'host') {
    if (snapshot.mode === 'turn-cast') tvControlsOpen = !tvControlsOpen
    else hostInfoMinimized = !hostInfoMinimized
  }
  else if (name === 'leave-game' && room?.role === 'player' && room.game && !busy) {
    if (window.confirm('Leave game in room '+room.code+'? Your progress stays here. The game waits for you on your turn. Rejoin with the room code on this browser or request approval on another device.'+
        (room.manager ? ' Room controls pass to another player if available.' : ''))) {
      void transact(async()=>{
        await request('/api/leave',{code:room.code,seat:room.seat,week:room.game?.week})
        location.replace('/network?menu=1')
      })
    }
    return
  }
  else if (name === 'room-menu') location.href = '/network?menu=1'
  else if (name === 'resume-room') location.href = '/network'
  else if (name === 'intro-music') intro = button.textContent === 'Play intro music'
  else if (name === 'devices' || name === 'host' || name === 'host-turn-based' || name === 'host-turn-cast' ||
      name === 'host-device-turns' || name === 'recover') {
    screen = name
    hostCapacity = 2
    joinName = ''
    joinPortrait = ''
    advancedFood = false
    hidePlayerTurns = false
    joinTargets = {...defaultTargets}
    opening = {...defaultOpening}
    setupTransport = 'starter'
    learningOptions = defaultLearning
    notice = ''
  } else if (name === 'watch-turn' && room?.role === 'player' && allowsTurnCast(room) && !canPlay(room)) {
    watchingTurn = !watchingTurn
    if (!watchingTurn) castFrame = null
    sendWatch()
  } else if (name === 'home') {
    screen = 'home'
    approval = false
    rejected = false
    notice = ''
  } else if (name === 'cancel-recovery') {
    void transact(async () => {
      await request('/api/recovery/cancel',{})
      clearTimeout(approvalTimer)
      approval = false
      chosenSeat = null
      screen = 'home'
    })
    return
  } else if (name?.startsWith('pick:')) chosenSeat = Number(name.slice(5))
  else if (name === 'rejoin' && chosenSeat !== null) {
    void transact(async () => {
      const reply = await request<Reply>('/api/rejoin',{code,seat:chosenSeat})
      if (reply.snapshot) {
        update(reply.snapshot)
        connect()
      } else if (reply.pending) {
        approval = true
        followApproval()
      }
    })
    return
  }
  else if (name === 'download') download()
  else if (name === 'enable-tv' && room?.role === 'host') {
    if (busy) return
    // Reserve the window during the click so the browser can allow it before the network reply.
    const display = returningFromTV ? null : window.open('','fastlane-tv')
    if (display) display.opener = null
    const epoch = sessionEpoch
    void transact(async()=>{
      try {
        await request('/api/host/display',{})
      } catch (error) {
        display?.close()
        throw error
      }
      if (epoch !== sessionEpoch || snapshot?.code !== room.code) {
        display?.close()
        return
      }
      tvRoom = room.code
      if (display && !display.closed) display.location.replace(new URL('/display',location.href).href)
      else location.assign('/display')
    })
    return
  }
  else if (name === 'start' && canManage(room)) {
    void transact(() => host('/api/host/start',{}))
    return
  } else if (room?.role === 'host' && room.game && room.game.phase !== 'over' && name === 'end-game') {
    prompt = {kind:'end-game'}
    render()
    board.querySelector<HTMLButtonElement>('[aria-label="End game"] footer [data-action="cancel"]')?.focus()
    return
  } else if (room?.role === 'host' && name === 'confirm-end-game' && prompt?.kind === 'end-game') {
    prompt = null
    void transact(() => host('/api/host/end',{code:room.code}))
    return
  } else if (room?.manager && name === 'management') management = !management
  else if (name === 'close-management') management = false
  else if (room && canManage(room) && name?.startsWith('unblock:')) {
    void transact(()=>host('/api/host/unblock',{code:room.code,seat:Number(name.slice(8))}))
    return
  }
  else if (room && canManage(room) && name?.startsWith('kick:')) {
    const seat = room.seats.find(seat => seat.id === Number(name.slice(5)))
    if (seat) prompt = {kind:'kick',seat:seat.id,name:seat.name,week:room.game?.week ?? 0}
  } else if (name === 'confirm-kick' && canManage(room) && prompt?.kind === 'kick') {
    const {seat,week} = prompt
    prompt = null
    const preventRejoin = Boolean(board.querySelector('[name="block"][value="yes"]:checked'))
    void transact(() => host('/api/host/kick',{code:room?.code,seat,week,preventRejoin}))
    return
  } else if (name?.startsWith('approve:') && canManage(room)) {
    void transact(() => host('/api/host/approve',{requestId:name.slice(8)}))
    return
  } else if (name === 'cancel') {
    if (prompt) travelFocus.cancel()
    prompt = null
  }
  else if (player && name === 'recap') recap = true
  else if (player && name === 'settings') settings = true
  else if (player && name === 'go-to' && phone && canPlay(room)) { destinationCategory = 'All'; destinationPanel = true }
  else if (player && name === 'phone-stats' && phone && canPlay(room)) {
    statsPanel = true
    render()
    board.querySelector<HTMLButtonElement>('.phone-content [data-action="close-phone"]')?.focus()
    return
  }
  else if (player && name === 'housing' && canPlay(room)) {
    housingPanel = true
    arrearsInput = ''
    housingResult = ''
  }
  else if (name === 'close-phone') {
    if (destinationPanel) destinationPanel = false
    else if (recap) recap = false
    else if (settings) settings = false
    else if (housingPanel) housingPanel = false
    else if (transportPanel) transportPanel = false
    else if (statsPanel) {
      backFromStats()
      return
    }
    else phone = false
  } else if (player && game && canPlay(room) && !management) {
    if (button.dataset.camera && !phone) {
      if (button.dataset.camera === 'city') resetPortrait()
      changeCamera(button.dataset.camera)
      return
    }
    const careerPlanTrip = name === 'go-to-university' && hiringChannel && player.career.planTarget?.id === hiringDraft.selection
    const phoneTrip = (destinationPanel && name === 'phone-destination') || name === 'phone-workplace' && statsPanel && go === workplace(player)
    if (go && !prompt && (!phone || careerPlanTrip || phoneTrip)) {
      if (busy) return
      if (phoneTrip) { phone = statsPanel = destinationPanel = false; resetPortrait() }
      const blocked = go !== player.location && game.town.protest?.venue === go
        ? travelDestinationBlock(game.town,go) : undefined
      if (blocked) {
        notice = blocked
        render()
        return
      }
      if (go !== player.location && venue.pane && player.settleOnVenueExit) {
        void closeVenue()
        return
      }
      if (go === 'uni' && name === 'go-to-university' && player.career.plan) {
        universityView.update(controllerSeatScope(room),{category:'career-plan'})
      }
      const trip = player.trip
      if (trip) {
        if (trip.hold || trip.destination === go) return
        void transact(async () => {
          await playerAction({type:'redirectTravel',destination:go,tripId:trip.id,routeRevision:tripRevision(trip)})
        })
        return
      }
      if (player.location === go) {
        if (venue.pane === go && !careerPlanTrip && !phoneTrip) return
        if (careerPlanTrip || phoneTrip) {
          hiringChannel = null
          phone = false
          statsPanel = false
        }
        showVenue(go,false)
      }
      else {
        const trip = reviewedTrip(player,game.town,go,selectedTravelMode(player,transport))
        if (shouldReviewTravel(presentation.preferences.confirmTravelDestination,Boolean(button.dataset.quick),trip)) {
          if ((phoneTrip || button.dataset.quick) && trip.quote && needsCityRoute(camera,trip.quote.nodes)) camera = 'city'
          prompt = {kind:'travel',destination:go}
        } else if (trip.quote?.affordable) {
          startTrip(trip.quote)
          return
        } else notice = trip.quote ? `You need ${money(trip.quote.fare)} for the fare.`
          : player.minutes ? 'No route is available.' : 'No time left this week.'
      }
    } else if ((item || owned) && !prompt && !phone) {
      if (venue.pane && isRetailSubview(venue.pane,venue.category,bankOpen)) {
        clearRetailInspection(venue.retail)
      }
      venue.selection = button.matches('.retail-item-title,.workplace-role-title') && venue.selection === item ? null : item ?? owned ?? null
      venue.result = ''
      venue.resultArt = ''
    } else if (name === 'phone' && !prompt) phone = true
    else if (name === 'open-hiring' && !prompt && !player.trip) {
      const channel = button.dataset.hiringChannel
      if ((channel !== 'computer' && channel !== 'phone') || !player.hiring.access[channel]) return
      travelFocus.openNestedPanel('hiring',button)
      hiringChannel = channel
      hiringDraft = newHiringDraft()
      hiringResult = ''
    } else if (name === 'close-hiring' && !prompt) hiringChannel = null
    else if ((name === 'hiring-jobs' || name === 'hiring-applications') && hiringChannel && !prompt) {
      hiringDraft.tab = name === 'hiring-jobs' ? 'jobs' : 'applications'
      hiringDraft.selection = null
      hiringResult = ''
      const list = board.querySelector('.hiring-catalog')
      if (list) list.scrollTop = 0
    } else if (button.dataset.hiringJob && hiringChannel && !prompt) {
      hiringDraft.selection = button.dataset.hiringJob
      hiringResult = ''
    } else if (name === 'save-career-plan' && hiringChannel && hiringDraft.selection && !prompt && !busy) {
      const {selection:job} = hiringDraft
      const channel = hiringChannel
      void transact(async () => {
        const receipt = await playerAction({type:'careerPlan',job,channel,quoteVersion:player.version})
        hiringResult = receipt.message
        universityView.update(controllerSeatScope(room),{category:'career-plan'})
      })
      return
    } else if ((name === 'file-online-job' || name === 'review-job-offer') && hiringChannel && !prompt && !busy) {
      const review = reviewOnlineHiring(player,hiringDraft.selection,hiringChannel,name === 'review-job-offer')
      if (review) prompt = {kind:'hiring',review}
    } else if (name === 'watch-job' && !prompt && !busy) {
      const job = hiringChannel ? hiringDraft.selection : button.dataset.watchJob
      if (!job || !player.hiring.access.watch) return
      void transact(async () => {
        const receipt = await playerAction({type:'watchJob',job,enabled:!player.hiring.watched.includes(job),quoteVersion:player.version})
        if (hiringChannel) hiringResult = receipt.message
        else venue.result = receipt.message
      })
      return
    } else if (name === 'confirm-hiring' && prompt?.kind === 'hiring' && !busy) {
      const {review} = prompt
      prompt = null
      void transact(async () => {
        const receipt = await playerAction(review.command)
        hiringResult = receipt.message
        sound.actionCue(receipt,receipt.hired ? 'gotjob' : undefined)
      })
      return
    }
    else if (name === 'travel-phone' && !prompt && !player.trip) {
      transportPanel = true
      transportResult = ''
      render()
      restoreSelectFocus(board.querySelector('select[name="phone-travel-mode"]'))
      return
    } else if ((name === 'review-scooter' || name === 'review-bike') && transportPanel && !prompt) {
      const review = reviewTransport(player,name === 'review-bike' ? 'repairBike' : 'repairScooter')
      if (review) prompt = {kind:'transport',review}
    } else if (name === 'confirm-transport' && prompt?.kind === 'transport' && !busy) {
      const {review} = prompt
      prompt = null
      void transact(async () => {
        const receipt = await playerAction(review.command)
        if (snapshot?.player?.id !== player.id || !transportPanel) return
        transportResult = purchaseMessage(receipt.message,'transport',review.command.type)
        transport = undefined
        sound.actionCue(receipt,'buy')
      })
      return
    }
    else if (name === 'recenter') {
      resetPortrait()
      changeCamera(locationById.get(player.location)?.district ?? 'city')
      return
    }
    else if (name === 'open-delivery' && !prompt && !player.trip && isDeliveryPage(nextDeliveryPage)) {
      if (!deliveryPage) travelFocus.openNestedPanel('delivery',button)
      deliveryPage = nextDeliveryPage
      deliveryDraft = newDeliveryDraft()
      deliveryResult = ''
    } else if (name === 'close-delivery' && !prompt) deliveryPage = null
    else if (deliveryPicker && deliveryPage && !prompt) {
      deliveryDraft.selection = deliveryPicker
      deliveryResult = ''
    } else if (isDeliveryPurchase(name) && !prompt && !player.trip) {
      const review = deliveryReview(player,name,deliveryItem ?? phoneService,deliveryDraft,deliveryPage,presentation.preferences.showStatInfo)
      if (review) prompt = {kind:'delivery',review}
    } else if ((name === 'confirm-redirect' || name === 'cancel-redirect') && player.trip?.hold) {
      const command = redirectCommand(player.trip,name === 'confirm-redirect' ? 'confirmRedirect' : 'cancelRedirect')!
      if (name === 'cancel-redirect') travelFocus.cancel()
      void transact(async () => { await playerAction(command) })
      return
    } else if (!busy && !prompt && !phone && !deliveryPage && !player.trip &&
        ((name === 'play-film' && venue.pane === 'cinema') ||
         (name === 'book-treatment' && venue.pane === 'hospital' && venue.feedback?.kind !== 'consultation') ||
         (name === 'play-casino' && venue.pane === 'casino' && !casinoStageRevealing(venue.casinoResult,presentation.reducedMotion)))) {
      const option = name === 'book-treatment' ? button.dataset.treatment : name === 'play-film' ? button.dataset.film : venue.selection
      const review = serviceReview(player,venue.pane,option ?? null,venue.serviceStake ?? '10.00')
      if (!review) return
      const visit = venue
      if (name === 'play-casino') clearGreeting()
      void transact(async () => {
        if (name === 'play-casino') {
          venue.casinoPendingCash = player.cash
          venue.casinoResult = undefined
          venue.result = ''
          render()
        }
        const receipt = await playerAction(review.command).finally(()=>{ visit.casinoPendingCash = undefined })
        if (venue !== visit || snapshot?.player?.id !== player.id) return
        venue.result = serviceReceipt(receipt,review)
        venue.buffetReport = buffetReport(receipt)
        venue.resultArt = ''
        if (review.command.type === 'casinoWager') {
          const stage = casinoStageResult(receipt,review.command.game,player.cash)
          venue.casinoResult = stage
          if (stage) finishCasinoReveal(stage,presentation.reducedMotion,()=>{ if (venue.casinoResult === stage) render() })
        }
        if (review.command.type === 'medicalVisit' && venue.pane === 'hospital') {
          venue.selection = review.command.treatment
          clearGreeting()
          venue.feedback = consultationFeedback(review.command.treatment,receipt)
        }
        if (receipt.ok && review.command.type === 'watchFilm' && venue.pane === 'cinema') {
          clearRetailInspection(venue.retail)
          venue.selection = review.command.poster
          say(purchaseQuip('cinema',review.command.poster))
        }
        if (review.command.type === 'casinoBuffet') say(purchaseQuip('casino',review.command.type))
        sound.actionCue(receipt,
          review.command.type === 'watchFilm' || review.command.type === 'medicalVisit' ? 'buy' : undefined)
      })
      return
    } else if (serviceOption && !prompt && !phone && !busy && venue.feedback?.kind !== 'consultation') {
      if (venue.pane === 'cinema') clearRetailInspection(venue.retail)
      venue.selection = serviceOption
      venue.result = ''
      venue.resultArt = ''
      venue.casinoResult = undefined
      clearGreeting()
    } else if (name === 'casino-max' && venue.pane === 'casino' && !prompt && !phone && !busy) {
      venue.serviceStake = (player.cash/100).toFixed(2)
      rememberSeatStake(venue.serviceStake)
    } else if (name === 'confirm-delivery' && prompt?.kind === 'delivery') {
      if (busy) return
      const {review} = prompt
      const visit = venue
      const page = deliveryPage
      prompt = null
      void transact(async () => {
        const receipt = await playerAction(review.command)
        if (snapshot?.player?.id !== player.id || venue !== visit || deliveryPage !== page) return
        const authoritativeMessage = caffeineReceipt(deliveryReceipt(receipt,review.command),player.retail.caffeine,
          snapshot?.player?.retail.caffeine,presentation.preferences.showActionTimes || presentation.preferences.showComprehensiveInfo)
        const message = deliveryPurchaseMessage(authoritativeMessage,review.command,player)
        if (review.command.type === 'activatePhone') {
          venue.result = message
          venue.selection = 'phone-active'
        }
        else deliveryResult = message
        travelFocus.commitReceipt(review.command.type === 'activatePhone' ? '.venue .result' : '.delivery-panel .purchase',message)
        if (review.command.type !== 'cancelFood') sound.actionCue(receipt,'buy')
      })
      return
    }
    else if ((name === 'schedule-lease' || name === 'prepay-rent' || name === 'remote-prepay-rent' || name === 'pay-arrears') && !prompt && !player.trip) {
      const remote = name === 'remote-prepay-rent'
      const type = name === 'schedule-lease' ? 'scheduleLease' : name === 'pay-arrears' ? 'payRentArrears' : 'prepayRent'
      const review = housingReview(player,type,arrearsInput,remote)
      if (typeof review === 'string') {
        if (type === 'payRentArrears' || remote) housingResult = review
        else venue.purchase = review
      } else if (review.type === 'scheduleLease') {
        if (venue.pane !== review.quote.home || busy) return
        const currentVenue = venue
        void transact(async () => {
          const receipt = await playerAction(housingCommand(review))
          if (venue !== currentVenue || snapshot?.player?.id !== player.id) return
          venue.purchase = purchaseMessage(receipt.message,review.quote.home,review.type)
          travelFocus.commitReceipt('.venue .purchase',venue.purchase)
        })
        return
      } else prompt = {kind:'housing',review}
    } else if (name === 'confirm-housing' && prompt?.kind === 'housing') {
      if (busy) return
      const {review} = prompt
      const visit = venue
      prompt = null
      void transact(async () => {
        const receipt = await playerAction(housingCommand(review))
        if (venue !== visit || snapshot?.player?.id !== player.id) return
        const message = purchaseMessage(receipt.message,player.home,review.type)
        if (review.type === 'payRentArrears' || (review.type === 'prepayRent' && review.remote)) {
          housingResult = message
          arrearsInput = ''
        } else venue.purchase = message
      })
      return
    } else if (name === 'confirm-bank' && prompt?.kind === 'bank') {
      if (busy) return
      const {review} = prompt
      const visit = venue
      prompt = null
      void transact(async () => {
        const receipt = await playerAction(review.command)
        if (venue !== visit || snapshot?.player?.id !== player.id) return
        venue.purchase = receipt.message
        venue.result = ''
        travelFocus.commitReceipt('.venue .purchase',receipt.message)
        if (review.command.type === 'buyShares') {
          if (venue.pane === 'bank' || venue.pane === 'library') {
            const quip = venuePurchaseLine(venue.pane,review.command.type)
            if (quip) say(quip)
          } else venue.purchase = purchaseMessage(receipt.message,'bank',review.command.type)
        }
        if (review.command.type === 'depositSavings' || review.command.type === 'withdrawSavings') bankDraft.amount = ''
      })
      return
    } else if (name === 'confirm-pawn' && prompt?.kind === 'pawn') {
      if (busy) return
      const {review} = prompt
      prompt = null
      void commitPawn(review,player)
      return
    } else if (name === 'pawn-tab' && !prompt && !phone) {
      venue.category = pawnTab ?? null
      venue.selection = null
      pawnPreview = null
      venue.pawnDraft = undefined
      venue.result = ''
    } else if (name === 'pawn-direct' && venue.pane === 'pawn' && !prompt && !phone && !busy) {
      const review = pawnReview(player,venue.category,button.dataset.pawnOffer ?? null)
      if (review && (review.command.type === 'buyPawn' || review.command.type === 'redeemPawn')) {
        venue.selection = null
        void commitPawn(review,player)
      }
      return
    } else if (pawnKey && !prompt && !phone) {
      venue.selection = venue.selection === pawnKey ? null : pawnKey
      pawnPreview = null
      venue.pawnDraft = undefined
      venue.result = ''
      clearGreeting()
    } else if (name === 'pawn-action' && venue.pane === 'pawn' && !prompt && !phone && !busy) {
      const key = button.dataset.pawnOffer ?? null
      const review = pawnReview(player,venue.category,key)
      if (!review || (review.command.type !== 'pawnAppliance' && review.command.type !== 'sellAppliance')) return
      venue.pawnDraft = review
      venue.selection = key
      pawnPreview = null
      venue.result = ''
      clearGreeting()
      render()
      board.querySelector<HTMLButtonElement>('[data-action="confirm-pawn-inline"]')?.focus({preventScroll:true})
      return
    } else if (name === 'cancel-pawn-inline' && venue.pawnDraft && !prompt && !phone) {
      const key = venue.selection
      venue.selection = null
      venue.pawnDraft = undefined
      render()
      focusPawnTitle(board,key)
      return
    } else if (name === 'confirm-pawn-inline' && venue.pawnDraft && !prompt && !phone && !busy) {
      const review = venue.pawnDraft
      venue.selection = null
      venue.pawnDraft = undefined
      void commitPawn(review,player)
      return
    } else if (repair && !prompt && !phone) {
      const copy = player.food.appliances.find(entry => entry.id === Number(repair))
      const review = copy && repairReview(player,copy)
      if (review) prompt = {kind:'pawn',review}
    } else if (name === 'close-home-inspector' && !prompt && !phone && venue.homeScene?.inspector) {
      const opener = venue.homeScene.inspector === 'rent' ? 'show-rent-info' : 'show-lease-info'
      venue.homeScene = undefined
      render()
      board.querySelector<HTMLButtonElement>(`[data-action="${opener}"]`)?.focus({preventScroll:true})
      return
    } else if ((name === 'show-rent-info' || name === 'show-lease-info') && !prompt && !phone && (venue.pane === 'slum' || venue.pane === 'gated')) {
      if ((name === 'show-rent-info') !== (player.home === venue.pane)) return
      venue.homeScene = {inspector:name === 'show-rent-info' ? 'rent' : 'lease'}
      venue.homeComputerOpen = bankOpen = false
      venue.result = venue.resultArt = ''
      render()
      board.querySelector<HTMLButtonElement>('.home-inspector-header .close')?.focus({preventScroll:true})
      return
    } else if (name === 'open-computer' && !prompt && !phone && homeComputer(player,venue.pane)) {
      venue.homeScene = undefined
      venue.result = venue.resultArt = ''
      venue.homeComputerOpen = true
    } else if (name === 'close-computer' && !prompt && venue.homeComputerOpen) {
      venue.homeComputerOpen = false
      bankOpen = false
    } else if (name === 'bank-ticker-toggle' && !prompt && !phone) {
      bankTickerPaused = !bankTickerPaused
      setBankTickerPaused(board,bankTickerPaused)
      return
    } else if ((name === 'open-bank' || name === 'close-bank' || name === 'bank-tab') && !prompt && !phone) {
      if (venue.pane === 'library') {
        clearRetailInspection(venue.retail)
        venue.resultArt = ''
        venue.preview = 0
      }
      bankOpen = name !== 'close-bank'
      venue.category = name === 'close-bank' && venue.pane === 'library' ? venueCategories(venue.pane,player)[0] ?? null : bankTab ?? null
      venue.selection = null
      venue.result = ''
      if (name === 'close-bank' && !venue.homeComputerOpen) venue.purchase = ''
    } else if (stock && !prompt && !phone) {
      venue.selection = stock
      bankDraft.shares = '1'
      venue.result = ''
      clearGreeting()
    } else if (isBankActionType(bankAction) && !prompt && !phone) {
      const review = bankReview(player,bankAction,venue.selection,bankDraft,bankFull === 'true')
      if (typeof review === 'string') venue.result = review
      else prompt = {kind:'bank',review}
    } else if (venue.pane === 'news' && button.dataset.newsAction && !prompt && !phone) {
      venue.selection = venue.selection === button.dataset.newsAction ? null : button.dataset.newsAction
      venue.newsResult = undefined
      venue.result = ''
      venue.resultArt = ''
      clearGreeting()
    } else if (venue.pane === 'news' && name === 'submit-news' && !prompt && !phone && !busy) {
      const type = button.dataset.newsSubmit
      const response = newsRivalResponse(player,type,venue.newsTarget)
      if (response) showNewsOutcome(response)
      else {
        const command = newsSubmission(player,type,venue.newsTarget)
        if (!command) return
        const desk = venue
        void transact(async () => {
          const receipt = await playerAction(command)
          const current = snapshot?.player
          if (venue !== desk || !canPlay(snapshot) || current?.id !== player.id) return
          showNewsOutcome(newsResult(command.type,receipt,player.minutes - current.minutes))
        })
        return
      }
    } else if (name === 'club-action' && venue.pane === 'bare' && !prompt && !phone && !busy && isClubRequest(button.dataset.clubAction)) {
      const command = clubCommand(player,button.dataset.clubAction)
      if (!command) return
      const currentVenue = venue
      void transact(async () => {
        const receipt = await playerAction(command)
        if (venue !== currentVenue) return
        venue.result = receipt.message
        if (receipt.ok && command.type === 'relaxAtClub') venue.stageFlourishedAt = Date.now()
        if (receipt.ok && (receipt.amount ?? 0) > 0 && (command.type === 'payClubCover' || command.type === 'relaxAtClub')) {
          const quip = venuePurchaseLine('bare',command.type)
          if (quip) say(quip)
        }
        sound.actionCue(receipt,command.type === 'workClub' ? 'work' : command.type === 'relaxAtClub' ? 'relax' : undefined)
      })
      return
    } else if ((name === 'save-career-plan' || name === 'clear-career-plan') && !prompt && !phone && !busy) {
      const job = name === 'clear-career-plan' ? null : button.dataset.planJob
      if (job === undefined) return
      void transact(async () => {
        const receipt = await playerAction({type:'careerPlan',job,quoteVersion:player.version})
        venue.result = receipt.message
        universityView.update(controllerSeatScope(room),{category:job === null ? defaultUniversityCategory : 'career-plan'})
        if (job === null) {
          venue.category = defaultUniversityCategory
          venue.selection = null
        }
      })
      return
    } else if (name === 'education-tree' && venue.pane === 'uni' && !prompt && !phone) {
      const key = controllerSeatScope(room)
      universityView.update(key,{showTree:!universityView.read(key).showTree})
    } else if (name === 'office-business' && venue.pane === 'employment' && !prompt && !phone) {
      venue.officeBusiness = button.dataset.officeBusiness ?? 'all'
      venue.officeEmployer = ''
      clearOfficeInspection()
    } else if (name === 'close-office-details' && venue.pane === 'employment' && !prompt && !phone) {
      const previous = venue.selection
      venue.selection = null
      venue.result = ''
      dismissVenueFeedback()
      render()
      focusOfficeJob(board,previous)
      return
    } else if (name === 'career-category' && !prompt && !phone) {
      const nextCategory = button.dataset.category ?? null
      if (venue.pane === 'employment' && (venue.category ?? 'all') === nextCategory) return
      venue.category = nextCategory
      if (venue.pane === 'employment') clearOfficeInspection()
      else {
        if (venue.pane === 'uni') universityView.update(controllerSeatScope(room),{category:venue.category})
        venue.selection = null
        venue.result = ''
        const catalog = board.querySelector('.career-catalog')
        if (catalog) catalog.scrollTop = 0
      }
    } else if ((course || job) && !prompt && !phone) {
      venue.selection = job && job === venue.selection ? null : course ?? job ?? null
      venue.result = ''
      venue.feedback = undefined
      clearGreeting()
      if (course && button.hasAttribute('data-course-prerequisite')) {
        venue.category = courseInspectionCategory(player,venue.category,course)
        universityView.update(controllerSeatScope(room),{category:venue.category})
        render()
        focusInspectedCourse(board,course)
        return
      }
    } else if (application && venue.pane === 'employment' && !prompt && !phone && !busy) {
      const command = officeApplication(player,application)
      if (!command) return
      venue.selection = application
      venue.result = ''
      dismissVenueFeedback()
      void transact(async () => {
        const receipt = await playerAction(command)
        if (venue.pane === 'employment') {
          venue.result = receipt.message
          venue.feedback = applicationFeedback(application,receipt)
        }
        sound.actionCue(receipt,receipt.hired || receipt.raised ? 'gotjob' : 'nojob')
      })
      return
    } else if (study && venue.pane === 'uni' && !prompt && !phone && !busy) {
      const command = studyCommand(player,study)
      if (!command) return
      const visit = venue
      const prerequisite = button.hasAttribute('data-study-prerequisite')
      if (!prerequisite) visit.selection = study
      const selected = visit.selection ?? study
      void transact(async () => {
        const receipt = await playerAction(command)
        if (venue !== visit || snapshot?.player?.id !== player.id) return
        visit.result = receipt.message
        if ((receipt.amount ?? 0) > 0) say(purchaseQuip('uni',command.course))
      }).then(()=>{
        if (venue === visit) focusStudyButton(board,study,prerequisite,selected)
      })
      return
    }
    else if (name === 'dismiss-greeting') dismissVenueFeedback()
    else if (name === 'dismiss-news-inspector' && venue.pane === 'news' && !prompt && !phone) {
      const origin = venue.newsResult?.type ?? venue.selection
      venue.selection = null
      venue.newsResult = undefined
      render()
      focusNewsAction(board,origin)
      return
    }
    else if (name === 'dismiss-retail-details') {
      const origin = venue.selection
      venue.selection = null
      venue.retail.revision++
      render()
      if (venue.belongings && origin) board.querySelector<HTMLElement>(`[data-owned="${CSS.escape(origin)}"]`)?.focus({preventScroll:true})
      else focusRetailRow(board,origin)
      return
    }
    else if (name === 'dismiss-retail-error') venue.retail.error = ''
    else if (name === 'dismiss-result') {
      const origin = venue.retail.outcome?.kind
      venue.retail.outcome = undefined
      venue.result = ''
      venue.resultArt = ''
      venue.homeScene = undefined
      if (origin) {
        render()
        focusRetailAction(board,origin)
        return
      }
    } else if (name === 'belongings' && player.location === player.home) {
      venue.belongings = true
      venue.category = belongingsCategories.find(name=>name===button.dataset.belongingsCategory) ?? 'All'
      venue.homeScene = undefined
      venue.selection = null
      venue.result = ''
    } else if (name === 'back-apartment') {
      venue.belongings = false
      venue.selection = null
      venue.result = ''
    } else if (name?.startsWith('belongings-category-')) {
      venue.category = belongingsCategories[Number(name.slice('belongings-category-'.length))]
      venue.selection = null
      venue.result = ''
    } else if (name === 'eat-stock' || name === 'discard-stock') {
      void transact(async () => {
        const receipt = await playerAction({type:name === 'eat-stock' ? 'eatStock' : 'discardStock',entry:Number(button.dataset.entry)})
        venue.result = receipt.message
        venue.resultArt = ''
        venue.homeScene = undefined
      })
      return
    } else if (name === 'use-gear' || name === 'choose-costume') {
      const item = button.dataset.gear ?? button.dataset.costume
      if (!item || !venue.belongings || busy || prompt) return
      void transact(async () => {
        const receipt = await playerAction({type:name === 'use-gear' ? 'useGear' : 'chooseCostume',item,quoteVersion:player.version})
        venue.result = receipt.message
      })
      return
    } else if (name?.startsWith('category-') && venue.pane && !prompt && !phone) {
      const next = venueCategories(venue.pane,player)[Number(name.slice(9))]
      if (!next || next === venue.category) return
      const shared = isRetailSubview(venue.pane,venue.category,bankOpen) && isRetailSubview(venue.pane,next,bankOpen)
      const transition = retailCategoryChange(player,venue.category,next,venue.selection,venue.preview)
      venue.category = next
      venue.selection = shared ? transition.selection : null
      venue.preview = shared && venue.pane !== 'cinema' ? transition.preview : 0
      clearRetailInspection(venue.retail,shared)
      venue.result = ''
      if (!venue.retail.outcome) venue.resultArt = ''
      const catalog = board.querySelector('.retail-items')
      if (catalog) catalog.scrollTop = 0
    } else if (chooseItem && venue.pane && !prompt && !phone && !busy) {
      const review = reviewPurchase(player,chooseItem)
      if (review?.item.packs?.length || review?.item.quantities?.length) prompt = review
    } else if (retailItem && venue.pane && !prompt && !phone && !busy) {
      const command = retailPurchase(player,retailItem,Boolean(storeItem))
      if (command) buyRetail(command,player)
      return
    } else if (name === 'confirm-buy' && prompt?.kind === 'buy') {
      if (busy) return
      const command = purchaseCommand(prompt)
      prompt = null
      buyRetail(command,player)
      return
    } else if ((name === 'rideshare-retry' || name === 'rideshare-alternate') && prompt?.kind === 'rideshare-missed' && player.minutes) {
      transport = name === 'rideshare-retry' ? 'rideshare' : 'walk'
      prompt = {kind:'travel',destination:prompt.destination,tip:10}
    } else if (name === 'confirm-travel' && prompt?.kind === 'travel') {
      const {quote} = reviewedTrip(player,game.town,prompt.destination,selectedTravelMode(player,transport),prompt.tip)
      startTrip(quote)
      return
    } else if (name === 'interrupt' && player.trip) {
      if (busy || player.trip.hold) return
      const tripId = player.trip.id
      const routeRevision = tripRevision(player.trip)
      interruptedTrip = tripId
      void transact(async () => {
        const receipt = await playerAction({type:'interruptTravel',tripId,routeRevision})
        if (receipt.arrived && snapshot?.player?.phase === 'playing') showVenue(receipt.arrived)
      })
      return
    } else if (name === 'close-venue') {
      if (!prompt && !phone && !player.trip) void closeVenue()
      return
    } else if (name === 'end' || name === 'work' || name === 'work-for-week' || name === 'garbage' || name === 'relax' || name === 'relax-for-week') {
      if (busy || prompt || phone || player.trip) return
      const type = name === 'end' ? 'endWeek'
        : name === 'work-for-week' ? 'workForWeek' : name === 'relax-for-week' ? 'relaxForWeek' : name
      const visit = venue
      const revision = venue.retail.revision
      const retailAction = venue.pane && isRetailSubview(venue.pane,venue.category,bankOpen) &&
        (name === 'work' || name === 'work-for-week' || name === 'garbage') ? name : undefined
      void transact(async () => {
        const receipt = await playerAction({type})
        if (venue !== visit) return
        if (type === 'endWeek') {
          clearGreeting()
          venue = emptyVenue()
        } else {
          const cue = type === 'work' || type === 'workForWeek' ? 'work'
            : type === 'relax' || type === 'relaxForWeek' ? 'relax' : 'eatgarbage'
          sound.actionCue(receipt,cue)
          if (retailAction && venue.retail.revision === revision) {
            venue.retail.revision++
            venue.selection = null
            venue.result = ''
            venue.resultArt = type === 'garbage' ? 'garbage-can' : ''
            venue.retail.error = ''
            venue.retail.outcome = retailResult(retailAction,receipt,player.minutes - (snapshot?.player?.minutes ?? player.minutes))
          } else if (!retailAction) {
            if (venue.pane === 'news') {
              venue.selection = null
              venue.newsResult = undefined
              clearGreeting()
            }
            venue.result = receipt.message
            venue.resultArt = type === 'garbage' ? 'garbage-can' : ''
            if (venue.pane === 'slum' || venue.pane === 'gated' || venue.pane === 'west-park' || venue.pane === 'river-park') {
              venue.homeScene = receipt.ok ? homeActionResult(type,player,snapshot?.player ?? undefined) : undefined
              venue.homeComputerOpen = false
            }
          }
        }
      })
      return
    }
  } else return
  if (!priorReview && prompt) travelFocus.open(button)
  render()
})

function backFromStats() {
  statsPanel = false
  render()
  board.querySelector<HTMLButtonElement>('.phone [data-action="phone-stats"]')?.focus()
}

document.addEventListener('keydown',event => {
  if (event.key !== 'Escape' || event.repeat) return
  if (event.target instanceof Element && event.target !== document.body && !board.contains(event.target)) return
  const bulletinClose = board.querySelector<HTMLButtonElement>('[data-action="continue-turn-bulletin"]')
  if (bulletinClose) {
    event.preventDefault()
    bulletinClose.click()
    return
  }
  if (canPlay(snapshot) && dismissOpeningCard(board,event)) return
  if (snapshot?.role === 'host' && tvControlsOpen && !prompt) {
    tvControlsOpen = false
    render()
    board.querySelector<HTMLElement>('.tv-controls-icon')?.focus({preventScroll:true})
    event.preventDefault()
    return
  }
  if (snapshot?.role === 'host' && !prompt && hostNews.handle('close-public-news')) {
    event.preventDefault()
    return
  }
  if (newspaper) newspaper = undefined
  else if (prompt) {
    event.preventDefault()
    travelFocus.cancel()
    prompt = null
  }
  else if (snapshot?.player?.trip?.hold) {
    event.preventDefault()
    travelFocus.cancel()
    const command = redirectCommand(snapshot.player.trip,'cancelRedirect')!
    void transact(async () => { await playerAction(command) })
    return
  }
  else if (deliveryPage) deliveryPage = null
  else if (hiringChannel) hiringChannel = null
  else if (!phone && bankOpen && (venue.homeComputerOpen || venue.pane === 'library')) {
    bankOpen = false
    if (venue.pane === 'library') {
      venue.category = venueCategories(venue.pane,snapshot?.player)[0] ?? null
      venue.selection = null
    }
  }
  else if (!phone && venue.homeComputerOpen) venue.homeComputerOpen = false
  else if (management) management = false
  else if (destinationPanel) destinationPanel = false
  else if (recap) recap = false
  else if (settings) settings = false
  else if (housingPanel) housingPanel = false
  else if (transportPanel) transportPanel = false
  else if (statsPanel) {
    event.preventDefault()
    backFromStats()
    return
  }
  else if (phone) phone = false
  else if (venue.pane && board.querySelector<HTMLButtonElement>('.home-inspector-header .close')) {
    event.preventDefault()
    board.querySelector<HTMLButtonElement>('.home-inspector-header .close')?.click()
    return
  }
  else if (venue.feedback || venue.greeting) dismissVenueFeedback()
  else if (venue.pane && canPlay(snapshot) && !busy) {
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
      venue.selection = null
      if (venue.pane === 'pawn') venue.pawnDraft = undefined
      render()
      if (opener) board.querySelector<HTMLButtonElement>(`.venue ${opener}`)?.focus({preventScroll:true})
      return
    }
    void closeVenue()
    return
  }
  else return
  render()
})

window.setInterval(() => {
  if (presentation.reducedMotion || !venue.pane || venue.selection || prompt || phone || deliveryPage || venue.resultArt ||
      venue.retail.purchasedPreview || venue.retail.outcome) return
  if (venue.belongings) {
    rotateBelongingsPreview(board)
    return
  }
  const player = snapshot?.player
  if (venue.pane === 'cinema') {
    if (!player || cinemaProgram(player,venue.category,null,venue.preview).count < 2) return
    venue.preview++
    render()
    return
  }
  const group = player ? retailOffers(player,venue.category) : []
  const image = board.querySelector<HTMLImageElement>('.item-art')
  if (!image || group.length < 2) return
  const offer = group[++venue.preview % group.length]
  image.src = retailOfferImage(offer,venue.pane)
  image.alt = offer.item.name
},2400)

presentation.watch(refreshPresentation)
function renderController() {
  if (snapshot?.role === 'player') render()
}
small.addEventListener('change',renderController)
mapShortcutPlacement.addEventListener('change',renderController)
window.addEventListener('resize',()=>sizeHostSetup())
render()
if (!menuRequested) {
  void readSession().then(reply => {
    if (reply.snapshot) {
      const room = reply.snapshot
      if (room.role === 'host' && room.game?.phase === 'over') return
      update(room)
      connect()
      if (returningFromTV && room.role === 'host') {
        void request<{hostControls:boolean;snapshot:{code:string}}>('/api/display').then(display=>{
          if (display.hostControls && display.snapshot.code === snapshot?.code && snapshot.role === 'host') {
            tvRoom = snapshot.code
            render()
          }
        }).catch(()=>undefined)
      }
    }
  }).catch(() => {
    void request<Reply>('/api/recovery').then(reply => {
      if (reply.snapshot) {
        update(reply.snapshot)
        connect()
      } else if (reply.pending) {
        approval = true
        render()
        followApproval()
      }
    }).catch(() => undefined)
  })
}
