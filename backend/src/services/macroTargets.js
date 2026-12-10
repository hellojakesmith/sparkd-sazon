function calculateFiberTarget(dailyCalories, dietaryPreference = 'no_restrictions') {
  const calories = Math.max(0, Number(dailyCalories) || 0);
  const perThousand = dietaryPreference === 'keto' ? 12 : 14;
  return Math.max(20, Math.round((calories / 1000) * perThousand));
}

module.exports = {
  calculateFiberTarget,
};
