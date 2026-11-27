const express = require('express');
const { z } = require('zod');
const {
  getReviewQueue,
  patchReviewItem,
} = require('../controllers/emailController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');

const router = express.Router();

const reviewQuerySchema = z.object({
  status: z.enum(['pending', 'reviewed', 'archived', 'all']).optional().default('pending'),
});

const reviewActionSchema = z.object({
  action: z.enum(['reviewed', 'archive', 'reopen']),
});

router.use(protect);

router.get('/', validate(reviewQuerySchema, 'query'), getReviewQueue);
router.patch('/:id', validate(reviewActionSchema), patchReviewItem);

module.exports = router;
