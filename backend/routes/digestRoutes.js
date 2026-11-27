const express = require('express');
const { z } = require('zod');
const { getDigests, generateDigest } = require('../controllers/digestController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');

const router = express.Router();

const generateSchema = z.object({
  regenerate: z.boolean().optional().default(false),
  sendEmail: z.boolean().optional().default(false),
});

router.use(protect);

router.get('/', getDigests);
router.post('/generate', validate(generateSchema), generateDigest);

module.exports = router;
