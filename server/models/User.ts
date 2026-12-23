import mongoose, {Schema} from 'mongoose';

const NotificationPrefsSchema = new Schema(
  {
    emailOnTaskAssigned: {type: Boolean, default: true},
    emailOnUpdates: {type: Boolean, default: true},
    emailOnDeadlines: {type: Boolean, default: true},
    inAppEnabled: {type: Boolean, default: true},
  },
  {_id: false},
);

const UserSchema = new Schema(
  {
    internCode: {type: String, trim: true, default: '', maxlength: 40},
    name: {type: String, required: true, trim: true, maxlength: 120},
    email: {type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 180},
    passwordHash: {type: String, required: true},
    role: {type: String, enum: ['admin', 'intern'], required: true, default: 'intern'},
    department: {type: String, trim: true, default: 'Software Engineering', maxlength: 80},
    title: {type: String, trim: true, default: 'Intern', maxlength: 80},
    collegeName: {type: String, trim: true, default: '', maxlength: 180},
    dateOfJoining: {type: Date, default: Date.now},
    phone: {type: String, trim: true, default: '', maxlength: 40},
    avatarUrl: {type: String, default: ''},
    isActive: {type: Boolean, default: true},
    accountActivated: {type: Boolean, default: true},
    notificationPrefs: {type: NotificationPrefsSchema, default: () => ({})},
    lastActiveAt: {type: Date, default: null},
  },
  {timestamps: true},
);

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
