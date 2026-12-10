const { body, validationResult } = require('express-validator');

// Validation middleware
const validate = (validations) => {
  return async (req, res, next) => {
    await Promise.all(validations.map((validation) => validation.run(req)));

    const errors = validationResult(req);
    if (errors.isEmpty()) {
      return next();
    }

    const extractedErrors = errors.array().map((err) => ({
      field: err.path,
      message: err.msg,
    }));

    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: extractedErrors,
    });
  };
};

// Email normalization used across auth routes. The default express-validator
// normalizeEmail() strips dots from the local part of Gmail addresses — that
// meant "hello.smith.jake@gmail.com" typed at login would be searched as
// "hellosmithjake@gmail.com" and miss a user registered via /register-iap
// (which doesn't run this middleware). We only lowercase + trim here; the
// Mongoose schema's `lowercase: true` + `trim: true` handle the same thing
// on writes.
const emailNormalizationOpts = {
  all_lowercase: true,
  gmail_remove_dots: false,
  gmail_remove_subaddress: false,
  gmail_convert_googlemaildotcom: false,
  icloud_remove_subaddress: false,
  outlookdotcom_remove_subaddress: false,
  yahoo_remove_subaddress: false,
};

// Auth validation rules
const registerValidation = [
  body('email').isEmail().withMessage('Please provide a valid email').normalizeEmail(emailNormalizationOpts),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters'),
  body('firstName').optional().trim().notEmpty().withMessage('First name cannot be empty'),
  body('lastName').optional().trim().notEmpty().withMessage('Last name cannot be empty'),
  // Either a Stripe subscription ID or a coupon code must be present
  body('stripeSubscriptionId')
    .if((value, { req }) => !req.body.couponCode)
    .notEmpty()
    .withMessage('A valid payment subscription or coupon code is required to register'),
];

const loginValidation = [
  body('email').isEmail().withMessage('Please provide a valid email').normalizeEmail(emailNormalizationOpts),
  body('password').notEmpty().withMessage('Password is required'),
];

// Profile validation rules
const profileValidation = [
  body('height').isNumeric().withMessage('Height must be a number'),
  body('weight').isNumeric().withMessage('Weight must be a number'),
  body('age').isInt({ min: 1, max: 120 }).withMessage('Age must be between 1 and 120'),
  body('dietaryPreference')
    .optional()
    .isIn(['no_restrictions', 'vegetarian', 'vegan', 'pescatarian', 'keto', 'dairy_free', 'gluten_free', 'high_protein'])
    .withMessage('Invalid dietary preference'),
  body('gender').isIn(['male', 'female', 'other']).withMessage('Invalid gender'),
  body('activityLevel')
    .isIn(['sedentary', 'light', 'moderate', 'active', 'very-active'])
    .withMessage('Invalid activity level'),
  body('goal').isIn(['lose', 'maintain', 'build']).withMessage('Invalid goal'),
  body('dailyCalories').isNumeric().withMessage('Daily calories must be a number'),
  body('macros.protein').isNumeric().withMessage('Protein must be a number'),
  body('macros.carbs').isNumeric().withMessage('Carbs must be a number'),
  body('macros.fat').isNumeric().withMessage('Fat must be a number'),
  body('macros.fiber').isNumeric().withMessage('Fiber must be a number'),
  body('stepGoal').optional({ nullable: true }).isInt({ min: 0 }).withMessage('stepGoal must be a non-negative integer'),
  body('activeCalorieGoal').optional({ nullable: true }).isInt({ min: 0 }).withMessage('activeCalorieGoal must be a non-negative integer'),
  body('exerciseGoalMinutes').optional({ nullable: true }).isInt({ min: 0 }).withMessage('exerciseGoalMinutes must be a non-negative integer'),
  body('sleepGoalMinutes').optional({ nullable: true }).isInt({ min: 0 }).withMessage('sleepGoalMinutes must be a non-negative integer'),
];

const changePasswordValidation = [
  body('currentPassword').notEmpty().withMessage('Current password is required'),
  body('newPassword')
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters'),
];

const updateUsernameValidation = [
  body('username')
    .trim()
    .notEmpty()
    .withMessage('Username is required')
    .isLength({ min: 3, max: 30 })
    .withMessage('Username must be between 3 and 30 characters')
    .matches(/^[a-zA-Z0-9_-]+$/)
    .withMessage('Username may only contain letters, numbers, underscores, and hyphens')
    .custom((value) => !/\s/.test(value))
    .withMessage('Username cannot contain spaces'),
];

module.exports = {
  validate,
  registerValidation,
  loginValidation,
  profileValidation,
  changePasswordValidation,
  updateUsernameValidation,
};
