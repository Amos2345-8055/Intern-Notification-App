import mongoose, {Schema} from 'mongoose';

const AttachmentSchema = new Schema(
  {
    id: {type: String, required: true},
    originalName: {type: String, required: true, maxlength: 255},
    storedName: {type: String, required: true},
    mimeType: {type: String, required: true},
    size: {type: Number, required: true},
    uploadedBy: {type: String, required: true},
    uploadedAt: {type: Date, default: Date.now},
  },
  {_id: false},
);

const SubmissionSchema = new Schema(
  {
    id: {type: String, required: true},
    note: {type: String, default: '', maxlength: 3000},
    attachments: {type: [AttachmentSchema], default: []},
    submittedAt: {type: Date, default: Date.now},
  },
  {_id: false},
);

const ReviewSchema = new Schema(
  {
    decision: {type: String, enum: ['Approved', 'Changes Requested'], required: true},
    comment: {type: String, default: '', maxlength: 2000},
    reviewedBy: {type: String, required: true},
    reviewedByName: {type: String, required: true},
    reviewedAt: {type: Date, default: Date.now},
  },
  {_id: false},
);

const CommentSchema = new Schema(
  {
    id: {type: String, required: true},
    authorId: {type: String, required: true},
    authorName: {type: String, required: true},
    authorRole: {type: String, enum: ['admin', 'intern'], required: true},
    body: {type: String, required: true, maxlength: 2000},
    createdAt: {type: Date, default: Date.now},
  },
  {_id: false},
);

const AssignmentSchema = new Schema(
  {
    internId: {type: Schema.Types.ObjectId, ref: 'User', required: true},
    status: {
      type: String,
      enum: ['Assigned', 'Viewed', 'In Progress', 'Awaiting Approval', 'Completed'],
      default: 'Assigned',
    },
    progress: {type: Number, min: 0, max: 100, default: 0},
    submissions: {type: [SubmissionSchema], default: []},
    review: {type: ReviewSchema, default: null},
    comments: {type: [CommentSchema], default: []},
    reminder24hSent: {type: Boolean, default: false},
    overdueNotified: {type: Boolean, default: false},
    viewedAt: {type: Date, default: null},
    lastUpdatedAt: {type: Date, default: Date.now},
  },
  {_id: false},
);

const TaskSchema = new Schema(
  {
    taskCode: {type: String, trim: true, default: '', maxlength: 40},
    title: {type: String, required: true, trim: true, maxlength: 180},
    description: {type: String, default: '', maxlength: 5000},
    instructions: {type: String, default: '', maxlength: 3000},
    priority: {type: String, enum: ['Low', 'Medium', 'High'], default: 'Medium'},
    startDate: {type: Date, default: Date.now},
    deadline: {type: Date, required: true},
    createdBy: {type: Schema.Types.ObjectId, ref: 'User', required: true},
    attachments: {type: [AttachmentSchema], default: []},
    assignments: {type: [AssignmentSchema], default: []},
  },
  {timestamps: true},
);

TaskSchema.index({deadline: 1});
TaskSchema.index({'assignments.internId': 1});

export const TaskModel = mongoose.models.Task || mongoose.model('Task', TaskSchema);
