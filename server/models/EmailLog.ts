import mongoose, {Schema} from 'mongoose';

const EmailLogSchema = new Schema(
  {
    toEmail: {type: String, required: true},
    toName: {type: String, required: true},
    subject: {type: String, required: true},
    body: {type: String, required: true},
    kind: {
      type: String,
      enum: [
        'account_activation',
        'password_reset',
        'task_assigned',
        'deadline_reminder',
        'progress_update',
        'submission',
        'feedback',
        'invitation',
      ],
      required: true,
    },
    taskId: {type: String, default: null},
    deliveryStatus: {
      type: String,
      enum: ['sent_smtp', 'queued_preview', 'failed'],
      required: true,
    },
    errorMessage: {type: String, default: null},
  },
  {timestamps: {createdAt: true, updatedAt: false}},
);

export const EmailLogModel =
  mongoose.models.EmailLog || mongoose.model('EmailLog', EmailLogSchema);
