import mongoose, {Schema} from 'mongoose';

const AuthTokenSchema = new Schema(
  {
    userId: {type: String, required: true, index: true},
    email: {type: String, required: true, lowercase: true, trim: true},
    purpose: {type: String, enum: ['activation', 'password_reset'], required: true},
    tokenHash: {type: String, required: true, unique: true, index: true},
    expiresAt: {type: Date, required: true},
    usedAt: {type: Date, default: null},
  },
  {timestamps: {createdAt: true, updatedAt: false}},
);

export const AuthTokenModel =
  mongoose.models.AuthToken || mongoose.model('AuthToken', AuthTokenSchema);
