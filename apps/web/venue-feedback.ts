import type {Receipt} from '../../packages/game-core/index.ts'
import {venuePurchaseLine} from './venue-quip.ts'

export type ConsultationSpeaker = 'doctor' | 'dietician'

export type VenueFeedback =
  | {kind:'application'; job:string; lines:string[]}
  | {kind:'consultation'; speaker:ConsultationSpeaker; lines:string[]}

export function applicationFeedback(job:string, receipt:Receipt):VenueFeedback|undefined {
  if (!receipt.ok) return
  const lines = receipt.hired ? ['Congratulations, you got the job.'] :
    receipt.message.replace(/^Application declined\. /,'')
      .replace(/ (\d+h(?: \d+m)?|\d+m) carries into next week\.$/,'')
      .split(/(?<=\.) (?=Not enough experience\.)/)
  return {kind:'application',job,lines}
}

export function consultationFeedback(speaker:ConsultationSpeaker, receipt:Receipt):VenueFeedback|undefined {
  if (!receipt.ok || !receipt.consultation?.dialogue) return
  const lines = [receipt.consultation.dialogue]
  const quip = venuePurchaseLine('hospital',speaker)
  if (quip && (receipt.amount ?? 0) > 0) lines.push(quip)
  return {kind:'consultation',speaker,lines}
}

export function preserveVenueFeedbackFocus(board:HTMLElement, feedback:VenueFeedback|undefined) {
  const previous = board.querySelector<HTMLButtonElement>('[data-venue-feedback] .close')
  const wasFocused = previous === document.activeElement
  const origin = previous?.closest<HTMLElement>('[data-feedback-opener]')?.dataset
  return () => {
    const next = board.querySelector<HTMLButtonElement>('[data-venue-feedback] .close')
    if (next && (wasFocused || !previous && feedback)) next.focus({preventScroll:true})
    else if (!next && wasFocused && origin?.feedbackOpener && document.activeElement === document.body) {
      const key = origin.venueFeedback === 'consultation' ? 'data-treatment' : 'data-job'
      const selector = `[${key}="${CSS.escape(origin.feedbackOpener)}"]`
      const target = board.querySelector<HTMLButtonElement>(selector+':not(:disabled)') ??
        board.querySelector<HTMLButtonElement>('.venue [data-action="close-venue"]')
      target?.focus({preventScroll:true})
    }
  }
}
