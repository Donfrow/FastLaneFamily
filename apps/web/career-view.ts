import {duration,locationById,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {escape} from './ui-assets.ts'
import {action,close,mobilePicker} from './ui-controls.ts'
import {jobs,officeMinutes} from '../../packages/game-core/index.ts'
import {educationTracks} from '../../packages/game-core/education.ts'
import {matchesEmployer} from './employer-search.ts'
import {workHazardMarkup} from './work-view.ts'
import type {ComprehensiveInfoPreference,JobDisplayPreferences} from './presentation-settings.ts'

type Player = NonNullable<ReturnType<typeof projectPlayer>>
type Course = Player['education']['courses'][number]
type Job = Player['career']['offers'][number]

export function jobVacancyMarkup(job:Job) {
  const status = job.hiringBlock?.includes('permanently closed') ? 'Permanently closed'
    : job.hiringBlock ? 'Temporarily frozen' : job.available ? 'Open' : 'No opening'
  return `<p>Hiring: ${status}</p>${job.nextOpening ? `<p>Next opening: Week ${job.nextOpening}</p>` : ''}`
}
export type CareerTime = 'fast'|'standard'|'slow'
export type LearningOptions = {studyPercent:number;careerTime:CareerTime}
export const defaultLearning:LearningOptions = {studyPercent:100,careerTime:'fast'}
const studyScales = [25,50,75,100,125,150,200]
const careerSpeeds:CareerTime[] = ['fast','standard','slow']

export function readLearning(form:FormData):LearningOptions {
  const percent = Number(form.get('studyPercent'))
  const speed = form.get('careerTime')
  return {
    studyPercent:studyScales.includes(percent) ? percent : defaultLearning.studyPercent,
    careerTime:speed === 'standard' || speed === 'slow' ? speed : 'fast',
  }
}

export function learningControls(options:LearningOptions) {
  return `<div class="learning-controls">
    <label>Education study time <select name="studyPercent">${studyScales.map(value =>
      `<option value="${value}" ${value === options.studyPercent ? 'selected' : ''}>${value}%</option>`).join('')}</select></label>
    <label>Career Time <select name="careerTime">${careerSpeeds.map(value =>
      `<option value="${value}" ${value === options.careerTime ? 'selected' : ''}>${value[0].toUpperCase()+value.slice(1)}</option>`).join('')}</select></label>
    </div>`
}

export function hudAdvancement(player:Player) {
  return `<span class="hud-progress">Education <strong>${player.education.score}</strong></span><span class="hud-progress">Career <strong>${player.career.score}</strong></span>`
}

export function phoneJobAlerts(player:Player) {
  const alerts = player.hiring.betterJobAlerts
  if (!alerts || player.delivery.phone.itemId === 'basic-phone') return ''
  const {enabled,disabled,blocked,jobs} = alerts
  return `<label><input type="checkbox" name="better-job-alerts" ${enabled ? 'checked' : ''} ${disabled ? 'disabled' : ''}> Better job alerts</label>
    ${blocked ? `<p>${escape(blocked)}</p>` : ''}
    ${enabled && jobs.length ? `<ul aria-label="Better job suggestions">${jobs.map(job =>
      `<li>${escape(job.title)} · ${escape(jobVenue(job.venue))} · ${money(job.hourly)}/hour</li>`).join('')}</ul>` : ''}`
}

export const isCareerVenue = (venue:string) => venue === 'uni' || venue === 'employment'
const jobVenue = (venue:string) => locationById.get(venue)?.name ?? venue
const isComplete = (course:Course) => course.progress >= course.levels
const inProgress = (course:Course) => course.progress > 0 && !isComplete(course)

export const defaultUniversityCategory = 'technology'
const universityTabs = [...Object.entries(educationTracks),['progress','In Progress'],['complete','Completed'],['career-plan','Career Plan']]
type UniversityView = {category:string|null;showTree:boolean}
const defaultUniversityView:UniversityView = {category:null,showTree:false}

export function universityPreferences(persistent = false) {
  const views = new Map<string,UniversityView>()
  const storageKey = (scope:string) => 'flf-university:'+scope

  function read(scope:string|undefined):UniversityView {
    if (!scope) return defaultUniversityView
    const cached = views.get(scope)
    if (cached) return cached
    if (persistent) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(storageKey(scope)) ?? 'null') as Partial<UniversityView>|null
        const category = typeof saved?.category === 'string' && universityTabs.some(([id])=>id === saved.category) ? saved.category : null
        const view = {category,showTree:saved?.showTree === true}
        views.set(scope,view)
        return view
      } catch { /* The memory view also works without browser storage. */ }
    }
    return defaultUniversityView
  }

  return {
    read,
    update(scope:string|undefined, update:Partial<UniversityView>) {
      if (!scope) return
      const view = {...read(scope),...update}
      views.set(scope,view)
      if (persistent) {
        try { sessionStorage.setItem(storageKey(scope),JSON.stringify(view)) } catch { /* Keep the memory view. */ }
      }
    },
    clear() { views.clear() },
  }
}

export function universityEntryCategory(player:Player|null|undefined, category:string|null) {
  if (category === 'career-plan' && !player?.career.plan) return defaultUniversityCategory
  return category ?? (player?.career.plan ? 'career-plan' : defaultUniversityCategory)
}

function courseInCategory(course:Course, category:string) {
  if (category === 'progress') return inProgress(course)
  if (category === 'complete') return isComplete(course)
  return category === course.track
}

export function courseInspectionCategory(player:Player,category:string|null,courseId:string) {
  const course = player.education.courses.find(item=>item.id === courseId)
  if (!course) return category
  const {plan} = player.career
  if (category === 'career-plan' && plan) {
    const listed = plan.required.some(item=>item.id === courseId) ||
      plan.electives.some(elective=>elective.recommended.includes(courseId)) ||
      (plan.degreeRequired && plan.degreeNeeded > 0 && plan.degreeRecommended.includes(courseId))
    return listed ? category : course.track
  }
  return courseInCategory(course,category ?? defaultUniversityCategory) ? category : course.track
}

export function focusInspectedCourse(board:HTMLElement,courseId:string) {
  const control = board.querySelector<HTMLButtonElement>(`.course-title[data-course="${CSS.escape(courseId)}"]`)
  control?.focus()
}

function upstreamCourses(selected:Course|undefined,byId:ReadonlyMap<string,Course>) {
  const ids = new Set<string>()
  const visit = (course:Course|undefined) => {
    for (const item of course?.prerequisites ?? []) {
      if (ids.has(item.id) || item.id === selected?.id) continue
      ids.add(item.id)
      visit(byId.get(item.id))
    }
  }
  visit(selected)
  return ids
}

type CareerDisplay = {category:string|null;selection:string|null;showEducationTree?:boolean;showActionTimes?:boolean;
  officeLevel?:string;officeBusiness?:string;officeEmployer?:string;officeHints?:boolean} & Partial<JobDisplayPreferences & ComprehensiveInfoPreference>
type CareerSections = {categories:string;catalog:string;details:string}

export function careerSections(pane:string,player:Player,view:CareerDisplay):CareerSections {
  return pane === 'uni' ? university(player,view) : employment(player,view)
}

function category(id:string, label:string,current:string) {
  return action('career-category',escape(label),`data-category="${escape(id)}" data-picker-option="${escape(id)}" aria-pressed="${current === id}"`)
}

function studyButton(course:Course, prerequisite = false) {
  return action('study-course','Study',`data-study="${escape(course.id)}"${prerequisite ? ' data-study-prerequisite' : ''} aria-label="Study ${prerequisite ? 'prerequisite ' : ''}${escape(course.subject)}"${course.blocked ? ' disabled' : ''}`)
}

function courseRow(course:Course,selected:Course|undefined,prerequisites:Set<string>,reason?:string) {
  const refs = course.prerequisites.map(item => item.id).join(' ')
  return `<div class="course-row" data-course-row="${escape(course.id)}" data-links="${escape(refs)}" style="--depth:${course.depth}">
    ${action('inspect-course',escape(course.subject),`class="course-title" data-course="${escape(course.id)}" aria-pressed="${selected?.id === course.id}"${prerequisites.has(course.id) ? ' data-prerequisite' : ''}`)}
    ${isComplete(course) ? '<span class="course-finished" aria-label="Completed">✓</span>'
      : `<span class="course-level">${course.progress}/${course.levels}</span>${studyButton(course)}`}
    ${reason ? `<small class="plan-course-reason">${escape(reason)}</small>` : ''}
  </div>`
}

function careerPlanCatalog(player:Player,selected:Course|undefined,prerequisites:Set<string>,showTimes:boolean) {
  const {plan,planTarget} = player.career
  if (!plan || !planTarget) return ''
  const byId = new Map(player.education.courses.map(course=>[course.id,course]))
  const group = (label:string, ids:string[],roles?:Map<string,string>) => {
    const rows = ids.flatMap(id=>{
      const course = byId.get(id)
      return course ? [courseRow(course,selected,prerequisites,roles?.get(id) ?? 'Suggested course')] : []
    })
    return rows.length ? `<section class="course-group"><h3>${escape(label)}</h3>${rows.join('')}</section>` : ''
  }
  const roles = new Map(plan.required.map(course=>[course.id,course.prerequisite ? 'Prerequisite' : 'Required for this job']))
  const planned = new Set([...roles.keys(),...plan.degreeRecommended,...plan.electives.flatMap(elective=>elective.recommended)])
  const electiveGroup = (elective:typeof plan.electives[number]) => {
    const alternatives = player.education.courses.filter(course=>course.track === elective.track && !isComplete(course) &&
      !planned.has(course.id) && course.prerequisites.every(item=>item.complete))
    return group(`${elective.label} · ${elective.needed} remaining`,elective.recommended)+
      (alternatives.length ? `<details class="career-alternatives" data-keep-open="career-${escape(elective.track)}"><summary>Other ${escape(elective.label)} courses</summary>
        ${alternatives.map(course=>courseRow(course,selected,prerequisites,'Alternative')).join('')}</details>` : '')
  }
  const explanation = plan.pooledExperience ? 'The listed roles earn points toward each experience requirement.'
    : planTarget.venue === 'bare' ? 'The club counts experience from eligible roles and weeks.'
      : 'The latest 80 work hours receive full weight, the next 80 receive half, and older hours receive one quarter. Related roles may earn partial credit.'
  return `<section class="course-list" aria-label="Career plan for ${escape(planTarget.title)}">
    <div class="item-details"><h3>${escape(planTarget.title)} at ${escape(jobVenue(planTarget.venue))}</h3>
      <p>${plan.educationMet ? 'Education requirements met.' : 'Education requirements outstanding.'}</p>
      ${!plan.educationMet ? `<p>Remaining tuition ${money(plan.tuition)}</p>${showTimes ? `<p>Estimated study time ${duration(plan.minutes)}</p>` : ''}` : ''}
      ${jobRequirementLines('Experience',plan.experience)}
      ${plan.experience.length ? `<p>${explanation}</p>` : ''}
      ${plan.degreeRequired && plan.degreeNeeded ? '<p>Any completed university course counts toward the degree.</p>' : ''}
      ${action('clear-career-plan','Clear career plan')}</div>
    ${group('Required courses and prerequisites',plan.required.map(course=>course.id),roles)}
    ${plan.electives.map(electiveGroup).join('')}
    ${plan.degreeRequired && plan.degreeNeeded ? group(`University Degree · ${plan.degreeNeeded} remaining`,plan.degreeRecommended) : ''}
  </section>`
}

function university(player:Player,view:CareerDisplay):CareerSections {
  const all = player.education.courses
  const byId = new Map(all.map(course=>[course.id,course]))
  const selected = view.selection ? byId.get(view.selection) : undefined
  const current = universityEntryCategory(player,view.category)
  const tracks = Object.entries(educationTracks)
  const condensed = current === 'progress' ? 'In Progress' : current === 'complete' ? 'Completed' : ''
  const treeAvailable = !condensed && current !== 'career-plan'
  const showTree = treeAvailable && Boolean(view.showEducationTree)
  const showTimes = view.showActionTimes ?? true
  const prerequisites = upstreamCourses(selected,byId)
  const visible = all.filter(course=>courseInCategory(course,current))
  const group = (name:string,courses:Course[]) => courses.length ? `<section class="course-group" aria-label="${escape(name)}"><h3>${escape(name)}</h3>
    ${courses.map(course=>courseRow(course,selected,prerequisites)).join('')}</section>` : ''
  const stageNames = ['Start here','Build on the basics','Advanced courses']
  const list = condensed ? group(condensed,visible) : [...tracks].map(([track,name]) => {
    const stages = new Map<number,Course[]>()
    for (const course of visible.filter(course=>course.track === track)) {
      const stage = stages.get(course.depth) ?? []
      stage.push(course)
      stages.set(course.depth,stage)
    }
    if (!stages.size) return ''
    const sections = [...stages].sort(([first],[second])=>first-second).map(([depth,courses]) => {
      const label = stageNames[Math.min(depth,stageNames.length-1)]
      return `<section class="course-stage" aria-label="${label}"><h4>${label}</h4>
        ${courses.map(course=>courseRow(course,selected,prerequisites)).join('')}</section>`
    })
    return `<section class="course-group" aria-label="${escape(name)}"><h3>${escape(name)}</h3>
      ${action('education-tree',showTree ? 'Hide education tree' : 'Show education tree',
        `class="course-tree-toggle" aria-expanded="${showTree}" aria-controls="university-tree-links"`)}${sections.join('')}</section>`
  }).join('')
  const tabs = universityTabs.filter(([id])=>id !== 'career-plan' || player.career.plan)
  const categories = `<nav class="desktop-venue-picker" aria-label="Categories">${tabs.map(([id,name])=>category(id,name,current)).join('')}</nav>
    ${mobilePicker('Category',tabs.map(([id,name])=>[id,name]),current)}
    <label class="career-setting"><input type="checkbox" data-setting="action-times" ${showTimes ? 'checked' : ''}> Show action times</label>
    <p>Education ${player.education.score}${player.education.degree ? ' · Degree earned' : ''}</p>`
  const catalog = current === 'career-plan' ? careerPlanCatalog(player,selected,prerequisites,showTimes) : `<div class="course-list${showTree ? ' show-tree' : ''}">${treeAvailable && list ? `<canvas id="university-tree-links" class="course-links" aria-hidden="true"${showTree ? '' : ' hidden'}></canvas>` : ''}
    ${list || (current === 'progress' ? '<p>No courses in progress.</p>' : '<p>No completed courses yet.</p>')}</div>`
  return {categories,catalog,details:selected ? courseDetails(selected,byId,showTimes) : ''}
}

function courseDetails(course:Course,byId:ReadonlyMap<string,Course>,showTimes:boolean) {
  return `<div class="item-details study-details"><h3>${escape(course.subject)}</h3>
    <p>${isComplete(course) ? 'Completed' : `Level ${course.progress}/${course.levels}`}</p>
    ${isComplete(course) ? '' : `<p>Tuition ${money(course.price)}</p>${showTimes ? `<p>Study time ${duration(course.minutes)}</p>` : ''}`}
    <h4>Prerequisites</h4>
    ${course.prerequisites.length ? `<ul>${course.prerequisites.map(prerequisite => {
      const match = byId.get(prerequisite.id)
      const status = prerequisite.complete ? 'Completed' : match && inProgress(match) ? `${match.progress}/${match.levels} levels` : 'Incomplete'
      return `<li><span>${escape(prerequisite.subject)} · ${status}</span>
        ${action('inspect-course','Inspect',`data-course="${escape(prerequisite.id)}" data-course-prerequisite aria-label="Inspect ${escape(prerequisite.subject)}"`)}
        ${match && !isComplete(match) && !match.blocked ? studyButton(match,true) : ''}
        </li>`
    }).join('')}</ul>` : '<p>None</p>'}
    ${course.blocked && !isComplete(course) ? `<p>${escape(course.blocked)}</p>` : ''}</div>`
}

const officeLevels = [
  {id:'all',label:'All levels',min:1,max:10},
  {id:'entry',label:'Entry Level',min:1,max:1},
  {id:'skilled',label:'Skilled',min:2,max:3},
  {id:'supervisory',label:'Supervisory',min:4,max:5},
  {id:'management',label:'Management',min:6,max:8},
  {id:'executive',label:'Executive',min:9,max:10},
]
const officeBusinesses = [...locationById.values()].sort((first,second)=>first.name.localeCompare(second.name,'en-CA'))

function educationRecord(education:Player['education']) {
  const lines = (completed:boolean) => education.record.filter(course=>(course.progress === course.levels) === completed)
    .map(course=>`<li>${escape(course.subject)} · ${course.progress}/${course.levels} levels</li>`).join('')
  const completed = lines(true)
  const inProgress = lines(false)
  return `<section class="office-education" aria-label="My Education">
    <h3>My Education</h3>
    <p>${education.degree ? 'Degree earned' : `Degree progress · ${education.completed}/${education.degreeCredits} courses`}</p>
    <h4>Completed Courses</h4>${completed ? `<ul>${completed}</ul>` : '<p>No completed courses yet.</p>'}
    <h4>Courses in Progress</h4>${inProgress ? `<ul>${inProgress}</ul>` : '<p>No courses in progress.</p>'}
  </section>`
}

function employment(player:Player,view:CareerDisplay):CareerSections {
  const current = view.category ?? 'all'
  const blind = Boolean(player.career.marketWages)
  // Keep skill hints independent of vacancies, including tooltip and accessibility text.
  const offers = player.career.offers.map(job=>blind ? {...job,blocked:undefined,available:true} : job)
  const level = officeLevels.find(choice=>choice.id === view.officeLevel) ?? officeLevels[0]
  const business = view.officeBusiness ?? 'all'
  const employer = view.officeEmployer ?? ''
  const hints = view.officeHints === true
  const foodExperience = hints && player.career.history.some(entry=>jobs[entry.job]?.industry === 'food')
  const visible = offers.filter(job => job.tier >= level.min && job.tier <= level.max &&
    (business === 'all' || job.venue === business) && matchesEmployer(jobVenue(job.venue),employer))
    .sort((first,second)=>first.hourly-second.hourly || first.title.localeCompare(second.title,'en-CA') ||
      jobVenue(first.venue).localeCompare(jobVenue(second.venue),'en-CA'))
  const selected = visible.find(job => job.id === view.selection)
  const held = jobs[player.job]
  const education = current === 'education'
  const businesses = [{id:'all',name:'All businesses'},...officeBusinesses]
  const categories = `<nav class="office-tabs" aria-label="Employment Office views">
    ${action('career-category','Jobs',`class="office-tab" data-category="all" aria-pressed="${!education}" aria-controls="office-catalog"`)}
    ${action('career-category','<span class="office-control-full">My Education</span><span class="office-control-short" aria-hidden="true">Education</span>',
      `class="office-tab" data-category="education" aria-label="My Education" aria-pressed="${education}" aria-controls="office-catalog"`)}
    </nav>${education ? '' : `<label class="office-hints"><input type="checkbox" name="office-hints" aria-label="Show job hints"${hints ? ' checked' : ''}>
      <span class="office-control-full">Show job hints</span><span class="office-control-short" aria-hidden="true">Hints</span></label>
    <nav class="office-filters" aria-labelledby="office-business-label">
      <div class="tv-office-selection">
        <strong>${escape(businesses.find(location=>location.id === business)?.name ?? businesses[0].name)}</strong>
        <span>Job level</span>
        <strong>${escape(level.label)}</strong>
      </div>
      <h3 id="office-business-label">Businesses</h3>
      <select class="office-level" aria-label="Job level" aria-controls="office-job-list" name="office-job-level">${officeLevels.map(choice=>
        `<option value="${choice.id}"${choice === level ? ' selected' : ''}>${choice.label}</option>`).join('')}</select>
      <ul class="office-businesses">${businesses.map(location=>
        `<li>${action('office-business',escape(location.id === 'all' ? 'All' : location.name),`class="office-business" data-office-business="${escape(location.id)}"
          aria-controls="office-job-list" aria-pressed="${location.id === business}"`)}</li>`).join('')}</ul>
      <label class="office-business-picker">Business
        <select name="office-business" aria-controls="office-job-list">${businesses.map(location=>
          `<option value="${escape(location.id)}"${location.id === business ? ' selected' : ''}>${escape(location.name)}</option>`).join('')}</select>
      </label>
    </nav>`}`
  // Keep one raise request accessible even when the current role is outside the search.
  const showRaise = blind && held?.tier && (education || !visible.some(job=>job.id === player.job))
  const record = `<section class="office-record" aria-labelledby="office-record-title">
    <h3 id="office-record-title">${held?.tier ? 'Current Job' : 'Current Jobs'}</h3>
    ${held?.tier ? `<ul><li>${escape(held.title)} · ${escape(jobVenue(held.venue))} · ${money(player.career.hourly)}/h base</li></ul>` : '<p>Unemployed.</p>'}
    ${showRaise ? raiseButton(held,view.showActionTimes !== false) : ''}</section>`
  const catalog = record + (education ? educationRecord(player.education)
    : `<div class="office-search"><label>Search employers <input type="search" name="office-employer" value="${escape(employer)}"
        maxlength="80" autocomplete="off" aria-controls="office-job-list" aria-describedby="office-search-help"></label>
      <small id="office-search-help">* matches any text. ? matches one character.</small></div>
      <div class="job-list office-job-list" id="office-job-list">${visible.length ? visible.map(job=>
        officeJobCard(job,selected?.id === job.id,hints ? qualificationHint(job,foodExperience) : '',view.showActionTimes !== false,
          blind && job.id === player.job)).join('')
        : '<p class="office-no-jobs">No matching roles.</p>'}</div>`)
  const details = selected ? jobDetails(selected,player.hiring,blind ? {...view,showComprehensiveInfo:false} : view,player.career.planTarget?.id) : '<div id="office-job-inspector" hidden></div>'
  return {categories,catalog,details}
}

function raiseButton(job:Pick<Job,'id'|'title'|'venue'>,showTimes:boolean) {
  const terms = 'In person at the Employment Office' + (showTimes ? ' · Time '+duration(officeMinutes) : '')
  return action('apply-job','Ask for Raise',`class="office-job-apply" data-apply="${escape(job.id)}"
    aria-label="Ask for Raise as ${escape(job.title)} at ${escape(jobVenue(job.venue))}"
    title="${terms}" aria-description="${terms}"`)
}

function officeJobCard(job:Job,expanded:boolean,fit:string,showTimes:boolean,raise:boolean) {
  const id = escape(job.id)
  const employer = escape(jobVenue(job.venue))
  const title = escape(job.title)
  const fullName = `${title} at ${employer}`
  const blocked = job.blocked || !job.available
  const terms = [fit,showTimes ? 'Application time '+duration(officeMinutes) : ''].filter(Boolean).join(' · ')
  return `<article class="office-job-card">
    <div class="office-job-row">
      <h3>${action('office-job',title,`class="office-job-disclosure" data-job="${id}" aria-label="${fullName}"
        aria-expanded="${expanded}" aria-controls="office-job-inspector"`)}</h3>
      ${raise ? raiseButton(job,showTimes) : action('apply-job','Apply',`class="office-job-apply" data-apply="${id}" aria-label="Apply for ${fullName}"
        ${fit ? `data-job-fit="${fit.toLowerCase()}"` : ''}${terms ? ` aria-description="${terms}"` : ''}
        ${job.blocked || terms ? `title="${escape(job.blocked || terms)}"` : ''}${blocked ? ' disabled' : ''}`)}
      <p class="office-job-summary">${employer} · ${money(job.hourly)}/h base${job.blocked ? ` · ${escape(job.blocked)}` : ''}</p>
    </div></article>`
}

function qualificationHint(job:Job,foodExperience:boolean) {
  if (!job.available || job.blocked || job.reapplyWeek || job.club?.blocked ||
      job.education.some(criterion=>!criterion.met) || job.experience.some(criterion=>!criterion.met)) return ''
  const foodWaiver = !foodExperience && jobs[job.id]?.requires?.foodExperienceWaiverChance !== undefined
  return job.club?.possibleWaiver || foodWaiver ? 'Possible' : 'Qualified'
}

function jobRequirementLines(name:string,items:Job['education'],includeEmpty = true) {
  if (!items.length && !includeEmpty) return ''
  return `<h4>${name}</h4>${items.length ? `<ul>${items.map(item =>
    `<li class="${item.met ? 'met' : 'unmet'}">${item.met ? 'Met' : 'Missing'} · ${escape(item.line)}</li>`).join('')}</ul>` : '<p>None</p>'}`
}

export function jobDescriptionMarkup(description:string) {
  return description ? `<p class="job-description">${escape(description)}</p>` : ''
}

export function jobRequirementMarkup(job:Job,includeEmpty = true) {
  const club = job.club
  const requirements = jobRequirementLines('Education',job.education,includeEmpty)+jobRequirementLines('Experience',job.experience,includeEmpty)
    +(club?.experience ? `<p>${escape(club.experience.title)} experience ${Math.floor(club.experience.hours*10)/10}/${club.experience.required}h.</p>` : '')
    +(club?.hireHealth ? `<p>Hiring health ${club.hireHealth}% · Working health ${club.workHealth}%</p>` : '')
  return requirements ? `<div class="job-requirements">${requirements}</div>` : ''
}

export function careerPlanAction(job:Pick<Job,'id'|'education'>,target?:string) {
  if (!job.education.length) return ''
  return target === job.id ? action('go-to-university','Go to Bovine University','data-go="uni"') :
    action('save-career-plan',target ? 'Replace career plan' : 'Plan at Bovine University',`data-plan-job="${escape(job.id)}"`)
}

function jobDetails(job:Job,hiring:Player['hiring'],view:Partial<JobDisplayPreferences & ComprehensiveInfoPreference>,planTarget?:string) {
  const watched = hiring.watched.includes(job.id)
  const club = job.club
  return `<div class="item-details job-details office-job-details" id="office-job-inspector"><header class="office-inspector-header">
    <h3>${escape(job.title)}</h3>${close('close-office-details','Close job details')}</header>
    <p>${escape(jobVenue(job.venue))} · Tier ${job.tier}</p>
    <p>Hourly pay ${money(job.hourly)}</p>
    ${view.showComprehensiveInfo ? jobVacancyMarkup(job) : ''}${view.showJobDescriptions ? jobDescriptionMarkup(job.description) : ''}
    ${workHazardMarkup(job.hazard)}
    ${view.showJobRequirements ? jobRequirementMarkup(job) : ''}
    ${club?.blocked ? `<p>${escape(club.blocked)}</p>` : ''}
    ${job.blocked ? `<p>${escape(job.blocked)}</p>` : ''}
    ${careerPlanAction(job,planTarget)}
    ${hiring.access.watch ? action('watch-job',watched ? 'Stop watching' : 'Watch vacancy',
      `data-watch-job="${escape(job.id)}" aria-pressed="${watched}"${!watched && hiring.watched.length >= hiring.maxWatches ? ' disabled' : ''}`) : ''}</div>`
}

export function studyCommand(player:Player,id:string) {
  const course = player.education.courses.find(item => item.id === id)
  if (!course || course.blocked || isComplete(course)) return
  return {type:'studyCourse',course:id,quoteVersion:player.version} as const
}

export function focusStudyButton(board:HTMLElement,course:string,prerequisite:boolean,selected:string) {
  const source = prerequisite ? '[data-study-prerequisite]' : ':not([data-study-prerequisite])'
  const button = board.querySelector<HTMLButtonElement>(`.venue[data-venue="uni"] button[data-study="${CSS.escape(course)}"]${source}:enabled`)
  if (button) button.focus({preventScroll:true})
  else focusInspectedCourse(board,selected)
}

export function officeApplication(player:Player,id:string) {
  const job = player.career.offers.find(item => item.id === id)
  if (!job || (!player.career.marketWages && (job.blocked || !job.available))) return
  return {type:'applyJob',job:id,quoteVersion:player.version,vacancyVersion:job.version} as const
}

export function focusOfficeJob(board:HTMLElement,job:string|null) {
  if (job) board.querySelector<HTMLButtonElement>(`.office-job-disclosure[data-job="${CSS.escape(job)}"]`)?.focus({preventScroll:true})
}

let courseObserver:ResizeObserver | undefined
export function drawCourseLinks(board:HTMLElement,observe = true) {
  if (observe) courseObserver?.disconnect()
  const canvas = board.querySelector<HTMLCanvasElement>('.course-links:not([hidden])')
  const list = canvas?.parentElement
  const ctx = canvas?.localName === 'canvas' ? canvas.getContext('2d') : null
  if (!canvas || !list || !ctx) return
  const links = [...list.querySelectorAll<HTMLElement>('[data-course-row]')]
  const rows = new Map(links.map(row => [row.dataset.courseRow,row]))
  const draw = () => {
    const bounds = list.getBoundingClientRect()
    if (!observe && (bounds.width > 4096 || bounds.height > 4096)) return
    canvas.width = Math.ceil(bounds.width)
    canvas.height = Math.ceil(bounds.height)
    for (const row of links) {
      const target = row.querySelector<HTMLElement>('.course-title')
      if (!target) continue
      const end = target.getBoundingClientRect()
      for (const prerequisite of row.dataset.links?.split(' ') ?? []) {
        const source = rows.get(prerequisite)?.querySelector<HTMLElement>('.course-title')
        if (!source) continue
        const start = source.getBoundingClientRect()
        const [x1,y1] = [start.left-bounds.left,start.top-bounds.top+start.height/2]
        const [x2,y2] = [end.left-bounds.left,end.top-bounds.top+end.height/2]
        const gutter = Math.max(2,Math.min(x1,x2)-6)
        const highlighted = source.hasAttribute('data-prerequisite') &&
          (target.getAttribute('aria-pressed') === 'true' || target.hasAttribute('data-prerequisite'))
        ctx.strokeStyle = highlighted ? '#ffda71' : '#819b83'
        ctx.lineWidth = highlighted ? 2 : 1
        ctx.beginPath()
        ctx.moveTo(x1,y1)
        ctx.lineTo(gutter,y1)
        ctx.lineTo(gutter,y2)
        ctx.lineTo(x2,y2)
        ctx.stroke()
      }
    }
  }
  draw()
  if (!observe) return
  courseObserver = new ResizeObserver(draw)
  courseObserver.observe(list)
}
