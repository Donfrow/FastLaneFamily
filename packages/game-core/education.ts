import registry from './education-data.json' with { type: 'json' }

const tuition = 6000
const degreeCredits = 8
const halfHour = 30
const baseTicks = 16
const extraPrerequisiteTicks = 4

export const studyPercents = [25,50,75,100,125,150,200] as const
export type StudyPercent = typeof studyPercents[number]

export function isStudyPercent(value:unknown): value is StudyPercent {
  return typeof value === 'number' && studyPercents.some(percent => percent === value)
}

export type Education = { levels:Record<string,number> }

export function initialEducation(): Education {
  return {levels:{}}
}

type Course = typeof registry.courses[number]
const courses = registry.courses
const byId = new Map(courses.map(course => [course.id,course]))
const bySubject = new Map(courses.map(course => [course.subject,course]))
const tracks: Record<string,string> = registry.tracks

export const educationTracks = registry.tracks

function prerequisiteDepth(course:Course): number {
  return course.prerequisites.length
    ? 1 + Math.max(...course.prerequisites.map(subject => prerequisiteDepth(bySubject.get(subject)!)))
    : 0
}

const depths = new Map(courses.map(course => [course.id,prerequisiteDepth(course)]))

export function completedSubject(education:Education, subject:string): boolean {
  const course = bySubject.get(subject)
  return Boolean(course && (education.levels[course.id] ?? 0) >= course.levels)
}

export function completedTrack(education:Education, track:string): number {
  return courses.filter(course => course.track === track && completedSubject(education,course.subject)).length
}

export function completedCourses(education:Education): number {
  return courses.filter(course => completedSubject(education,course.subject)).length
}

export function hasDegree(education:Education): boolean {
  return completedCourses(education) >= degreeCredits
}

export function educationScore(education:Education): number {
  const levels = courses.reduce((sum,course) => sum + (education.levels[course.id] ?? 0),0)
  return Math.min(100,levels)
}

export type CourseOffer = {
  id:string
  subject:string
  track:string
  trackName:string
  depth:number
  levels:number
  progress:number
  prerequisites:{id:string; subject:string; complete:boolean}[]
  minutes:number
  price:number
  blocked?:string
}

function offerFor(education:Education, course:Course, cash:number, minutes:number, studyPercent:number,
  study?: (base:number,subject:string)=>number, priceFor?: (base:number)=>number): CourseOffer {
  const progress = education.levels[course.id] ?? 0
  const price = progress ? 0 : priceFor?.(tuition) ?? tuition
  const prerequisites = course.prerequisites.map(subject => ({
    id:bySubject.get(subject)!.id, subject, complete:completedSubject(education,subject),
  }))
  const missing = prerequisites.filter(prerequisite => !prerequisite.complete)
  const blocked = progress >= course.levels ? 'Course completed.'
    : missing.length ? 'Complete ' + missing.map(prerequisite => prerequisite.subject).join(' and ') + ' first.'
    : price > cash ? 'Not enough cash for tuition.'
    : minutes <= 0 ? 'No time left this week.' : undefined
  const scale = isStudyPercent(studyPercent) ? studyPercent : 100
  const base = courseBaseMinutes(course,scale)
  return {
    id:course.id, subject:course.subject, track:course.track, trackName:tracks[course.track],
    depth:depths.get(course.id)!, levels:course.levels, progress, prerequisites,
    minutes:study?.(base,course.subject) ?? base,
    price, blocked,
  }
}

function courseBaseMinutes(course:Course, scale:number) {
  return (baseTicks + course.prerequisites.length * extraPrerequisiteTicks) * halfHour * scale / 100
}

export type CareerStudyRequirements = {subjects:string[];tracks:[string,number][];degree:boolean}

export function careerStudyPlan(education:Education, requirements:CareerStudyRequirements, preferences:{tracks:string[];subjects:string[]},
  studyPercent:number, bookTime:(base:number,subject:string)=>number, priceFor:(base:number)=>number) {
  const completed = courses.filter(course => completedSubject(education,course.subject))
  const planned = new Set(completed.map(course => course.subject))
  const subjects = new Set(requirements.subjects)
  const required = new Map<string,{course:Course;prerequisite:boolean}>()
  function includeRequired(subject:string) {
    const course = bySubject.get(subject)
    if (!course || required.has(subject)) return
    if (!planned.has(subject)) course.prerequisites.forEach(includeRequired)
    required.set(subject,{course,prerequisite:!subjects.has(subject)})
    planned.add(subject)
  }
  subjects.forEach(includeRequired)

  const preferredSubjects = new Set(preferences.subjects)
  const preferredTracks = new Set([...preferences.tracks,...requirements.tracks.map(([track]) => track)])
  for (const subject of subjects) {
    const course = bySubject.get(subject)
    if (course) preferredTracks.add(course.track)
  }
  const progress = (course:Course) => education.levels[course.id] ?? 0
  const remaining = (course:Course,scale:number) => Math.max(0,course.levels-progress(course)) * bookTime(courseBaseMinutes(course,scale),course.subject)
  const options = [...courses].sort((a,b) =>
    Number(progress(b) > 0) - Number(progress(a) > 0) || remaining(a,100) - remaining(b,100) ||
    Number(preferredSubjects.has(b.subject)) - Number(preferredSubjects.has(a.subject)) ||
    Number(preferredTracks.has(b.track)) - Number(preferredTracks.has(a.track)))

  function recommend(count:number,track?:string) {
    const chosen:Course[] = []
    while (chosen.length < count) {
      const course = options.find(candidate => (!track || candidate.track === track) &&
        !planned.has(candidate.subject) && candidate.prerequisites.every(subject => planned.has(subject)))
      if (!course) break
      planned.add(course.subject)
      chosen.push(course)
    }
    return chosen
  }

  const toStudy = [...required.values()].map(({course}) => course).filter(course => progress(course) < course.levels)
  const electives = requirements.tracks.flatMap(([track,total]) => {
    const needed = total - courses.filter(course => course.track === track && planned.has(course.subject)).length
    if (needed <= 0) return []
    const recommended = recommend(needed,track)
    toStudy.push(...recommended)
    return [{track,label:tracks[track] ?? track,needed,recommended:recommended.map(course => course.id)}]
  })
  const degreeNeeded = requirements.degree ? Math.max(0,degreeCredits-planned.size) : 0
  const degreeRecommended = recommend(degreeNeeded)
  toStudy.push(...degreeRecommended)
  const scale = isStudyPercent(studyPercent) ? studyPercent : 100

  return {
    required:[...required.values()].map(({course,prerequisite}) => ({id:course.id,prerequisite})),
    electives,degreeRequired:requirements.degree,degreeNeeded,degreeRecommended:degreeRecommended.map(course => course.id),
    tuition:toStudy.reduce((total,course) => total + (progress(course) ? 0 : priceFor(tuition)),0),
    minutes:toStudy.reduce((total,course) => total + remaining(course,scale),0),
  }
}

export function courseOffer(education:Education, id:string, cash:number, minutes:number, studyPercent:number,
  study?: (base:number,subject:string)=>number, priceFor?: (base:number)=>number) {
  const course = byId.get(id)
  return course ? offerFor(education,course,cash,minutes,studyPercent,study,priceFor) : undefined
}

export function studyLevel(education:Education, offer:CourseOffer): boolean {
  const course = byId.get(offer.id)
  const progress = education.levels[offer.id] ?? 0
  if (!course || offer.blocked || progress !== offer.progress || progress >= course.levels) return false
  education.levels[offer.id] = progress + 1
  return true
}

export function educationView(education:Education, cash:number, minutes:number, studyPercent:number, includeCourses:boolean,
  study?: (base:number,subject:string)=>number, priceFor?: (base:number)=>number, includeRecord = false) {
  const completed = completedCourses(education)
  return {
    score:educationScore(education), completed, degree:completed >= degreeCredits, degreeCredits,
    courses:includeCourses ? courses.map(course => offerFor(education,course,cash,minutes,studyPercent,study,priceFor)) : [],
    record:includeRecord ? courses.flatMap(({id,subject,levels}) => {
      const progress = Math.min(levels,education.levels[id] ?? 0)
      return progress ? [{subject,levels,progress}] : []
    }) : [],
  }
}

