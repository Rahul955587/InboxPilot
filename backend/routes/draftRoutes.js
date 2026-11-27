const express = require('express');
const { z } = require('zod');
const {
  listDrafts,
  saveDraftToGmail,
  updateDraft,
  deleteDraft,
} = require('../controllers/draftController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');

const router = express.Router();

const createDraftSchema = z.object({
  emailId: z.string().trim().min(1, 'emailId is required.'),
  draftId: z.string().trim().optional(),
  replyText: z.string().trim().min(1, 'Reply text cannot be empty.').max(15000),
});

const updateDraftSchema = z.object({
  replyText: z.string().trim().min(1, 'Reply text cannot be empty.').max(15000),
});

router.use(protect);

router.get('/', listDrafts);
router.post('/', validate(createDraftSchema), saveDraftToGmail);
router.patch('/:id', validate(updateDraftSchema), updateDraft);
router.delete('/:id', deleteDraft);

module.exports = router;
