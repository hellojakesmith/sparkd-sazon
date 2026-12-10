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
  // Signup detail (phone REQUIRED, referral/Instagram optional). Only the
  // type is checked here; the real rules (required E.164 phone, known
  // referral code, canonical handle) live in
  // services/referralService.js + utils/contactFields.js so registration,
  // contact edit and social links can never drift apart.
  body('referralCode').optional({ nullable: true }).isString().withMessage('Referral code must be text'),
  body('couponCode').optional({ nullable: true }).isString().withMessage('Coupon code must be text'),
  body('instagramHandle').optional({ nullable: true }).isString().withMessage('Instagram handle must be text'),
  body('phoneNumber').optional({ nullable: true }).isString().withMessage('Phone number must be text'),
  body('marketingTextsConsent').optional().isBoolean().withMessage('Marketing text consent must be true or false'),
];

const loginValidation = [
  body('email').isEmail().withMessage('Please provide a valid email').normalizeEmail(emailNormalizationOpts),
  body('password').notEmpty().withMessage('Password is required'),
];

// Profile validation rules — body stats optional in Sazon (targets are entered)
const profileValidation = [
  body('height').optional({ nullable: true }).isNumeric().withMessage('Height must be a number'),
  body('weight').optional({ nullable: true }).isNumeric().withMessage('Weight must be a number'),
  body('age').optional({ nullable: true }).isInt({ min: 1, max: 120 }).withMessage('Age must be between 1 and 120'),
  body('gender').optional({ nullable: true }).isIn(['male', 'female', 'other']).withMessage('Invalid gender'),
  body('activityLevel').optional({ nullable: true })
    .isIn(['sedentary', 'light', 'moderate', 'active', 'very-active'])
    .withMessage('Invalid activity level'),
  body('goal').optional({ nullable: true }).isIn(['lose', 'maintain', 'build']).withMessage('Invalid goal'),
  body('dailyCalories').optional({ nullable: true }).isNumeric().withMessage('Daily calories must be a number'),
  body('macros.protein').optional({ nullable: true }).isNumeric().withMessage('Protein must be a number'),
  body('macros.carbs').optional({ nullable: true }).isNumeric().withMessage('Carbs must be a number'),
  body('macros.fat').optional({ nullable: true }).isNumeric().withMessage('Fat must be a number'),
  body('macros.fiber').optional({ nullable: true }).isNumeric().withMessage('Fiber must be a number'),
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
