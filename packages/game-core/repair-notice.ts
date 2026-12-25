import {money} from './currency.ts'

export function repairNotice(incident:string, amount:number) {
  return amount > 0
    ? `${incident} You spent ${money(amount)} to repair it.`
    : `${incident} It was repaired at no charge.`
}
