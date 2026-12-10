// The one derived goal: 14g of fiber per 1,000 kcal, floor 20g. There is
// no diet preference in this product, so there is no per-diet variant.
function calculateFiberTarget(dailyCalories) {
  const calories = Math.max(0, Number(dailyCalories) || 0);
  return Math.max(20, Math.round((calories / 1000) * 14));
}

module.exports = {
  calculateFiberTarget,
};
