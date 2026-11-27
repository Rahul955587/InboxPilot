const mongoose = require('mongoose');

const digestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: Date,
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
    },
    timezone: {
      type: String,
      default: 'UTC',
    },
    totalEmails: {
      type: Number,
      default: 0,
    },
    routineEmails: {
      type: Number,
      default: 0,
    },
    urgentEmails: {
      type: Number,
      default: 0,
    },
    aiDraftsCount: {
      type: Number,
      default: 0,
    },
    needsReviewCount: {
      type: Number,
      default: 0,
    },
    categories: {
      type: Object,
      default: {},
    },
    highlights: {
      type: [String],
      default: [],
    },
    summary: {
      type: String,
      default: '',
    },
    importantEmails: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Email',
      },
    ],
    emailedToGmail: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

digestSchema.index({ userId: 1, dateKey: 1 }, { unique: true });
digestSchema.index({ userId: 1, date: -1 });

module.exports = mongoose.model('Digest', digestSchema);
