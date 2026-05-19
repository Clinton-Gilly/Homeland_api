const router = require('express').Router();
const { body } = require('express-validator');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const ctrl = require('../controllers/escrowController');

router.post('/:id/fund',    authenticate, authorize('employer'),              ctrl.fund);
router.post('/:id/deliver', authenticate, authorize('freelancer'),            ctrl.deliver);
router.post('/:id/approve', authenticate, authorize('employer'),              ctrl.approve);

router.post('/:id/dispute', authenticate, [
  body('reason').trim().isLength({ min: 20 })
    .withMessage('Reason must be at least 20 characters'),
  validate,
], ctrl.dispute);

module.exports = router;
