const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },
    googleId: {
      type: String,
      default: null,
    },
    gmailEmail: {
      type: String,
      default: null,
      lowercase: true,
      trim: true,
    },
    gmailConnected: {
      type: Boolean,
      default: false,
    },
    encryptedAccessToken: {
      type: String,
      default: null,
      select: false,
    },
    encryptedRefreshToken: {
      type: String,
      default: null,
      select: false,
    },
    tokenExpiryDate: {
      type: Date,
      default: null,
    },
    digestTime: {
      type: String,
      default: '20:00',
    },
    timezone: {
      type: String,
      default: 'UTC',
    },
    aiProcessingEnabled: {
      type: Boolean,
      default: true,
    },
    digestEmailEnabled: {
      type: Boolean,
      default: false,
    },
    notificationsEnabled: {
      type: Boolean,
      default: true,
    },
    lastSyncedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  return next();
});

userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toPublicProfile = function toPublicProfile() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    gmailConnected: Boolean(this.gmailConnected),
    gmailEmail: this.gmailEmail || null,
    digestTime: this.digestTime,
    timezone: this.timezone,
    aiProcessingEnabled: this.aiProcessingEnabled,
    digestEmailEnabled: Boolean(this.digestEmailEnabled),
    notificationsEnabled: this.notificationsEnabled !== false,
    lastSyncedAt: this.lastSyncedAt,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
