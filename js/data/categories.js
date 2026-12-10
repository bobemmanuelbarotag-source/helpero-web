// Labels and order follow Android TaskMatching.PREDEFINED_CATEGORIES.
export const categories = [
  { id: "house-cleaning", label: "House cleaning", image: "img_house.jpg", tag: "Home care", description: "Thorough everyday and deep cleaning for every room." },
  { id: "electrical-repair", label: "Electrical Repair", image: "img_electric.jpg", tag: "Repairs", description: "Safe wiring checks, outlets, lights, and fixture fixes." },
  { id: "plumbing", label: "Plumbing", image: "img_plumbing.jpg", tag: "Repairs", description: "Fast fixes for leaks, drains, pipes, and faucets." },
  { id: "baby-sitting", label: "Baby sitting", image: "img_baby.jpg", tag: "Family care", description: "Caring, dependable childminders you can count on." },
  { id: "pet-sitting", label: "Pet sitting", image: "img_pet.jpg", tag: "Pet care", description: "Feeding, walks, and gentle care while you're away." },
  { id: "carpentry", label: "Carpentry", image: "img_carpentry.jpg", tag: "Woodwork", description: "Furniture assembly, shelves, doors, and wood repairs." },
  { id: "handyman", label: "Handyman / General Repairs", image: "img_handyman.jpg", tag: "Home fixes", description: "Mounting, minor fixes, locks, hinges, and odd jobs." },
  { id: "appliance-repair", label: "Appliance Repair", image: "img_appliance.jpg", tag: "Appliances", description: "Troubleshooting washers, fans, fridges, and kitchen gear." },
  { id: "vehicle-repair", label: "Vehicle Repair", image: "img_vehicle.jpg", tag: "Auto care", description: "Basic tune-ups, battery checks, tires, and home mechanic help." },
  { id: "gadget-repair", label: "Gadget Repair", image: "img_gadget.jpg", tag: "Tech help", description: "Phone screens, laptop maintenance, and home device setup." },
  { id: "housekeeping", label: "House keeping", image: "img_housekeeping.jpg", tag: "Home care", description: "Laundry, linens, organizing, and ongoing household upkeep." },
  { id: "delivery", label: "Delivery / Personal Shopper", image: "img_delivery.jpg", tag: "Errands", description: "Market runs, groceries, parcels, and quick local errands." },
  { id: "gardening", label: "Gardening / Landscaping", image: "img_gardening.jpg", tag: "Outdoors", description: "Lawn trimming, pruning, planting, and yard cleanups." },
  { id: "welding", label: "Welding", image: "img_welding.jpg", tag: "Metalwork", description: "Steel gates, grilles, brackets, and structural metal repairs." },
  { id: "pest-control", label: "Pest Control", image: "img_pest.jpg", tag: "Protection", description: "Safe perimeter treatment for ants, roaches, termites, and pests." },
];

const labelsById = new Map(categories.map(({ id, label }) => [id, label.toLowerCase()]));
const aliases = {
  "house-cleaning": ["house cleaning", "cleaning"],
  housekeeping: ["house keeping", "housekeeping"],
  "baby-sitting": ["baby sitting", "babysitting"],
  "pet-sitting": ["pet sitting", "petsitting"],
  "electrical-repair": ["electric"],
  "appliance-repair": ["appliance"],
  "vehicle-repair": ["vehicle", "mechanic", "auto"],
  "gadget-repair": ["gadget", "phone", "computer"],
  handyman: ["handyman", "repair"],
  plumbing: ["plumb"],
  carpentry: ["carpent"],
  gardening: ["garden", "landscap"],
  delivery: ["delivery", "shopper"],
  welding: ["weld"],
  "pest-control": ["pest"],
};
const exactAliases = new Set(["house-cleaning", "housekeeping", "baby-sitting", "pet-sitting"]);

export function categoryMatches(worker, categoryId) {
  return Boolean(labelsById.has(categoryId) && worker.skillIds.some(skill => {
    if (skill === categoryId) return true;
    const label = labelsById.get(skill);
    if (!label) return false;
    return aliases[categoryId].some(alias => exactAliases.has(categoryId) ? label === alias : label.includes(alias));
  }));
}

export function categoryLabel(id) {
  return categories.find(category => category.id === id)?.label ?? "Service";
}
