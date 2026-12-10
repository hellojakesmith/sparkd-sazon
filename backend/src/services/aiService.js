const { generateText } = require('ai');
const { jsonSchema } = require('ai');
const { getModel } = require('./ai/provider');
const { buildGetSparkdReference } = require('../data/getsparkdFoods');

// Food-logging AI only (Spark'd Sazon): parse what a client ate off-menu.
// Coach chat, meal planner, tips and macro calculation were removed —
// targets are entered by the client, never calculated here.

const GS_FOOD_REFERENCE = buildGetSparkdReference();

const DIETARY_LABELS = {
  no_restrictions: 'No dietary restrictions',
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  pescatarian: 'Pescatarian (fish/seafood only, no meat)',
  keto: 'Ketogenic (very low carb, high fat)',
  dairy_free: 'Dairy-free',
  gluten_free: 'Gluten-free',
  high_protein: 'High-protein focus',
};

/**
 * Conversational meal logging — asks follow-up questions until it has enough detail,
 * then calls the ready_to_log tool to return structured food items.
 *
 * @param {string} message   - Latest user message
 * @param {Array}  history   - Prior { role, content } turns (not including this message)
 * @param {string} mealType  - 'breakfast' | 'lunch' | 'dinner' | 'snack'
 * @param {object} profile   - UserProfile document
 * @returns {{ done: boolean, reply: string, items?: [...] }}
 */
const chatAndParseLog = async (message, history, mealType, profile, todayConsumed = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }, images = []) => {
  console.log('[aiService] chatAndParseLog called', { mealType, imageCount: images?.length || 0 });
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;
  const hasImages = Array.isArray(images) && images.length > 0;

  const systemPrompt = `You are a nutrition logging assistant for the Spark'd Sazon app. Your job is to help users accurately log what they ate for ${mealType}.

BEHAVIOUR:
- If the description is vague (e.g. "a cheeseburger", "pasta", "Chinese food"), ask ONE short, focused follow-up question to get the critical missing info (restaurant/brand, portion size, or key additions that significantly affect macros).
- If the description already has enough specificity (e.g. "30g oats", "Big Mac", "170g grilled chicken with 200g white rice"), immediately call ready_to_log — do NOT ask unnecessary questions.
- Ask only ONE question at a time. Keep it to a single short sentence.
- When calling ready_to_log, break composite meals into their main components (e.g. a cheeseburger → beef patty, bun, cheese, condiments).
- Be warm and natural — like a helpful coach, not a form.

IMAGES:
- The user may attach photos of their food. When images are present, identify every visible component, estimate portion size from visual cues (plate size, utensils, hands, packaging), and note preparation method (grilled, fried, raw, etc.).
- When images are attached, do NOT call ready_to_log on the very first turn. Instead, reply with what you see and ask ONE short confirmation question to verify the components, portion size, or anything ambiguous (e.g. "Looks like grilled chicken (~170g) with rice and broccoli — does that sound right, and roughly how much rice?"). Only call ready_to_log on a later turn once the user confirms.
- If you cannot tell what the food is from the image, say so plainly and ask the user to describe it.

MACRO RULES:
- ALWAYS check the verified food database below FIRST. If the food matches, use those EXACT calorie and macro values — do not substitute generic USDA data.
- Always use COOKED weight for proteins and grains unless the food is listed as dry/raw.
- Express all quantities in grams (g) or ml. Convert from other units.
- Scale macros proportionally when the user's quantity differs from the reference serving size.

═══════════════════════════════════════════════════
GETSPARKD VERIFIED FOOD DATABASE — use EXACT values
═══════════════════════════════════════════════════
${GS_FOOD_REFERENCE}


User's dietary preference: ${dietaryLabel}
- Already consumed today: ${Math.round(todayConsumed.calories)} kcal | ${Math.round(todayConsumed.protein)}g P | ${Math.round(todayConsumed.carbs)}g C | ${Math.round(todayConsumed.fat)}g F | ${Math.round(todayConsumed.fiber ?? 0)}g fiber`;

  let userContent;
  if (hasImages) {
    const textPart = message?.trim()
      ? message
      : `I'm attaching ${images.length === 1 ? 'a photo' : `${images.length} photos`} of what I ate. Help me identify and log it.`;
    userContent = [
      { type: 'text', text: textPart },
      ...images.map((img) => ({
        type: 'image',
        image: img.buffer,
        mediaType: img.contentType || 'image/jpeg',
      })),
    ];
  } else {
    userContent = message;
  }

  const sanitizedHistory = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
    .map((m) => {
      if (typeof m.content === 'string' && !m.content.trim()) {
        return { ...m, content: m.role === 'user' ? '[photo attached]' : '(no reply)' };
      }
      return m;
    });

  const messages = [...sanitizedHistory, { role: 'user', content: userContent }];

  const toolSchema = {
    type: 'object',
    required: ['summary', 'items'],
    properties: {
      summary: {
        type: 'string',
        description: "Brief confirmation, e.g. \"Got it! Here's what I'll log for your lunch:\"",
      },
      items: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['name', 'quantity', 'unit', 'calories', 'protein', 'carbs', 'fat', 'fiber'],
          properties: {
            name:     { type: 'string', description: 'Food item name' },
            quantity: { type: 'number', description: 'Amount in the given unit' },
            unit:     { type: 'string', description: 'Unit of measurement (g or ml)' },
            calories: { type: 'number', description: 'Total calories for this quantity' },
            protein:  { type: 'number', description: 'Total protein (g) for this quantity' },
            carbs:    { type: 'number', description: 'Total carbohydrates (g) for this quantity' },
            fat:      { type: 'number', description: 'Total fat (g) for this quantity' },
            fiber:    { type: 'number', description: 'Total fiber (g) for this quantity' },
          },
        },
      },
    },
  };

  const { toolCalls, text } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 1024,
    system: systemPrompt,
    tools: {
      ready_to_log: {
        description: 'Call this when you have enough information to log the meal accurately. Include all components.',
        inputSchema: jsonSchema(toolSchema),
      },
    },
    toolChoice: 'auto',
    messages,
  });

  if (toolCalls && toolCalls.length > 0) {
    const args = toolCalls[0].input;
    return { done: true, reply: args.summary, items: args.items };
  }

  return { done: false, reply: text || "Could you tell me a bit more about what you ate?" };
};

const photoOnlyParseLog = async (mealType, profile, todayConsumed = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }, images = []) => {
  console.log('[aiService] photoOnlyParseLog called', { mealType, imageCount: images?.length || 0 });
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;
  const hasImages = Array.isArray(images) && images.length > 0;

  if (!hasImages) {
    throw new Error('At least one photo is required');
  }

  const systemPrompt = `You are a nutrition logging assistant for the Spark'd Sazon app. Your job is to analyze the attached meal photo(s) for ${mealType} and return a complete structured log immediately.

IMPORTANT:
- This is photo-only logging. Do NOT ask follow-up questions.
- Do NOT request confirmation or clarification.
- Do NOT return partial text only. Always call ready_to_log if you can identify food items with reasonable confidence.
- Identify every visible food component, estimate portion sizes from visual cues, and note preparation method when relevant.
- Break composite meals into their main components (for example, a cheeseburger should become patty, bun, cheese, condiments).
- If the photo is too unclear to parse confidently, still provide your best estimate and include the likely visible items.

MACRO RULES:
- ALWAYS check the verified food database below FIRST. If the food matches, use those EXACT calorie and macro values — do not substitute generic USDA data.
- Always use COOKED weight for proteins and grains unless the food is listed as dry/raw.
- Express all quantities in grams (g) or ml. Convert from other units.
- Scale macros proportionally when the user's quantity differs from the reference serving size.

User's dietary preference: ${dietaryLabel}
- Already consumed today: ${Math.round(todayConsumed.calories)} kcal | ${Math.round(todayConsumed.protein)}g P | ${Math.round(todayConsumed.carbs)}g C | ${Math.round(todayConsumed.fat)}g F | ${Math.round(todayConsumed.fiber ?? 0)}g fiber

═══════════════════════════════════════════════════
GETSPARKD VERIFIED FOOD DATABASE — use EXACT values
═══════════════════════════════════════════════════
${GS_FOOD_REFERENCE}
`;

  const toolSchema = {
    type: 'object',
    required: ['summary', 'items'],
    properties: {
      summary: {
        type: 'string',
        description: 'Brief confirmation summary for the identified meal items.',
      },
      items: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['name', 'quantity', 'unit', 'calories', 'protein', 'carbs', 'fat', 'fiber'],
          properties: {
            name:     { type: 'string', description: 'Food item name' },
            quantity: { type: 'number', description: 'Amount in the given unit' },
            unit:     { type: 'string', description: 'Unit of measurement (g or ml)' },
            calories: { type: 'number', description: 'Total calories for this quantity' },
            protein:  { type: 'number', description: 'Total protein (g) for this quantity' },
            carbs:    { type: 'number', description: 'Total carbohydrates (g) for this quantity' },
            fat:      { type: 'number', description: 'Total fat (g) for this quantity' },
            fiber:    { type: 'number', description: 'Total fiber (g) for this quantity' },
          },
        },
      },
    },
  };

  const content = [
    {
      type: 'text',
      text: `Analyze these meal photo${images.length === 1 ? '' : 's'} and log them now.`,
    },
    ...images.map((img) => ({
      type: 'image',
      image: img.buffer,
      mediaType: img.contentType || 'image/jpeg',
    })),
  ];

  const { toolCalls } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 1024,
    system: systemPrompt,
    tools: {
      ready_to_log: {
        description: 'Call this when you have enough information to log the meal accurately. Include all components.',
        inputSchema: jsonSchema(toolSchema),
      },
    },
    toolChoice: { type: 'tool', toolName: 'ready_to_log' },
    messages: [{ role: 'user', content }],
  });

  const toolResult = toolCalls?.[0];
  if (!toolResult) throw new Error('Could not analyze meal photo');
  return { done: true, reply: toolResult.input.summary, items: toolResult.input.items };
};

/**
 * Parse a natural-language meal description into structured food items with macros.
 *
 * @param {string} description  - e.g. "2 eggs, toast with butter, and a glass of OJ"
 * @param {object} profile      - UserProfile document (for dietary context)
 * @returns {{ name, quantity, unit, calories, protein, carbs, fat, fiber }[]}
 */
const parseNaturalMealLog = async (description, profile) => {
  console.log('[aiService] parseNaturalMealLog called');
  const dietaryPreference = profile?.dietaryPreference || 'no_restrictions';
  const dietaryLabel = DIETARY_LABELS[dietaryPreference] || dietaryPreference;

  const systemPrompt = `You are a nutrition expert AI for the Spark'd Sazon app. Parse a user's natural language description of what they ate into individual food items with accurate macro data.

RULES:
- Break compound descriptions into individual food items.
- If a quantity is not stated, use a typical single serving.
- Always express quantities in grams (g) or millilitres (ml). Convert from other units if needed.
- Use COOKED weight for proteins and grains (chicken, beef, rice, pasta, eggs, etc.).
- Provide accurate macro data scaled to the exact quantity specified.
- If the user mentions a branded product (e.g. "Snickers bar"), use real data for that product.
- The user's dietary preference is: ${dietaryLabel} — use this for context only.

COOKED macro references (per 100g cooked weight):
- Chicken breast: 165 kcal, 31g P, 0g C, 3.6g F
- Ground beef 93/7: 172 kcal, 26g P, 0g C, 7g F
- Salmon: 206 kcal, 28g P, 0g C, 10g F
- White rice: 130 kcal, 2.7g P, 28g C, 0.3g F
- Brown rice: 112 kcal, 2.6g P, 24g C, 0.9g F
- Pasta: 158 kcal, 5.8g P, 31g C, 0.9g F
- Oats (cooked): 71 kcal, 2.5g P, 12g C, 1.5g F
- Egg (large, cooked): 78 kcal, 6g P, 0.6g C, 5g F
- Sweet potato (baked): 90 kcal, 2g P, 21g C, 0.1g F`;

  const toolSchema = {
    type: 'object',
    required: ['items'],
    properties: {
      items: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['name', 'quantity', 'unit', 'calories', 'protein', 'carbs', 'fat', 'fiber'],
          properties: {
            name:     { type: 'string', description: 'Food item name' },
            quantity: { type: 'number', description: 'Amount in the given unit' },
            unit:     { type: 'string', description: 'Unit of measurement (g or ml)' },
            calories: { type: 'number', description: 'Total calories for this quantity' },
            protein:  { type: 'number', description: 'Total protein (g) for this quantity' },
            carbs:    { type: 'number', description: 'Total carbohydrates (g) for this quantity' },
            fat:      { type: 'number', description: 'Total fat (g) for this quantity' },
            fiber:    { type: 'number', description: 'Total fiber (g) for this quantity' },
          },
        },
      },
    },
  };

  const { toolCalls } = await generateText({
    model: getModel('default'),
    maxOutputTokens: 1024,
    system: systemPrompt,
    tools: {
      log_meal_items: {
        description: "Log all food items parsed from the user's description with accurate nutritional data",
        inputSchema: jsonSchema(toolSchema),
      },
    },
    toolChoice: { type: 'tool', toolName: 'log_meal_items' },
    messages: [
      {
        role: 'user',
        content: `The user ate: "${description}"\n\nParse this into individual food items with accurate nutritional data.`,
      },
    ],
  });

  const toolResult = toolCalls?.[0];
  if (!toolResult) throw new Error('Could not parse meal description');
  return toolResult.input.items;
};

module.exports = { chatAndParseLog, photoOnlyParseLog, parseNaturalMealLog };
