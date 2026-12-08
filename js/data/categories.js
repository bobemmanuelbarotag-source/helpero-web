// Labels and order follow Android TaskMatching.PREDEFINED_CATEGORIES.
export const categories = [
  { id: "house-cleaning", label: "House cleaning", image: "img_house.jpg" },
  { id: "electrical-repair", label: "Electrical Repair", image: "img_electric.jpg" },
  { id: "plumbing", label: "Plumbing", image: "img_plumbing.jpg" },
  { id: "baby-sitting", label: "Baby sitting", image: "img_baby.jpg" },
  { id: "pet-sitting", label: "Pet sitting", image: "img_pet.jpg" },
  { id: "carpentry", label: "Carpentry", image: "img_carpentry.jpg" },
  { id: "handyman", label: "Handyman / General Repairs" },
  { id: "appliance-repair", label: "Appliance Repair" },
  { id: "vehicle-repair", label: "Vehicle Repair" },
  { id: "gadget-repair", label: "Gadget Repair" },
  { id: "housekeeping", label: "House keeping" },
  { id: "delivery", label: "Delivery / Personal Shopper" },
  { id: "gardening", label: "Gardening / Landscaping" },
  { id: "welding", label: "Welding" },
  { id: "pest-control", label: "Pest Control" },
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
