const mongoose = require('mongoose');

const draftSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    emailId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Email',
      required: true,
      index: true,
    },
    generatedReply: {
      type: String,
      required: true,
    },
    tone: {
      type: String,
      enum: ['professional', 'friendly', 'concise'],
      default: 'professional',
    },
    status: {
      type: String,
      enum: ['generated', 'saved_to_gmail', 'discarded'],
      default: 'generated',
    },
    gmailDraftId: {
      type: String,
      default: null,
    },
    savedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

draftSchema.index({ userId: 1, createdAt: -1 });
draftSchema.index({ userId: 1, emailId: 1 });

module.exports = mongoose.model('Draft', draftSchema);
