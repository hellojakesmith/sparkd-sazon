function toNumber(value) {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeFoodSnapshot(rawFoodItem = {}) {
  const normalized = {
    foodId: rawFoodItem.foodId || rawFoodItem.id || rawFoodItem.gsId,
    gsId: rawFoodItem.gsId || rawFoodItem.foodId || rawFoodItem.id,
    name: rawFoodItem.name,
    brand: rawFoodItem.brand || rawFoodItem.brandName,
    source: rawFoodItem.source,
    servingSize: toNumber(rawFoodItem.servingSize),
    servingUnit: rawFoodItem.servingUnit,
    servingNote: rawFoodItem.servingNote,
    calories: toNumber(rawFoodItem.calories),
    protein: toNumber(rawFoodItem.protein),
    carbs: toNumber(rawFoodItem.carbs),
    fat: toNumber(rawFoodItem.fat),
    fiber: toNumber(rawFoodItem.fiber),
    sugar: toNumber(rawFoodItem.sugar),
    sodium: toNumber(rawFoodItem.sodium),
  };

  return Object.fromEntries(Object.entries(normalized).filter(([, value]) => value !== undefined));
}

function normalizeFoodLineItem(rawLineItem = {}) {
  const rawFoodItem = rawLineItem.foodItem || rawLineItem;
  const quantity = toNumber(rawLineItem.quantity) ?? toNumber(rawLineItem.selectedQuantity) ?? 1;

  return {
    foodItem: normalizeFoodSnapshot(rawFoodItem),
    quantity,
  };
}

module.exports = { normalizeFoodSnapshot, normalizeFoodLineItem };
