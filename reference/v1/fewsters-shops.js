'use strict';

const shopProductSpriteDirectories={
  pawn:'./location-art/pawn-again-products',
  library:'./location-art/library-products',
  threads:'./location-art/threads-products',
  bulk:'./location-art/bulkco-products',
  'south-market':'./location-art/knechtels-products',
  bud:'./location-art/budtenders-products',
  best:'./location-art/best-buyish-products',
  dave:'./location-art/dented-daves-products',
  wally:'./location-art/wallymart-products',
  dollar:'./location-art/dollarish-products',
  liquor:'./location-art/hops-and-scotch-products',
  corner:'./location-art/corner-stop-products',
  poutine:'./location-art/poutine-palace-products',
  tom:'./location-art/tom-hurtins-products',
  pizza:'./location-art/high-ground-coffee-products',
  tavern:'./location-art/bjs-tavern-products',
  cinema:'./location-art/cinemeh-products',
};

const lottoPack = {kind:'lotto', price:100, fixedPrice:true};
const lottoRolls = 100000;
// Each tier lists its prize and number of winning rolls. The remaining rolls pay nothing.
const lottoPrizes = [
  {prize:10, rolls:20000},
  {prize:25, rolls:12000},
  {prize:50, rolls:7000},
  {prize:100, rolls:8000},
  {prize:250, rolls:2500},
  {prize:500, rolls:800},
  {prize:1000, rolls:190},
  {prize:2500, rolls:9},
  {prize:10000, rolls:1}
];

const cellPhone = {
  id:'cell-phone', name:'Fewster Flip', category:'Cell phones', price:150, kind:'phone',
  description:'Snaps shut with the satisfaction of hanging up on a telemarketer.'
};
const budgetCellPhone = {
  id:'budget-cell-phone', name:'Fewster Flip Lite', category:'Cell phones', price:80, kind:'phone', batteryWeeks:3,
  description:'The battery lasts just long enough to remember where you left the charger.'
};
const smartPhone = {
  id:'fewster-smart', name:'Fewster Smart', category:'Cell phones', price:320, kind:'phone', smart:true,
  description:'A touchscreen for JobSlurp, food delivery, and rideshare. Good luck hanging up dramatically.'
};
const townNewspaper = {
  id:'cbc-newspaper', name:'The CBC Town Edition', category:'Newspapers', price:2, kind:'newspaper', fixedPrice:true,
  description:'This week’s local headline in a handy format for wrapping tomorrow’s lunch.'
};

// Prices are for the listed item or pack. Food pack sizes are measured in weeks.
// Health exposure for treats is a fraction of remaining Health. Break chances are probabilities.
const shopCatalog = {
  threads: [
    {id:'threads-casual', name:'Casual Clothes', category:'Work clothes', price:15, kind:'gear', maxJobTier:3, wearWeeks:6,
      description:'A clean shirt and jeans.'},
    {id:'threads-dress', name:'Dress Clothes', category:'Work clothes', price:60, kind:'gear', maxJobTier:6, wearWeeks:7,
      description:'A pressed shirt and trousers.'},
    {id:'threads-business', name:'Business Suit', category:'Work clothes', price:140, kind:'gear', maxJobTier:10, wearWeeks:9,
      description:'A tailored suit.'}
  ],
  tom: [
    {id:'double-trouble', name:'Twice the Jitters Coffee', category:'Coffee & sweets', price:4, kind:'treat', caffeine:true, health:0, happiness:1, healthExposure:0, description:'Two creams, two sugars, zero self-control.'},
    {id:'rehydrated-donut', name:'Rehydrated Donut', category:'Coffee & sweets', price:8, kind:'meal', mealQuality:'Indulgent', garbageHealth:-1, happiness:1, description:'Rehydrated with care.'},
    {id:'egg-regret', name:'Egg & Regret Breakfast Sandwich', category:'Sandwiches & bowls', price:10, kind:'meal', mealQuality:'Standard', garbageHealth:0, happiness:1, description:'Egg, cheese, and the lingering feeling you should have cooked.'},
    {id:'tom-chili', name:"Stinky Ian's Magic Chili", category:'Sandwiches & bowls', price:12, kind:'meal', mealQuality:'Indulgent', garbageHealth:2, happiness:1, description:'Hot, hearty, and only a hint of body odour.'},
    {id:'morning-hurt', name:'Morning Hurt Combo', category:'Meals', price:16, kind:'meal', caffeine:true, mealQuality:'Indulgent', garbageHealth:-1, happiness:2, description:'Sandwich, hash brown, and coffee for a rough start.'},
    {id:'soup-sandwich', name:'Soup & Sandwich', category:'Meals', price:18, kind:'meal', mealQuality:'Standard', garbageHealth:3, happiness:1, description:'A warm bowl and a sandwich, like a hug in two courses.'},
    {id:'boxed-regret', name:'Boxed Regret', category:'Meals', price:21, kind:'meal', mealQuality:'Indulgent', garbageHealth:-3, happiness:4, description:'A box of sweets and the quiet certainty of consequences.'}
  ],
  poutine: [
    {id:'garden-poutine', name:'Garden Salad Poutine', category:'Poutine & salads', price:19, kind:'meal', mealQuality:'Balanced', garbageHealth:2, happiness:2, description:"Technically contains a vegetable, and that's the point."},
    {id:'kale-poutine', name:'Kale Poutine', category:'Poutine & salads', price:20, kind:'meal', mealQuality:'Balanced', garbageHealth:4, happiness:1, description:'Healthy, confused, and swimming in gravy.'},
    {id:'poutine-salad', name:'Lettuce Pretend Poutine Salad', category:'Poutine & salads', price:16, kind:'meal', mealQuality:'Balanced', garbageHealth:3, happiness:1, description:'Lettuce, curds, and a little gravy to keep things honest.'},
    {id:'triple-bypass-poutine', name:'The Triple Bypass', category:'Poutine & salads', price:26, kind:'meal', mealQuality:'Indulgent', garbageHealth:-5, happiness:5, description:'Clogs arteries on contact, and sometimes just by being nearby.'},
    {id:'dessert-poutine', name:'Dessert Poutine', category:'Poutine & salads', price:14, kind:'meal', mealQuality:'Indulgent', garbageHealth:-2, happiness:3, description:'Fries, ice cream, and zero regrets until later.'},
    {id:'palace-combo', name:'Palace Combo', category:'Meals', price:24, kind:'meal', mealQuality:'Indulgent', garbageHealth:0, happiness:0, description:'Fit for a king with a stomach of steel.'},
    {id:'lighten-up', name:'Doctor Approved-ish Poutine', category:'Meals', price:22, kind:'meal', mealQuality:'Standard', garbageHealth:5, happiness:1, description:'A lighter choice for people who still want gravy.'},
    {id:'royal-feast', name:'Heavy Is the Crown Poutine Feast', category:'Meals', price:34, kind:'meal', mealQuality:'Indulgent', garbageHealth:-3, happiness:6, description:'Enough food to need a throne and a nap.'}
  ],
  tavern: [
    {id:'tavern-back-booth-chicken', name:'Back Booth Chicken', category:'Meals', price:22, kind:'meal', dineInTicks:2, mealQuality:'Balanced', garbageHealth:3, happiness:4,
      description:'Grilled chicken, broccoli, and carrots. The booth is yours until the plate is clean.'},
    {id:'tavern-regulars-burger', name:'Regular’s Burger', category:'Meals', price:24, kind:'meal', dineInTicks:2, mealQuality:'Standard', garbageHealth:0, happiness:5,
      description:'A cheeseburger and fries. Order it twice and they’ll start calling it your usual.'},
    {id:'tavern-sunday-roast', name:'Sunday Roast', category:'Meals', price:29, kind:'meal', dineInTicks:2, mealQuality:'Indulgent', garbageHealth:-4, happiness:6,
      description:'Roast beef, roast potatoes, and peas smothered in gravy. The kitchen observes Sunday seven days a week.'},
    {id:'tavern-ginger-ale', name:'Designated Ginger Ale', category:'Drinks', price:6, kind:'treat', dineInTicks:1, health:0, happiness:1,
      description:'Ginger ale with lime. The car keys stay exactly where you put them.'},
    {id:'tavern-closing-time-lager', name:'Closing Time Lager', category:'Drinks', price:10, kind:'treat', dineInTicks:1, health:-1, happiness:2, alcohol:true,
      description:'A crisp lager named after the only time the regulars check the clock.'}
  ],
  cinema: [
    {id:'cinemeh-popcorn', name:'Movie Popcorn', category:'Concessions', price:18, kind:'meal', mealQuality:'Indulgent', happiness:4, noDelivery:true,
      description:'A tub of buttery popcorn big enough to outlast the trailers.'},
    {id:'cinemeh-candy-bar', name:'Candy Bar', category:'Concessions', price:12, kind:'meal', mealQuality:'Indulgent', happiness:2, noDelivery:true,
      description:'Chocolate and caramel in a wrapper that rustles through every quiet scene.'},
    {id:'cinemeh-gummy-bag', name:'Gummy Bag', category:'Concessions', price:14, kind:'meal', mealQuality:'Indulgent', happiness:3, noDelivery:true,
      description:'A bag of fruit gummies with enough chew for the whole feature.'}
  ],
  pizza: [
    {id:'high-ground-sixty-six', name:'Order Sixty-Six', category:'Coffees', price:6, kind:'treat', caffeine:true, health:-4, happiness:3, healthExposure:0.02, nextWeekTicks:4,
      description:"Cold brew steeped for 66 hours, then betrayed by cream and sugar. It's roughly 66% cream and sugar and 34% coffee. The coffee never saw it coming."},
    {id:'high-ground-size-matters-not', name:'Size Matters Not', category:'Coffees', price:5, kind:'treat', caffeine:true, health:0, happiness:2, healthExposure:0,
      description:'A tiny 4 oz matcha with coconut milk and honey, served in a handleless cup.'},
    {id:'high-ground-hello-there', name:'Hello There', category:'Coffees', price:6, kind:'treat', caffeine:true, health:0, happiness:2, healthExposure:0,
      description:"A bright, light-roast iced pour-over with citrus and stone-fruit notes. It's a gentle drink with a bold greeting that wakes you up in the morning."},
    {id:'high-ground-signature', name:'The High Ground', category:'Coffees', price:8, kind:'treat', caffeine:true, health:0, happiness:4, healthExposure:0,
      description:"It's over. Once you've tried the High Ground, you'll never want another coffee again."},
    {id:'high-ground-chosen-cup', name:'The Chosen Cup', category:'Coffees', price:7, kind:'treat', caffeine:true, health:0, happiness:3, healthExposure:0,
      description:'One shot light, one shot dark, and nobody has to choose.'},
    {id:'high-ground-strikes-back', name:'Strikes Back', category:'Coffees', price:7, kind:'treat', caffeine:true, health:0, happiness:3, healthExposure:0,
      description:'Drip coffee with a double shot of espresso dropped in. It comes back harder than you expected.'},
    {id:'high-ground-burrito', name:'Spice Runner Burrito', category:'Food', price:13, kind:'meal', mealQuality:'Standard', garbageHealth:0, happiness:2,
      description:'Scrambled eggs, black beans, chorizo, and pepper jack, wrapped in a flour tortilla. Comes with hot sauce on the side.'},
    {id:'high-ground-skillet', name:'Homestead Skillet', category:'Food', price:16, kind:'meal', mealQuality:'Standard', garbageHealth:0, happiness:3,
      description:'Crispy potatoes, chorizo, peppers, and two eggs, topped with queso fresco. A hearty breakfast for anyone who has chores ahead.'},
    {id:'high-ground-temple-bowl', name:'Temple Bowl', category:'Food', price:15, kind:'meal', mealQuality:'Balanced', garbageHealth:4, happiness:2,
      description:'Quinoa, roasted vegetables, a soft egg, and tahini dressing. A calm meal for a long day.'},
    {id:'high-ground-side-buns', name:'Side Buns', category:'Food', price:11, kind:'meal', mealQuality:'Indulgent', garbageHealth:-3, happiness:4,
      description:'Two cinnamon rolls the size of your head, with brown sugar, pecans, and warm cream cheese glaze. The name is a lie. This is not a side.'},
    {id:'high-ground-chewy', name:'The Chewy', category:'Food', price:6, kind:'meal', mealQuality:'Indulgent', garbageHealth:-2, happiness:2,
      description:'A giant, thick chocolate chunk cookie with sea salt. Extra chewy.'},
    {id:'high-ground-solo', name:'Solo Breakfast Sandwich', category:'Food', price:12, kind:'meal', mealQuality:'Standard', garbageHealth:0, happiness:2,
      description:'A fried egg, thick-cut bacon, and aged cheddar on brioche. One sandwich, one person.'}
  ],
  corner: [
    townNewspaper,
    {id:'corner-beans', name:'Beans: The Musical Fruit Can', category:'Canned food', price:7, kind:'pantry', canned:true, mealQuality:'Standard', garbageHealth:1, happiness:0, description:'Warm, cheap, and loud on the way out.'},
    {id:'corner-stew', name:'Mystery Beef Stew Can', category:'Canned food', price:9, kind:'pantry', canned:true, mealQuality:'Standard', garbageHealth:0, happiness:1, description:'Contains beef, vegetables, and a wobble.'},
    {id:'corner-crackers', name:'Dry Crackers & Sticky Peanut Butter', category:'Pantry', price:8, kind:'pantry', mealQuality:'Standard', garbageHealth:0, happiness:0, description:'Choke-proof only if you drink water.'},
    {id:'corner-oats', name:'Soggy Oats Cup', category:'Pantry', price:7, kind:'pantry', mealQuality:'Balanced', garbageHealth:2, happiness:0, description:'A breakfast that did its soaking on the shelf.'},
    {id:'corner-pet-food', name:'Paws & Gravy Can (For Pets, Mostly)', category:'Pet food', price:5, kind:'pantry', canned:true, mealQuality:'Risky', garbageHealth:-4, happiness:-2, effectNote:'Edible in a pinch, with a steep Health cost.', description:'Edible in a pinch, with a steep Health cost. Your dog loves it. Your stomach will not.'},
    {id:'scratch-ticket', name:'Scratch & Sigh Lotto Pack', category:'Entertainment', ...lottoPack, description:'A small stack of hope and disappointment.'},
    {id:'playing-cards', name:'Slightly Marked Playing Cards', category:'Entertainment', price:6, kind:'gear', stackable:true, happiness:1, description:'Entertainment item kept as equipment after purchase. Already marked, which makes cheating easier.'},
    {id:'corner-vitamins', name:'Vitamins That Live on the Counter', category:'Vitamins', price:8, kind:'vitamin', relief:6, description:'Health-restoring supplement in a tiny bottle.'}
  ],
  wally: [
    townNewspaper,
    budgetCellPhone,
    cellPhone,
    {id:'wally-noodles', name:'Almost Instant Noodle Cup', category:'Food', price:4, kind:'pantry', mealQuality:'Standard', garbageHealth:-2, happiness:0, description:'Takes four minutes, which feels like four hours.'},
    {id:'wally-box-dinner', name:'Dinner In a Box', category:'Food', price:16, kind:'cold', foodWeeks:2, mealQuality:'Standard', garbageHealth:-2, happiness:1, description:'May contain meat the hot dog factory turned down.'},
    {id:'wally-salad', name:'Fridge Door Fusilli', category:'Food', price:14, kind:'cold', foodWeeks:2, mealQuality:'Standard', garbageHealth:-1, happiness:0, description:'Lives where the condiments live, and acts like it.'},
    {id:'wally-mini-fridge', name:'WallyCool Barely Cool Mini Fridge', category:'Appliances', price:95, kind:'appliance', slot:'fridge', capacity:4, breakChance:0.14, description:'Save money now, spend more on repair later. We call that a financing plan.'},
    {id:'wally-small-freezer', name:'WallyCool Small Freezer', category:'Appliances', price:150, kind:'appliance', slot:'freezer', capacity:4, breakChance:0.14, description:'Great for ice cream and secrets.'},
    {id:'wally-paperback', name:'The Last Checkout', category:'Books', price:8, kind:'gear', stackable:true, happiness:2, description:'A gripping tale of a cashier who stays calm.'},
    {id:'wally-crosswords', name:'Crosswords for the Checkout Line', category:'Books', price:5, kind:'gear', stackable:true, happiness:1, description:'Seven letters, "regret." You know the word.'},
    {id:'kart-game', name:'Parking Kart Deluxe', category:'Video games', price:25, kind:'gear', stackable:true, happiness:4, description:'Video games item kept as equipment after purchase. Race shopping carts across a parking lot of dreams.'},
    {id:'farm-game', name:'Turnip Cul-de-Sac', category:'Video games', price:20, kind:'gear', stackable:true, happiness:3, description:'Plant turnips, befriend neighbours, riveting.', use:'computer-game'},
    {id:'bike', name:'Three-Speed Town Bike', category:'Transport', price:180, kind:'gear', description:'Rattles delightfully on every road.', bikeUnits:1, bikeBreakChance:0.18},
    {id:'e-scooter', name:'WallyCool E-scooter', category:'Transport', price:300, kind:'gear', scooterBreakChance:0.18,
      description:'A faster ride around town, with a moderate breakdown risk. Unavailable at West End Park.'},
    {id:'wally-vitamins', name:'WallyWell Vitamins', category:'Vitamins', price:12, kind:'vitamin', relief:6, description:'Comes in a bottle that rattles with confidence.'}
  ],
  'south-market': [
    townNewspaper,
    {id:'market-staples', name:'Market Staples', category:'Cold groceries', price:24, kind:'cold', foodWeeks:2, mealQuality:'Standard', garbageHealth:0, happiness:0, description:'Not glamorous, always useful.'},
    {id:'market-greens', name:'Leafy Greens & Yogurt Cup', category:'Cold groceries', price:26, kind:'cold', foodWeeks:2, mealQuality:'Balanced', garbageHealth:4, happiness:1, description:'Plants and dairy, together at last.'},
    {id:'market-chicken', name:'Dinner Kit: Chicken Edition', category:'Cold groceries', price:32, kind:'cold', foodWeeks:2, mealQuality:'Balanced', garbageHealth:3, happiness:2, description:'Everything you need to feel like a chef, minus the skill.'},
    {id:'market-trout', name:'Trout & Greens', category:'Cold groceries', price:38, kind:'cold', foodWeeks:2, mealQuality:'Balanced', garbageHealth:5, happiness:2, description:'Fish and salad, dressed for a small occasion.'},
    {id:'market-fruit', name:'Fruit & Oat Bowl', category:'Cold groceries', price:22, kind:'cold', foodWeeks:2, mealQuality:'Balanced', garbageHealth:3, happiness:1, description:'Healthy, smug, and gone by Tuesday.'},
    {id:'market-cat-food', name:'Fancy Salmon Cat Dinner', category:'Pet food', price:6, kind:'pantry', canned:true, mealQuality:'Risky', garbageHealth:-3, happiness:-2, effectNote:'A risky meal for humans.', description:'Whiskers approved'},
    {id:'market-dog-food', name:'Good Boy Chicken Dinner', category:'Pet food', price:7, kind:'pantry', canned:true, mealQuality:'Risky', garbageHealth:-3, happiness:-2, effectNote:'A risky meal for humans.', description:'Dog food that smells delicious but may not taste that way.'},
    {id:'market-lotto', name:'Market Lotto Pack (Dreams on Paper)', category:'Lottery', ...lottoPack, description:'Same daydream, now in a pack.'},
    {id:'market-vitamins', name:"Knechtel's Mega Multivitamins", category:'Vitamins', price:15, kind:'vitamin', relief:8, description:"Chalky proof that you're trying to be healthy."}
  ],
  bulk: [
    {id:'bulk-staples', name:'Pallet of Legumes', category:'Bulk pantry food', price:72, kind:'pantry', bulkPantry:true, foodWeeks:4, mealQuality:'Standard', garbageHealth:0, happiness:0, description:"Enough legumes for every occasion, and several that don't exist yet."},
    {id:'bulk-peaches', name:'Millions of Peaches Canned Peaches Skid', category:'Bulk pantry food', price:68, kind:'pantry', bulkPantry:true, foodWeeks:4, mealQuality:'Standard', garbageHealth:1, happiness:1, description:'Millions of peaches, peaches for you.'},
    {id:'bulk-chicken', name:"General Sander's Frozen Chicken Battalion Pack", category:'Bulk cold groceries', price:48, kind:'cold', foodWeeks:4, mealQuality:'Balanced', garbageHealth:3, happiness:2, description:"The General's secret blend of herbs and spices not included."},
    {id:'bulk-fruit', name:'Fruit Crate of Good Intentions', category:'Bulk cold groceries', price:54, kind:'cold', foodWeeks:6, mealQuality:'Balanced', garbageHealth:3, happiness:1, description:'Healthy enough to impress a doctor, boring enough to ignore.'},
    {id:'bulk-trout', name:'Trout in a Box', category:'Bulk cold groceries', price:60, kind:'cold', foodWeeks:4, mealQuality:'Balanced', garbageHealth:5, happiness:2, description:'The fish had a long journey and is not feeling talkative.'},
    {id:'bulk-pet-food', name:"Fido's Frozen Feast", category:'Bulk pet food', price:20, kind:'pantry', foodWeeks:4, mealQuality:'Risky', garbageHealth:-4, happiness:-2, description:"Fido's recipe comes in a can. He still insists on calling it a feast."},
    {id:'bulk-lotto', name:'Hope in Bulk Lotto Bundle', category:'Lottery', ...lottoPack, description:'A warehouse-sized supply of wishful thinking.'},
    {id:'bulkcycle', name:'Bulkcycle 3000', category:'Transport', price:460, kind:'gear', bikeUnits:3, bikeBreakChance:0.08, description:'Pack of 3.'},
    {id:'bulk-e-scooter', name:'Bulkco E-scooter', category:'Transport', price:395, kind:'gear', scooterBreakChance:0.08,
      description:'A reinforced frame with a low breakdown risk. Unavailable at West End Park.'},
    {id:'bulk-large-freezer', name:'The Bunker Chest Freezer', category:'Appliances', price:295, kind:'appliance', slot:'freezer', capacity:10, breakChance:0.08, description:'Big enough to hide a kayak or several bodies, hypothetically.'},
    {id:'impulse-kayak', name:'Treadmill With Clothes Rack', category:'Impulse buys', price:240, kind:'gear', description:'Exercise and dry your laundry at the same time!', use:'treadmill'},
    {id:'giant-teddy', name:'Gigantic Teddy Bear', category:'Impulse buys', price:80, kind:'gear', stackable:true, happiness:4, description:"Your size, and you'll feel guilty making it sleep on the floor."},
    {id:'bulk-vitamins', name:"Barrel O' Vitamins", category:'Vitamins', price:19, kind:'vitamin', relief:16, description:'The recommended dose is considerably less than a barrel.'}
  ],
  dollar: [
    {id:'dollar-beans', name:'Beans and Rocks', category:'Single cans', price:4, kind:'pantry', canned:true, mealQuality:'Standard', garbageHealth:1, happiness:0, description:'One can, no frills, no regrets.'},
    {id:'dollar-stew', name:'Chunks of Something Stew', category:'Single cans', price:5, kind:'pantry', canned:true, mealQuality:'Standard', garbageHealth:0, happiness:1, description:'Fingers and rodents are considered part of the ingredients.'},
    {id:'dollar-peaches', name:'Peach, Please! Syrup With Guest Peaches', category:'Single cans', price:4, kind:'pantry', canned:true, mealQuality:'Standard', garbageHealth:1, happiness:1, description:'Mostly syrup, spiritually peaches.'},
    {id:'dollar-pet-food', name:'Maybe Meat Pet Food', category:'Pet food', price:3, kind:'pantry', canned:true, mealQuality:'Risky', garbageHealth:-5, happiness:-2, effectNote:'Risky for a person.', description:'Even the pets look concerned.'},
    {id:'corner-puzzle', name:'Piece and Quiet Puzzle', category:'Entertainment', price:10, kind:'gear', stackable:true, happiness:2, description:'Warning: May be missing 0-10 pieces.'},
    {id:'dollar-colouring', name:'Colour Outside the Lines Colouring Book', category:'Entertainment', price:3, kind:'gear', stackable:true, happiness:1, description:'Half the pages are already scribbled on.'},
    {id:'dollar-board-game', name:'Monopoli Rich Man Game', category:'Entertainment', price:7, kind:'gear', stackable:true, happiness:2, description:'A knock-off board game with cardboard houses. The rules are a suggestion and the money is mostly confetti.'},
    {id:'dollar-vitamins', name:'Discount Vitamins', category:'Vitamins', price:5, kind:'vitamin', relief:4, description:'The label reads "May contain asbestos and saw dust."'}
  ],
  best: [
    budgetCellPhone,
    cellPhone,
    smartPhone,
    {id:'best-fridge', name:'Chill Bill Fridge', category:'Appliances', price:260, kind:'appliance', slot:'fridge', capacity:8, breakChance:0.02, description:"Hums a little tune to remind you it's working."},
    {id:'best-small-freezer', name:'Frosty Little Secret Freezer', category:'Appliances', price:220, kind:'appliance', slot:'freezer', capacity:4, breakChance:0.02, description:'Space enough for two turkeys and absolutely nothing suspicious.'},
    {id:'best-large-freezer', name:'Arctic Hoarder Large Freezer', category:'Appliances', price:380, kind:'appliance', slot:'freezer', capacity:8, breakChance:0.02, description:'Perfect for preserving leftovers and bad decisions.'},
    {id:'best-microwave', name:'Beep Beep Hooray Microwave', category:'Appliances', price:120, kind:'appliance', slot:'microwave', breakChance:0.02, description:'Three triumphant beeps and a window already speckled with sauce.'},
    {id:'best-stove', name:'Burn Notice Electric Range', category:'Appliances', price:410, kind:'appliance', slot:'stove', breakChance:0.02, description:'Four burners, zero excuses for ordering takeout.'},
    {id:'best-laptop', name:'Forty Tabs Open Laptop', category:'Computers', price:520, kind:'appliance', slot:'computer', breakChance:0.02, happiness:4, description:'Portable enough to ignore your problems anywhere.'},
    {id:'best-desktop', name:'Beige Behemoth 9000', category:'Computers', price:680, kind:'appliance', slot:'computer', breakChance:0.02, happiness:6, description:"Its power level is over 9000, and the fan won't let you forget it."},
    {id:'best-tv', name:'Channel Hopper CRT', category:'Appliances', price:145, kind:'appliance', slot:'tv', description:'A tabletop television for your living room. Select the input by getting up and pressing the button.'}
  ],
  dave: [
    {id:'dave-fridge', name:'Leaning Tower of Fridge', category:'Appliances', price:120, kind:'appliance', slot:'fridge', capacity:8, breakChance:0.22, description:'The tilt is a feature. Keep telling yourself that.'},
    {id:'dave-mini-fridge', name:"Mystery Stain Mini Fridge", category:'Appliances', price:55, kind:'appliance', slot:'fridge', capacity:4, breakChance:0.25, description:'Cleaned, technically.'},
    {id:'dave-small-freezer', name:'Garage Sale Freezer', category:'Appliances', price:100, kind:'appliance', slot:'freezer', capacity:4, breakChance:0.24, description:'Used for decades, loved by none.'},
    {id:'dave-large-freezer', name:'Wrestle the Lid Large Freezer', category:'Appliances', price:210, kind:'appliance', slot:'freezer', capacity:8, breakChance:0.22, description:'Opens only after a negotiation.'},
    {id:'dave-microwave', name:'Mostly Quiet Microwave', category:'Appliances', price:45, kind:'appliance', slot:'microwave', breakChance:0.26, description:'The turntable wobbles. The end-of-cycle beep has range.'},
    {id:'dave-stove', name:'Three-Burner Stove', category:'Appliances', price:160, kind:'appliance', slot:'stove', breakChance:0.25, description:'Installable stove. Three burners work. The fourth is decoration.'},
    {id:'dave-computer', name:'Refurbished Desk Brick', category:'Computers', price:180, kind:'appliance', slot:'computer', breakChance:0.27, happiness:2, description:'Installable computer. Starts up in about the time it takes to make coffee.'},
    {id:'dave-e-scooter', name:'Discount Dave’s E-scooter', category:'Transport', price:205, kind:'gear', scooterBreakChance:0.35, scooterInjury:5,
      description:'A refurbished ride with a high breakdown risk. A breakdown can injure you. Unavailable at West End Park.'}
  ],
  bud: [
    {id:'kush-gummies', name:'Chewy Mellow Bears', category:'Edibles', price:14, kind:'treat', extraMeal:true, health:-1, happiness:3, healthExposure:0.04, description:'Tastes like fruit, behaves like a nap.\n\nA small Health hit for a modest Happiness boost.'},
    {id:'bud-brownie', name:'Fudgy Brownie', category:'Edibles', price:12, kind:'treat', extraMeal:true, health:-1, happiness:2, healthExposure:0.03, description:'Tastes like chocolate and a very relaxed afternoon.\n\nSlightly lowers Health and gives Happiness a small lift.'},
    {id:'bud-seltzer', name:'Calm-Bubble Seltzer', category:'Drinks', price:9, kind:'treat', extraMeal:true, health:0, happiness:2, healthExposure:0.02, description:'Bubbly, mellow, and mostly water with a plan.\n\nA very small Health cost and a small Happiness boost.'},
    {id:'bud-tonic', name:'Mango Chill-Tini Tonic', category:'Drinks', price:11, kind:'treat', extraMeal:true, health:0, happiness:2, healthExposure:0.02, description:'Tropical flavour, zero urgency.\n\nA very small Health cost and a small Happiness boost.'},
    {id:'fast-lane-kush', name:'Fast Lane Kush (Speed Limit: Mellow)', category:'Smoking', price:20, kind:'treat', health:-2, happiness:4, healthExposure:0.06, extraMeal:true, description:'Rated 10 out of 10 by reviewers who forgot their own names.\n\nA moderate Health hit and a noticeable Happiness boost. You’ll need an extra meal this week.'},
    {id:'bud-preroll', name:'Slow Lane Pre-Roll (No Rush)', category:'Smoking', price:10, kind:'treat', extraMeal:true, health:-1, happiness:2, healthExposure:0.04, description:'Pre-rolled by someone far more patient than you.\n\nA small Health hit and a small Happiness boost.'},
    {id:'brent-magic-cookie', name:"Brent's Magic Cookie", category:'Edibles', price:32, kind:'treat', health:-2, happiness:12, healthExposure:0.08, nextWeekTicks:60, timePenaltyReason:'from napping due to the marijuana you consumed', extraMeal:true, description:'Warning: May allow you to see through time.\n\nExpect a moderate Health hit and a big Happiness boost. You’ll need an extra meal this week and have less time next week.'}
  ],
  liquor: [
    {id:'hops-lager', name:'Bridge Troll Lager', category:'Lager', price:7, kind:'treat', health:-1, happiness:1, healthExposure:0, alcohol:true, description:'Cold, uncomplicated, and sold in bridge-sized quantities.'},
    {id:'hops-pilsner', name:'Pilsner of the Open Road', category:'Lager', price:8, kind:'treat', health:-1, happiness:2, healthExposure:0, alcohol:true, description:"Pale, crisp, and ideal for pretending you're hydrated."},
    {id:'hops-ipa', name:'Hop Detour IPA', category:'Craft beer', price:11, kind:'treat', health:-1, happiness:2, healthExposure:0, alcohol:true, description:'So hoppy it has opinions about your lawn.'},
    {id:'hops-stout', name:'Thick Oat Stout', category:'Craft beer', price:12, kind:'treat', health:-1, happiness:3, healthExposure:0, alcohol:true, description:'Basically oatmeal that learned to party.'},
    {id:'hops-red', name:'Last Bus Red (Missed It)', category:'Wine', price:16, kind:'treat', health:-2, happiness:3, healthExposure:0, alcohol:true, description:'Full-bodied, like the sigh after missing the bus.'},
    {id:'hops-white', name:'Mild-Mannered White Wine', category:'Wine', price:15, kind:'treat', health:-2, happiness:3, healthExposure:0, alcohol:true, description:'Crisp, polite, and mildly offended by cheese.'},
    {id:'hops-whisky', name:'Fewster Rye (Aged 12 Bad Decisions)', category:'Spirits', price:29, kind:'treat', health:-3, happiness:5, healthExposure:0, alcohol:true, description:'Warms your chest and cools your judgment.'},
    {id:'hops-gin', name:'Drier Than Your Humour Gin', category:'Spirits', price:27, kind:'treat', health:-3, happiness:4, healthExposure:0, alcohol:true, description:'Tastes like a pine tree in a tuxedo.'}
  ],
  library: [
    {id:'book-accounting', name:'Debits, Credits & Other Regrets', category:'Business', price:18, kind:'book', subject:'Accounting', happiness:1, description:'Study book for the Accounting course at Bovine University. Numbers go in, existential dread comes out.'},
    {id:'book-logistics', name:'Where Do the Boxes Go? A Logistics Tale', category:'Business', price:17, kind:'book', subject:'Logistics', happiness:2, description:'Study book for the Logistics course at Bovine University. Riveting if you love pallets.'},
    {id:'book-web', name:'Make a Page That Loads (Eventually)', category:'Technology', price:20, kind:'book', subject:'Web Development', happiness:2, description:'Study book for the Web Development course at Bovine University. The spinning wheel is practically a character.'},
    {id:'book-circuits', name:"Circuits That Mostly Don't Explode", category:'Technology', price:22, kind:'book', subject:'Electronics', happiness:2, description:'Study book for the Electronics course at Bovine University. Includes a chapter titled "Probably Fine."'},
    {id:'book-urban', name:'The City Beyond Your Bus Stop', category:'Society', price:16, kind:'book', subject:'Urban Planning', happiness:3, description:'Study book for the Urban Planning course at Bovine University. A thrilling read about roundabouts.'},
    {id:'book-writing', name:'Cut the Draft in Half, Then Cry', category:'Arts', price:15, kind:'book', subject:'Creative Writing', happiness:3, description:'Study book for the Creative Writing course at Bovine University. Teaches you to delete your best sentences.'},
    {id:'book-nutrition', name:'Read the Label (It Says "Sugar")', category:'Health', price:18, kind:'book', subject:'Nutrition', happiness:2, description:'Study book for the Nutrition course at Bovine University. Spoiler: the label is judging you.'},
    {id:'book-environment', name:'Field Notes: Ducks, Mud, and Fewster River', category:'Science', price:19, kind:'book', subject:'Environmental Science', happiness:3, description:'Study book for the Environmental Science course at Bovine University. Sixty pages about mud, and it is somehow gripping.'}
  ]
};

function gearCopyCount(player,item) {
  if (!player.gear.has(item.id)) return 0;
  return item.stackable?player.gearCopies?.get(item.id)??1:1;
}

function setGearCopyCount(player,item,count) {
  if (count>0) {
    (player.gearCopies??=new Map()).set(item.id,count);
    player.gear.add(item.id);
  } else {
    player.gearCopies?.delete(item.id);
    player.gear.delete(item.id);
  }
}

function gearCopiesText(player,item) {
  const count=gearCopyCount(player,item);
  return `You own ${count} ${count===1?'copy':'copies'}.`;
}

function workClothesCopies(player,item,week=player.week) {
  if (!item.wearWeeks) return [];
  if (player.workClothes) return player.workClothes.get(item.id)??[];
  if (!player.gear.has(item.id)) return [];
  const wearOutWeek=player.workClothesExpiry?.get(item.id);
  if (wearOutWeek===undefined) return [item.wearWeeks];
  const extraSuitWeek=item.id==='threads-business'?1:0;
  const remaining=wearOutWeek-week+extraSuitWeek;
  return remaining>0?[Math.min(item.wearWeeks,remaining)]:[];
}

function migrateWorkClothes(player,week=player.week) {
  if (player.workClothes) return;
  const inventory=new Map();
  for (const item of shopCatalog.threads) {
    if (!item.wearWeeks) continue;
    const copies=workClothesCopies(player,item,week);
    if (copies.length) inventory.set(item.id,copies);
    else player.gear.delete(item.id);
  }
  player.workClothes=inventory;
  delete player.workClothesExpiry;
}

function setWorkClothesCopies(player,item,copies) {
  migrateWorkClothes(player);
  if (copies.length) {
    player.workClothes.set(item.id,copies);
    player.gear.add(item.id);
  } else {
    player.workClothes.delete(item.id);
    player.gear.delete(item.id);
  }
}

function addWorkClothesCopy(player,item) {
  setWorkClothesCopies(player,item,[...workClothesCopies(player,item),item.wearWeeks]);
  player.lastClothesFreeWeek=null;
}

function addStartingWorkClothes(player) {
  const casual=shopCatalog.threads.find(item=>item.id==='threads-casual');
  addWorkClothesCopy(player,casual);
  return player;
}

function activeWorkClothes(player) {
  let best;
  for (const item of shopCatalog.threads) {
    if ((!best || item.maxJobTier>best.maxJobTier) && workClothesCopies(player,item).length) best=item;
  }
  return best;
}

