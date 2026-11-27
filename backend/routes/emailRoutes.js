const express = require('express');
const { z } = require('zod');
const {
  getEmails,
  getEmailById,
  syncEmails,
} = require('../controllers/emailController');
const { saveDraftToGmail } = require('../controllers/draftController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');

const router = express.Router();

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional().default(''),
  category: z.string().trim().optional(),
  urgency: z.string().trim().optional(),
  requiresHuman: z.enum(['true', 'false']).optional(),
  importantOnly: z.enum(['true', 'false']).optional(),
  processed: z.enum(['true', 'false']).optional(),
});

const syncBodySchema = z.object({
  maxResults: z.coerce.number().int().min(1).max(50).optional().default(25),
  q: z.string().trim().max(200).optional().default(''),
});

const saveDraftSchema = z.object({
  draftId: z.string().trim().optional(),
  replyText: z.string().trim().min(1, 'Reply text cannot be empty.').max(15000),
});

router.use(protect);

router.get('/', validate(listQuerySchema, 'query'), getEmails);
router.post('/sync', validate(syncBodySchema), syncEmails);
router.get('/:id', getEmailById);
router.post('/:id/save-draft', validate(saveDraftSchema), saveDraftToGmail);

module.exports = router;
