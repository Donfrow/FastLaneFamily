export const foodInventory = {
  basicCold: 2,
  pantry: 4,
  poutine: { venue: 'poutine', id: 'garden-poutine', name: 'Garden Salad Poutine', cents: 1900, units: 1 },
  beans: { venue: 'dollar', id: 'dollar-beans', name: 'Beans and Rocks', cents: 400, units: 1, pantry: true, category: 'Single cans' },
  crackers: { venue: 'corner', id: 'corner-crackers', name: 'Dry Crackers & Sticky Peanut Butter', cents: 800, units: 1, pantry: false, category: 'Pantry' },
  dinner: { venue: 'wally', id: 'wally-box-dinner', name: 'Dinner In a Box', cents: 1600, units: 2, pantry: false, category: 'Food' },
  fusilli: { venue: 'wally', id: 'wally-salad', name: 'Fridge Door Fusilli', cents: 1400, units: 2, pantry: false, category: 'Food' },
  fridge: { venue: 'wally', id: 'wally-mini-fridge', name: 'WallyCool Barely Cool Mini Fridge', cents: 9500, capacity: 4, category: 'Appliances' },
};
