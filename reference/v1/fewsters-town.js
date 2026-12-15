'use strict';

const WORLD = {width: 1500, height: 830};

const districts = [
  {id:'west', name:'West End', color:'#dce8d4', x:25, y:255, width:424, height:283},
  {id:'main', name:'Main Street', color:'#eee0c8', x:493, y:321, width:503, height:247},
  {id:'night', name:'South End', color:'#e3dac7', x:218, y:648, width:731, height:149},
  {id:'campus', name:'Campus & Civic', color:'#d7e4e4', x:482, y:24, width:557, height:241},
  {id:'retail', name:'Retail Park', color:'#e7e4cf', x:1072, y:299, width:400, height:263},
  {id:'industry', name:'Industrial District', color:'#d4ddda', x:1067, y:567, width:408, height:230}
];

const locations = [
  ['slum', 'Slum Lord Apartments', 'Slum Lord Apts.', 'home', 100, 335, 'west'],
  ['dollar', 'Dollarish', 'Dollarish', 'shop', 372, 335, 'west'],
  ['pawn', 'Pawn Again', 'Pawn Again', 'shop', 100, 474, 'west'],
  ['liquor', 'Hops and Scotch', 'Hops and Scotch', 'liquor', 225, 474, 'west'],
  ['west-park', 'West End Park', 'West End Park', 'park', 363, 474, 'west'],

  ['corner', 'Corner Stop Convenience', 'Corner Stop', 'convenience', 555, 395, 'main'],
  ['poutine', 'Poutine Palace', 'Poutine Palace', 'food', 795, 395, 'main'],
  ['tavern', 'BJ’s Tavern', 'BJ’s Tavern', 'tavern', 922, 395, 'main'],
  ['threads', 'Threads', 'Threads', 'shop', 555, 516, 'main'],
  ['cinema', 'Cinemeh', 'Cinemeh', 'fun', 676, 516, 'main'],
  ['bank', 'Trusty Dollars Bank', 'Trusty Dollars Bank', 'office', 795, 516, 'main'],
  ['news', 'Cry Blame Compensate News', 'CBC News', 'office', 922, 516, 'main'],

  ['south-market', 'Knechtel’s Market', 'Knechtel’s Market', 'shop', 305, 736, 'night'],
  ['employment', 'Employment Office', 'Employment Office', 'office', 470, 736, 'night'],
  ['casino', 'Lucky Strike Casino', 'Lucky Strike Casino', 'fun', 650, 736, 'night'],
  ['bare', 'Bare Necessities Strip Club', 'Bare Necessities Strip Club', 'fun', 850, 736, 'night'],

  ['gated', 'Gated Community Apartments', 'Gated Community', 'home', 559, 107, 'campus'],
  ['uni', 'Bovine University', 'Bovine University', 'school', 710, 107, 'campus'],
  ['techno', 'Techno Bros Inc.', 'Techno Bros Inc.', 'office', 844, 107, 'campus'],
  ['hospital', 'Please Wait General', 'Please Wait General', 'hospital', 974, 107, 'campus'],
  ['library', 'Magic Bullet Book Repository', 'Magic Bullet Book Repository', 'school', 620, 215, 'campus'],
  ['pizza', 'High Ground Coffee', 'High Ground Coffee', 'food', 810, 215, 'campus', 'Upscale café.\nWork at Tom Hurtin’s, Poutine Palace, or BJ’s Tavern counts toward the Barista experience requirement.'],
  ['river-park', 'Riverside Park', 'Riverside Park', 'park', 965, 215, 'campus'],

  ['wally', 'Wallymart', 'Wallymart', 'shop', 1139, 377, 'retail'],
  ['best', 'Best Buyish', 'Best Buyish', 'shop', 1273, 377, 'retail'],
  ['dave', 'Discount Dave’s Appliances', 'Discount Dave’s', 'shop', 1405, 377, 'retail'],
  ['tom', 'Tom Hurtin’s', 'Tom Hurtin’s', 'food', 1139, 502, 'retail'],
  ['bulk', 'Bulkco', 'Bulkco', 'depot', 1267, 502, 'retail'],
  ['bud', 'Budtenders', 'Budtenders', 'shop', 1405, 502, 'retail'],

  ['leaky', 'Leaky Valve Chemical', 'Leaky Valve Chemical', 'industry', 1145, 734, 'industry'],
  ['box-factory', 'Box Factory', 'Box Factory', 'industry', 1255, 734, 'industry', 'Cardboard packaging factory.'],
  ['cracker-factory', 'Cracker Factory', 'Cracker Factory', 'industry', 1255, 690, 'industry', 'Cracker bakery and packing plant.'],
  ['hernias-lumber', "Hernia's Lumber", "Hernia's Lumber", 'shop', 1145, 631, 'industry', 'Lumber store and yard.'],
  ['warehouse', 'Fulfillment Centre #4', 'Fulfillment #4', 'depot', 1395, 734, 'industry']
].map(([id, name, label, type, x, y, district, activity]) => ({id, name, label, type, x, y, district, activity}));

const parkRelaxation = {
  happiness: 2,
  parks: {
    'west-park': {muggingChance: 0.25, cashLoss: 20},
    'river-park': {muggingChance: 0, cashLoss: 0}
  }
};

const foodRules = {
  takeoutVenue: 'poutine',
  market: 'south-market',
  packSizes: [1, 2, 4],
  fridgeCapacity: 2,
  pantryCapacity: 4,
  missedMealTicks: 12,
  missedMealHealthLoss: 8
};

const housingRules = {
  slum: {rent:1120, happiness:0},
  gated: {rent:1300, happiness:3},
  rentWeeks: 4,
  graceWeeks: 6,
  rentSurcharge: 0.2,
  parkHome: 'west-park',
  theftChance: 0.8
};

// Junctions route travel and draw roads without adding clickable locations.
const junctions = [
  {id:'west-end-junction', x:283, y:474},
  {id:'ring-nw', x:470, y:285},
  {id:'ring-west', x:470, y:395},
  {id:'ring-sw', x:470, y:605},
  {id:'ring-north', x:745, y:285},
  {id:'ring-ne', x:1019, y:285},
  {id:'ring-east', x:1019, y:395},
  {id:'ring-se', x:1019, y:605},
  {id:'ring-south', x:748, y:605},
  {id:'night-junction', x:748, y:736},
  {id:'plant-approach', x:1335, y:603},
  {id:'retail-freight', x:1170, y:604},
  {id:'industry-upper-west', x:1090, y:631},
  {id:'industry-upper-east', x:1320, y:631},
  {id:'industry-middle-west', x:1090, y:690},
  {id:'industry-middle-east', x:1320, y:690},
  {id:'industry-lower-east', x:1320, y:734}
];

const edgeId = (a, b) => [a, b].sort().join(':');
// Road anchors shared by the city atlas, district plan, and the VGA map.
const industryCityStops = {
  'industry-upper-west':[80, 527/710*100], 'hernias-lumber':[905/1080*100, 527/710*100],
  'industry-upper-east':[991/1080*100, 527/710*100],
  'industry-middle-west':[80, 587/710*100], 'cracker-factory':[902/1080*100, 587/710*100],
  'industry-middle-east':[991/1080*100, 587/710*100],
  'industry-corner':[80, 652/710*100], leaky:[903/1080*100, 652/710*100],
  'box-factory':[954/1080*100, 652/710*100], 'industry-lower-east':[991/1080*100, 652/710*100],
  warehouse:[1036/1080*100, 652/710*100]
};
const industryDistrictStops = {
  'industry-upper-west':[182/864*100, 210/680*100], 'hernias-lumber':[296/864*100, 210/680*100],
  'industry-upper-east':[615/864*100, 210/680*100],
  'industry-middle-west':[182/864*100, 400/680*100], 'cracker-factory':[310/864*100, 400/680*100],
  'industry-middle-east':[615/864*100, 400/680*100],
  'industry-corner':[182/864*100, 585/680*100], leaky:[310/864*100, 585/680*100],
  'box-factory':[500/864*100, 585/680*100], 'industry-lower-east':[615/864*100, 585/680*100],
  warehouse:[743/864*100, 585/680*100]
};
const industryRoads = [
  ['retail-freight','industry-upper-west',1,'freight'],
  ['industry-upper-west','hernias-lumber',1,'road'],
  ['hernias-lumber','industry-upper-east',3,'road'],
  ['industry-upper-west','industry-middle-west',1,'freight'],
  ['industry-upper-east','industry-middle-east',3,'road'],
  ['industry-middle-west','cracker-factory',2,'road'],
  ['cracker-factory','industry-middle-east',2,'road'],
  ['industry-middle-east','industry-lower-east',3,'road'],
  ['leaky','box-factory',3,'service'],
  ['box-factory','industry-lower-east',3,'service'],
  ['industry-lower-east','warehouse',2,'service']
];
const roads = [
  ['ring-nw','ring-west',2,'ring'], ['ring-west','ring-sw',3,'ring'],
  ['ring-nw','ring-north',4,'ring'], ['ring-north','ring-ne',4,'ring'],
  ['ring-ne','ring-east',2,'ring'], ['ring-east','ring-se',3,'ring'],
  ['ring-se','ring-south',4,'ring'], ['ring-south','ring-sw',4,'ring'],

  ['slum','dollar',2,'home'], ['slum','pawn',2,'home'],
  ['pawn','liquor',1], ['liquor','west-end-junction',1], ['dollar','west-end-junction',2],
  ['west-end-junction','west-park',1], ['dollar','west-park',2],
  ['dollar','ring-west',2], ['west-end-junction','ring-sw',3],

  ['ring-west','corner',1], ['corner','poutine',2], ['poutine','tavern',1],
  ['corner','threads',2], ['poutine','cinema',3], ['poutine','bank',2], ['tavern','news',2],
  ['threads','cinema',1], ['cinema','bank',1], ['bank','news',1],
  ['ring-sw','threads',2], ['ring-east','tavern',1], ['ring-se','news',2],
  ['bank','ring-south',2],

  ['ring-sw','employment',5], ['ring-south','night-junction',2],
  ['south-market','employment',2], ['employment','casino',3],
  ['night-junction','casino',1], ['night-junction','bare',1],
  ['bare','ring-se',3],

  ['gated','uni',2,'home'], ['gated','library',2,'home'], ['uni','techno',2],
  ['techno','hospital',1], ['hospital','river-park',2],
  ['library','pizza',2], ['pizza','techno',2], ['library','ring-north',2],
  ['pizza','ring-ne',2], ['pizza','uni',1],
  ['pizza','river-park',1], ['river-park','ring-ne',2],

  ['ring-east','wally',2,'bridge','North Bridge'], ['wally','best',1], ['best','dave',1],
  ['wally','tom',2], ['tom','bulk',1], ['best','bulk',2], ['bulk','bud',2], ['dave','bud',2],
  ['ring-se','retail-freight',2,'bridge','South Bridge'],
  ['bulk','retail-freight',2],

  ['bud','plant-approach',3,'freight'], ['plant-approach','leaky',5,'freight'],
  ['industry-middle-west','leaky',1,'freight'], ...industryRoads
].map(([a, b, ticks, kind = 'road', name]) => ({id: edgeId(a, b), a, b, ticks, kind, name}));

const scenes = {
  clear: {title:'None', info:'', closed:[]},
  protest: {title:'Main Street protest', info:'The west entrance at Corner Stop is closed. Use the outer ring or approach from the south.', closed:[edgeId('ring-west','corner')]},
  bridge: {label:'North Bridge protest', title:'North Bridge closed', info:'A protest blocks the crossing. Use South Bridge.', closed:[edgeId('ring-east','wally')]},
  picket: {label:'Warehouse picket', title:'Warehouse access closed', info:'A picket blocks the service road to Fulfillment Centre #4.', closed:[edgeId('industry-lower-east','warehouse')]}
};
