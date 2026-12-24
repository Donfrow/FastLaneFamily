import {escape} from './ui-assets.ts'
import {isV23} from './release.ts'

// Route speech taps through the same action and turn checks as the visible X.
export function boardButton(target:Element) {
  if (isV23()) {
    const bubble = target.closest('.greeting')
    if (bubble) {
      const dismiss = bubble.querySelector<HTMLButtonElement>('button[data-action="dismiss-greeting"]')
      // Feedback restoration uses the focused X to find the originating job or treatment.
      if (bubble.hasAttribute('data-venue-feedback')) dismiss?.focus({preventScroll:true})
      return dismiss
    }
  }
  return target.closest<HTMLButtonElement>('button')
}

export const action = (command:string, name:string, extra = '') =>
  `<button type="button" data-action="${command}" ${extra}>${name}</button>`

const calendar = `<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
  <rect x="3" y="5" width="18" height="16" rx="2"/>
  <path d="M7 2v6m10-6v6M3 10h18M6 14h2m3 0h2m3 0h2M6 18h2m3 0h2m3 0h2"/>
</svg>`

export function weeklyActions(single:string, command:string, label:string, extra:string, title = label) {
  return `<div class="weekly-actions">${single}${action(command,calendar,
    `aria-label="${escape(label)}" title="${escape(title)}" ${extra}`)}</div>`
}

export const close = (command:string, name:string) =>
  action(command,'×',`class="close" aria-label="${name}"`)
export const heading = (title:string, command:string, label:string) =>
  `<header class="panel-header"><h2>${title}</h2>${close(command,label)}</header>`

export function mobilePicker(label:string,options:readonly (readonly [string,string])[],selected?:string|null) {
  return `<label class="mobile-venue-picker">${escape(label)}<select data-venue-picker>
    ${selected == null ? '<option value="" selected disabled>Choose an option</option>' : ''}
    ${options.map(([value,name])=>`<option value="${escape(value)}"${value === selected ? ' selected' : ''}>${escape(name)}</option>`).join('')}
    </select></label>`
}

export function chooseMobileVenueOption(select:HTMLSelectElement) {
  if (!select.hasAttribute('data-venue-picker')) return false
  select.parentElement?.previousElementSibling?.querySelector<HTMLButtonElement>(
    `button[data-picker-option="${CSS.escape(select.value)}"]`)?.click()
  return true
}

export function restoreSelectFocus(select:HTMLSelectElement|null) {
  if (select && !matchMedia('(any-pointer: coarse)').matches) select.focus({preventScroll:true})
}

export function venueScenery(src:string,alt:string,className:string,dismissLabel?:string,dismissAction = 'dismiss-result') {
  const image = `<img class="${className}" src="${src}" alt="${escape(alt)}">`
  return dismissLabel ? action(dismissAction,image,`class="venue-scenery-dismiss" aria-label="${escape(dismissLabel)}"`) : image
}
export function ambientVenueGreeting(greeting?:string|null) {
  return greeting ? `<div class="greeting ambient-greeting">${close('dismiss-greeting','Dismiss greeting')}
    <span>${escape(greeting)}</span></div>` : ''
}
