const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, default: 'attachment' },
    mimeType: { type: String, default: 'application/octet-stream' },
    size: { type: Number, default: 0 },
    attachmentId: { type: String, default: '' },
  },
  { _id: false }
);

const emailSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    gmailMessageId: {
      type: String,
      required: true,
    },
    threadId: {
      type: String,
      default: '',
    },
    sender: {
      type: String,
      default: '',
    },
    senderName: {
      type: String,
      default: '',
    },
    senderEmail: {
      type: String,
      default: '',
    },
    recipient: {
      type: String,
      default: '',
    },
    subject: {
      type: String,
      default: '(No Subject)',
    },
    snippet: {
      type: String,
      default: '',
    },
    body: {
      type: String,
      default: '',
    },
    htmlBody: {
      type: String,
      default: '',
    },
    hasAttachments: {
      type: Boolean,
      default: false,
    },
    attachments: {
      type: [attachmentSchema],
      default: [],
    },
    labels: {
      type: [String],
      default: [],
    },
    receivedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    category: {
      type: String,
      enum: [
        'Work',
        'Personal',
        'Education',
        'Finance',
        'Promotions',
        'Meetings',
        'Support',
        'Other',
      ],
      default: 'Other',
    },
    intent: {
      type: String,
      default: '',
    },
    urgency: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Low',
    },
    sentiment: {
      type: String,
      enum: ['Positive', 'Neutral', 'Negative'],
      default: 'Neutral',
    },
    summary: {
      type: String,
      default: '',
    },
    requiresAction: {
      type: Boolean,
      default: false,
    },
    requiresHuman: {
      type: Boolean,
      default: false,
    },
    reviewReason: {
      type: String,
      default: '',
    },
    suggestedAction: {
      type: String,
      default: '',
    },
    confidence: {
      type: Number,
      default: 1,
    },
    reviewStatus: {
      type: String,
      enum: ['none', 'pending', 'reviewed', 'archived'],
      default: 'none',
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    processed: {
      type: Boolean,
      default: false,
    },
    classifiedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

emailSchema.index({ userId: 1, gmailMessageId: 1 }, { unique: true });
emailSchema.index({ userId: 1, receivedAt: -1 });
emailSchema.index({ userId: 1, category: 1 });
emailSchema.index({ userId: 1, urgency: 1 });
emailSchema.index({ userId: 1, requiresHuman: 1, reviewStatus: 1 });

module.exports = mongoose.model('Email', emailSchema);
