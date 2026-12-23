import mongoose, {Schema} from 'mongoose';

const AnnouncementSchema = new Schema(
  {
    title: {type: String, required: true, trim: true, maxlength: 180},
    body: {type: String, required: true, maxlength: 4000},
    targetAll: {type: Boolean, default: true},
    recipientIds: {type: [String], default: []},
    sentBy: {type: Schema.Types.ObjectId, ref: 'User', required: true},
    sentByName: {type: String, required: true},
  },
  {timestamps: {createdAt: true, updatedAt: false}},
);

export const AnnouncementModel =
  mongoose.models.Announcement || mongoose.model('Announcement', AnnouncementSchema);
