const router = require('express').Router();
const { body } = require('express-validator');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const ctrl = require('../controllers/jobsController');

// GET /api/jobs  (public)
router.get('/', ctrl.listJobs);

// POST /api/jobs  (employer only)
router.post('/', authenticate, authorize('employer'), [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('description').trim().notEmpty().withMessage('Description is required'),
  body('category').trim().notEmpty().withMessage('Category is required'),
  body('location').trim().notEmpty().withMessage('Location is required'),
  body('budget').isFloat({ gt: 0 }).withMessage('Budget must be a positive number'),
  validate,
], ctrl.createJob);

// GET /api/jobs/:id  (public)
router.get('/:id', ctrl.getJob);

// POST /api/jobs/:id/proposals  (freelancer only)
router.post('/:id/proposals', authenticate, authorize('freelancer'), [
  body('cover_letter').trim().isLength({ min: 50 })
    .withMessage('Cover letter must be at least 50 characters'),
  body('proposed_budget').isFloat({ gt: 0 }).withMessage('Proposed budget must be a positive number'),
  body('timeline_days').isInt({ gt: 0 }).withMessage('Timeline days must be a positive integer'),
  validate,
], ctrl.submitProposal);

// PUT /api/jobs/:id/proposals/:proposalId/accept  (employer, owns job)
router.put('/:id/proposals/:proposalId/accept', authenticate, authorize('employer'), ctrl.acceptProposal);

module.exports = router;
