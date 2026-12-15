import {escape} from './ui-assets.ts'

export function employerSearchField(name:string,value:string) {
  return `<label>Search employers <input type="search" name="${name}" value="${escape(value)}" maxlength="80" autocomplete="off"></label>`
}

export function matchesEmployer(employer:string,query:string) {
  const name = employer.toLocaleLowerCase('en-CA')
  const pattern = query.trim().toLocaleLowerCase('en-CA')
  if (!pattern.includes('*') && !pattern.includes('?')) return name.includes(pattern)
  let source = 0
  let target = 0
  let star = -1
  let matched = 0
  while (source < name.length) {
    if (pattern[target] === '?' || pattern[target] === name[source]) {
      source++
      target++
    } else if (pattern[target] === '*') {
      star = target++
      matched = source
    } else if (star >= 0) {
      target = star+1
      source = ++matched
    } else return false
  }
  while (pattern[target] === '*') target++
  return target === pattern.length
}
