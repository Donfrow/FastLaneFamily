'use strict';

const clubRelaxation = {cover:5,price:10,happiness:8};

const clubRules = {
  coatOpenChance: 0.25,
  recentWeeks: 4,
  retailHours: 8,
  foodServiceHours: 16,
  headlinerHours: 40,
  managerHours: 48,
  roles: [
    {
      id:'coat', title:'Coat Check Attendant',
      description:'Check coats, hand out tags, and reunite everyone with their scarves.',
      hourlyCents:875, referenceTicks:16, tipLimit:10, fatigueTicks:2, happiness:-1
    },
    {
      id:'bar-back', title:'Bar Back',
      description:'Stock the bar, keep the ice full, and collect empty glasses.',
      hourlyCents:1000, referenceTicks:18, tipLimit:15, fatigueTicks:2, happiness:-2
    },
    {
      id:'dancer', title:'Dancer',
      description:'Work the stage with rehearsed routines. Tips vary, and the physical demands are high.',
      hourlyCents:1400, referenceTicks:20, tipLimit:70, fatigueTicks:4, happiness:-4, health:2,
      hireHealth:80, workHealth:65
    },
    {
      id:'headliner', title:'Headliner',
      description:'Anchor the advertised show. The bigger crowd can tip more, and the longer set takes more out of you.',
      hourlyCents:1800, referenceTicks:20, tipLimit:115, fatigueTicks:6, happiness:-5, health:2,
      hireHealth:90, workHealth:80
    },
    {
      id:'manager', title:'Floor Manager',
      description:'Run the desk, coordinate shifts, and handle problems on the floor for steadier pay.',
      hourlyCents:1750, referenceTicks:16, tipLimit:15, fatigueTicks:2, happiness:-1
    }
  ]
};

const costumePrices={1:40,2:65,3:85,4:120};
const clubCostumes=[
  ['business-bandit','The Business Casual Bandit',"A suit with velcro seams and a tie that's mostly a clip.",10,1],
  ['sparkly-lumberjack','Sparkly Lumberjack','Plaid flannel, glitter beard, and a very safe plastic axe.',12,1],
  ['tearaway-tuxedo','Tearaway Tuxedo','Looks formal and comes apart on cue, which is the point.',20,2],
  ['dramatic-pirate','Overly Dramatic Pirate',"A puffy shirt, an eyepatch, and a parrot that's mostly felt.",20,2],
  ['firemans-fancy',"Fireman's Fancy Dress",'A helmet, suspenders, and a hose that is strictly decorative.',22,2],
  ['disco-dentist','The Disco Dentist','A white coat covered in sequins and a mirror ball on a stick.',22,2],
  ['glowing-gladiator','Glow-in-the-Dark Gladiator','Neon armour that looks great and protects nothing.',32,3],
  ['rhinestone-cowboy','Rhinestone Cowboy Deluxe','A hat, boots, fringe, and a horse prop on wheels.',35,3],
  ['royal-flush','The Royal Flush','A king’s or queen’s robe, a crown, and a deck of cards that shoots out.',45,4],
  ['velvet-magician','The Velvet Magician','A cape, a top hat, and a rabbit that is clearly a stuffed toy.',30,3],
  ['superhero-disguise','Superhero in Disguise','A cape, a mask, and a secret identity that fits in a tiny bag.',20,2],
  ['sequin-safari','The Sequin Safari Guide','A pith helmet, binoculars, and a plastic lion that follows on a string.',32,3],
  ['glitter-astronaut','Glitter Astronaut','A shiny spacesuit with a helmet that lights up and never fogs.',45,4],
  ['wrestling-champion','The Wrestling Champion','A mask, a cape, and a golden belt the size of a dinner plate.',22,2],
  ['mad-scientist','Mad Scientist Sparkle','A lab coat, goggles, and a fizzing beaker that mostly bubbles.',12,1],
  ['mirror-ball-matador','The Mirror Ball Matador','A sparkly jacket, a red cape, and a very patient foam bull.',33,3],
  ['medieval-minstrel','Medieval Minstrel Deluxe','Tights, a lute, and a feather hat. Singing is optional.',10,1],
  ['fancy-chef','The Fancy Chef','A tall hat, a tearaway apron, and a whisk that doubles as a microphone.',12,1],
  ['deep-sea-dazzler','Deep Sea Diver Dazzler','A brass helmet, flippers, and a hose full of confetti.',42,4],
  ['sexy-sasquatch','Sexy Sasquatch','Shaggy fur, smooth moves, and a wink from a face nobody has ever seen.',48,4]
].map(([id,name,description,tipBoost,tier])=>({
  id:`costume-${id}`,name,description,kind:'gear',category:'Stage costumes',
  price:costumePrices[tier],costumeBonus:tipBoost/100
}));
