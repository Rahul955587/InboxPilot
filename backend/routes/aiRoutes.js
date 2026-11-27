const express = require('express');
const { z } = require('zod');
const {
  classifyEmail,
  classifyBatch,
  generateReply,
} = require('../controllers/aiController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');

const router = express.Router();

const classifyBatchSchema = z.object({
  limit: z.coerce.number().int().min(1).max(25).optional().default(10),
});

const generateReplySchema = z.object({
  emailId: z.string().trim().min(1, 'emailId is required.'),
  tone: z.enum(['professional', 'friendly', 'concise']).optional().default('professional'),
});

router.use(protect);

router.post('/classify/:id', classifyEmail);
router.post('/classify-batch', validate(classifyBatchSchema), classifyBatch);
router.post('/generate-reply', validate(generateReplySchema), generateReply);

module.exports = router;
