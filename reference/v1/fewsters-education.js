'use strict';

const courseRules = {
  price:60, levelTicks:16, prerequisiteLevelTicks:4, bookDiscountTicks:2, bookTicks:4, degreeCredits:8
};

const educationTracks = {
  technology:'Technology',
  engineering:'Engineering',
  science:'Science',
  healthcare:'Healthcare',
  management:'Management',
  arts:'Arts & Communications'
};

const universityCourses = [
  ['course-programming','Programming Fundamentals','technology'],
  ['book-web','Web Development','technology'],
  ['course-data-structures','Data Structures','technology',['Programming Fundamentals']],
  ['course-databases','Databases','technology',['Programming Fundamentals']],
  ['course-software-testing','Software Testing','technology',['Programming Fundamentals']],
  ['course-operating-systems','Operating Systems','technology',['Programming Fundamentals']],
  ['course-networks','Computer Networks','technology'],
  ['course-cybersecurity','Cybersecurity','technology',['Computer Networks']],
  ['course-cloud','Cloud Computing','technology',['Computer Networks']],
  ['course-architecture','Software Architecture','technology',['Data Structures','Databases']],
  ['course-devops','DevOps','technology',['Operating Systems','Software Testing']],
  ['course-ui-design','User Interface Design','technology',['Web Development']],

  ['book-circuits','Electronics','engineering'],
  ['book-urban','Urban Planning','engineering'],
  ['course-drawing','Engineering Drawing','engineering'],
  ['course-mechanical','Mechanical Systems','engineering',['Engineering Drawing']],
  ['course-maintenance','Industrial Maintenance','engineering',['Mechanical Systems']],
  ['course-process-control','Process Control','engineering',['Electronics']],
  ['course-safety','Plant Safety','engineering'],

  ['book-environment','Environmental Science','science'],
  ['course-general-chemistry','General Chemistry','science'],
  ['course-organic-chemistry','Organic Chemistry','science',['General Chemistry']],
  ['course-industrial-chemistry','Industrial Chemistry','science',['General Chemistry']],
  ['course-biology','Biology','science'],
  ['course-materials','Materials Science','science',['General Chemistry']],

  ['book-nutrition','Nutrition','healthcare'],
  ['course-anatomy','Anatomy','healthcare'],
  ['course-physiology','Physiology','healthcare',['Anatomy']],
  ['course-patient-care','Patient Care','healthcare'],
  ['course-pharmacology','Pharmacology','healthcare',['Physiology']],
  ['course-health-records','Health Records','healthcare'],
  ['course-clinical-assessment','Clinical Assessment','healthcare',['Physiology','Patient Care']],
  ['course-community-health','Community Health','healthcare'],
  ['course-healthcare-operations','Healthcare Operations','healthcare',['Health Records']],

  ['book-accounting','Accounting','management'],
  ['book-logistics','Logistics','management'],
  ['course-leadership','Team Leadership','management'],
  ['course-project-management','Project Management','management',['Team Leadership']],
  ['course-operations','Operations Management','management',['Logistics']],
  ['course-budgeting','Budgeting','management',['Accounting']],
  ['course-human-resources','Human Resources','management'],

  ['book-writing','Creative Writing','arts'],
  ['course-communications','Communications','arts'],
  ['course-editing','Editing','arts',['Creative Writing']]
].map(([id,subject,track,prerequisites=[]])=>({id,subject,track,prerequisites,levels:3+prerequisites.length}));

const universityCourseBySubject=new Map(universityCourses.map(course=>[course.subject,course]));

function courseLevelTicks(course) {
  return courseRules.levelTicks+course.prerequisites.length*courseRules.prerequisiteLevelTicks;
}

function coursePlanForRequirements({subjects,tracks,degree},player,preferredTracks=[],preferredSubjects=[]) {
  const planned=new Set(player.completedCourses);
  const requiredSubjects=new Set(subjects);
  const required=new Map();
  function addRequired(subject) {
    const course=universityCourseBySubject.get(subject);
    if (!course || required.has(subject)) return;
    const complete=player.completedCourses.has(subject);
    if (!complete) course.prerequisites.forEach(addRequired);
    required.set(subject,{course,complete,prerequisite:!requiredSubjects.has(subject)});
    planned.add(subject);
  }
  subjects.forEach(addRequired);

  // Pick only courses whose prerequisites are already finished or in the plan.
  const priority=new Set(preferredSubjects);
  const relevant=new Set(preferredTracks);
  const progress=course=>player.courseProgress.get(course.id)??0;
  const ticks=course=>(course.levels-progress(course))*
    (courseLevelTicks(course)-(player.studied?.has(course.subject)?courseRules.bookDiscountTicks:0));
  const options=universityCourses.slice().sort((a,b)=>
    Number(progress(b)>0)-Number(progress(a)>0) || ticks(a)-ticks(b) ||
    Number(priority.has(b.subject))-Number(priority.has(a.subject)) ||
    Number(relevant.has(b.track))-Number(relevant.has(a.track)));
  function recommend(count,track) {
    const chosen=[];
    while (chosen.length<count) {
      const course=options.find(candidate=>(!track || candidate.track===track) &&
        !planned.has(candidate.subject) && candidate.prerequisites.every(subject=>planned.has(subject)));
      if (!course) break;
      planned.add(course.subject);
      chosen.push(course);
    }
    return chosen;
  }
  const electives=tracks.map(([track,total])=>{
    const credit=universityCourses.filter(course=>course.track===track && planned.has(course.subject)).length;
    const needed=Math.max(0,total-credit);
    return {track,label:educationTracks[track],needed,recommended:recommend(needed,track)};
  }).filter(group=>group.needed);
  const degreeNeeded=degree?Math.max(0,courseRules.degreeCredits-planned.size):0;
  const degreeRecommended=recommend(degreeNeeded);
  const steps=[...required.values()];
  return {
    required:steps,electives,degreeNeeded,degreeRecommended,
    degreeCovered:degree && !degreeNeeded,
    estimateCourses:[
      ...steps.filter(step=>!step.complete).map(step=>step.course),
      ...electives.flatMap(group=>group.recommended),
      ...degreeRecommended
    ]
  };
}

function educationScore(player) {
  const levelsStudied=universityCourses.reduce((total,{id,subject,levels})=>{
    const studied=player.completedCourses.has(subject)?levels:player.courseProgress.get(id)??0;
    return total+studied;
  },0);
  return Math.min(100,levelsStudied);
}

function trackCredits(track,player=state) {
  return universityCourses.reduce((credits,course)=>
    credits+Number(course.track===track && player.completedCourses.has(course.subject)),0);
}
