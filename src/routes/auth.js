const router = require('express').Router();
const { body } = require('express-validator');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const ctrl = require('../controllers/authController');

const KENYAN_PHONE = /^(07\d{8}|254\d{9})$/;
const PASSWORD_RE  = /^(?=.*[A-Z])(?=.*\d).{8,}$/;

// POST /api/auth/register
router.post('/register', [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('phone').matches(KENYAN_PHONE)
    .withMessage('Phone must be Kenyan format: 07XXXXXXXX or 254XXXXXXXXX'),
  body('password').matches(PASSWORD_RE)
    .withMessage('Password must be min 8 chars, include 1 uppercase letter and 1 number'),
  body('role').isIn(['freelancer', 'employer'])
    .withMessage('Role must be either freelancer or employer'),
  validate,
], ctrl.register);

// POST /api/auth/login
router.post('/login', [
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
  validate,
], ctrl.login);

// POST /api/auth/refresh
router.post('/refresh', ctrl.refresh);

// GET /api/auth/me  (protected)
router.get('/me', authenticate, ctrl.me);

module.exports = router;
