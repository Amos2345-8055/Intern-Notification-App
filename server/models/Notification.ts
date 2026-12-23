import mongoose, {Schema} from 'mongoose';

const NotificationSchema = new Schema(
  {
    recipientId: {type: Schema.Types.ObjectId, ref: 'User', required: true, index: true},
    type: {
      type: String,
      enum: [
        'account_created',
        'account_activated',
        'task_assigned',
        'task_updated',
        'deadline_reminder',
        'feedback',
        'announcement',
        'progress_update',
        'submission',
        'status_changed',
        'comment',
        'overdue',
        'system',
      ],
      required: true,
    },
    title: {type: String, required: true, maxlength: 180},
    message: {type: String, required: true, maxlength: 1000},
    taskId: {type: String, default: null},
    announcementId: {type: String, default: null},
    isRead: {type: Boolean, default: false, index: true},
    readAt: {type: Date, default: null},
  },
  {timestamps: {createdAt: true, updatedAt: false}},
);

NotificationSchema.index({recipientId: 1, createdAt: -1});

export const NotificationModel =
  mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
