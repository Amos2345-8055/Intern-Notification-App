import mongoose, {Schema} from 'mongoose';

const InvitationSchema = new Schema(
  {
    email: {type: String, required: true, lowercase: true, trim: true, maxlength: 180, index: true},
    name: {type: String, trim: true, default: '', maxlength: 120},
    department: {type: String, trim: true, default: 'Engineering', maxlength: 80},
    title: {type: String, trim: true, default: 'Intern', maxlength: 80},
    tokenHash: {type: String, required: true, unique: true, index: true},
    status: {
      type: String,
      enum: ['pending', 'accepted', 'revoked'],
      default: 'pending',
    },
    invitedBy: {type: Schema.Types.ObjectId, ref: 'User', required: true},
    invitedByName: {type: String, required: true},
    expiresAt: {type: Date, required: true},
    acceptedAt: {type: Date, default: null},
  },
  {timestamps: true},
);

export const InvitationModel =
  mongoose.models.Invitation || mongoose.model('Invitation', InvitationSchema);
