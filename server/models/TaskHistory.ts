import mongoose, {Schema} from 'mongoose';

const TaskHistorySchema = new Schema(
  {
    taskId: {type: String, required: true, index: true},
    taskCode: {type: String, default: ''},
    taskTitle: {type: String, required: true},
    internId: {type: String, required: true, index: true},
    internName: {type: String, required: true},
    previousStatus: {type: String, default: '—'},
    newStatus: {type: String, required: true},
    updatedBy: {type: String, required: true},
    updatedByName: {type: String, required: true},
    updatedByRole: {type: String, enum: ['admin', 'intern'], required: true},
    comment: {type: String, default: '', maxlength: 2000},
    adminFeedback: {type: String, default: '', maxlength: 2000},
  },
  {timestamps: {createdAt: true, updatedAt: false}},
);

TaskHistorySchema.index({createdAt: -1});

export const TaskHistoryModel =
  mongoose.models.TaskHistory || mongoose.model('TaskHistory', TaskHistorySchema);
