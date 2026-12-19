import {close} from './ui-controls.ts'
import './weekly-notice.css'

export const weeklyNoticePage = '.weekly-notice-page'

export function weeklyNotice(title:string,command:string,dismiss:string,body:string,theme = '') {
  return `<aside class="weekly-notice-card private ${theme}" aria-labelledby="weekly-notice-title" data-weekly-notice="${command}">
    <header><h2 id="weekly-notice-title">${title}</h2>${close(command,dismiss)}</header>
    <div class="weekly-notice-page" tabindex="0">${body}</div>
  </aside>`
}
