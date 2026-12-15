import {escape} from './ui-assets.ts'

export const action = (command:string, name:string, extra = '') =>
  `<button type="button" data-action="${command}" ${extra}>${name}</button>`
export const close = (command:string, name:string) =>
  action(command,'×',`class="close" aria-label="${name}"`)
export const heading = (title:string, command:string, label:string) =>
  `<header class="panel-header"><h2>${title}</h2>${close(command,label)}</header>`

export function venueScenery(src:string,alt:string,className:string,dismissLabel?:string,dismissAction = 'dismiss-result') {
  const image = `<img class="${className}" src="${src}" alt="${escape(alt)}">`
  return dismissLabel ? action(dismissAction,image,`class="venue-scenery-dismiss" aria-label="${escape(dismissLabel)}"`) : image
}
