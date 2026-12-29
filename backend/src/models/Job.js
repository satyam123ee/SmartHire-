const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    company: { type: String, required: true },
    role: { type: String, required: true },
    status: {
      type: String,
      enum: ['applied', 'interview', 'offer', 'rejected'],
      default: 'applied',
    },
    jobDescriptionText: String,
    resumeText: String,
    appliedDate: { type: Date, default: Date.now },
    notes: String,
    aiStatus: {
      type: String,
      enum: ['idle', 'pending', 'completed', 'failed'],
      default: 'idle',
    },
    aiError: { type: String, default: '' },
    aiProvider: { type: String, default: '' },
    aiScore: { type: Number, default: null },
    aiKeywords: [String],
    aiMissing: [String],
    aiTips: [String],
  },
  { timestamps: true }
);

jobSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Job', jobSchema);
