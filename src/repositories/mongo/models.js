import mongoose from 'mongoose';

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true }
);

const resumeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    filename: { type: String, required: true },
    sourceType: { type: String, enum: ['pdf', 'docx', 'text'], required: true },
    contentHash: { type: String, required: true },
    rawText: { type: String, required: true },
    parsed: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);
resumeSchema.index({ userId: 1, contentHash: 1 });

const jobDescriptionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    contentHash: { type: String, required: true },
    rawText: { type: String, required: true },
    parsed: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);
jobDescriptionSchema.index({ userId: 1, contentHash: 1 });

const matchReportSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    resumeId: { type: Schema.Types.ObjectId, ref: 'Resume', required: true },
    jobDescriptionId: { type: Schema.Types.ObjectId, ref: 'JobDescription', required: true },
    resumeHash: { type: String, required: true },
    jdHash: { type: String, required: true },
    engineMode: { type: String, enum: ['hybrid', 'deterministic'], required: true },
    overallScore: { type: Number, required: true },
    breakdown: { type: Schema.Types.Mixed, required: true },
    matchedSkills: { type: [Schema.Types.Mixed], default: [] },
    missingSkills: { type: [Schema.Types.Mixed], default: [] },
    recommendations: { type: [Schema.Types.Mixed], default: [] },
    summary: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);
matchReportSchema.index({ userId: 1, resumeHash: 1, jdHash: 1, engineMode: 1 });

export const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
export const ResumeModel = mongoose.models.Resume || mongoose.model('Resume', resumeSchema);
export const JobDescriptionModel =
  mongoose.models.JobDescription || mongoose.model('JobDescription', jobDescriptionSchema);
export const MatchReportModel =
  mongoose.models.MatchReport || mongoose.model('MatchReport', matchReportSchema);
