import type {coffeeStudyProjection} from '../../packages/game-core/retail.ts'

export type Caffeine = ReturnType<typeof coffeeStudyProjection>

export function coffeeStudyInfo(caffeine:Caffeine,comprehensive:boolean) {
  if (!comprehensive) return '<p>Coffee improves study time. Each consecutive week you drink coffee, it becomes less effective.</p>'
  const next = caffeine.nextCupMinutes
  return `<section class="coffee-study-info" aria-label="Caffeine and study">
    <p>The first cup saves up to 90, 60 and 30 minutes on your next three books or course levels, then up to 15 minutes on each later study action that week.</p>
    <p>Another cup restarts the sequence. The second cup has two-thirds strength and the third has one-third. A caffeine crash ends the boost from the fourth cup onward.</p>
    <p>Caffeine saves at most half the study time after other discounts. From the third consecutive week, tolerance reduces each step by five minutes, down to five minutes before the crash. A week without caffeine restores five minutes and resets the streak.</p>
    <p>${next ? `Your next cup can save up to ${next} minutes on the first study action.` : 'Your next cup gives no study boost this week.'}</p>
  </section>`
}

export function caffeineReceipt(message:string,before:Caffeine|undefined,after:Caffeine|undefined,showMinutes:boolean) {
  if (!before || !after || after.cups <= before.cups) return message
  if (!after.refreshedMinutes) return `${message} Caffeine crash. Coffee gives no study boost for the rest of this week.`
  const effect = after.cups > 1 ? 'Caffeine crash weakens the refreshed boost.' : 'Caffeine ready for your next study action.'
  return `${message} ${effect}${showMinutes ? ` Save up to ${after.refreshedMinutes} minutes on your next study action.` : ''}`
}
