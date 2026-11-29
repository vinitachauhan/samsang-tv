import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// Every permission an admin role can hold. Super Admin implicitly has all of them.
export const PERMISSIONS = [
  { key: 'dashboard:view', module: 'Dashboard', label: 'View the dashboard and stats' },
  { key: 'content:manage', module: 'Content', label: 'Add, edit and delete movies, serials and web series' },
  { key: 'content:publish', module: 'Content', label: 'Publish content and approve submissions' },
  { key: 'videos:manage', module: 'Videos', label: 'Upload videos, processing, subtitles' },
  { key: 'taxonomy:manage', module: 'Categories', label: 'Categories, genres, languages' },
  { key: 'live:manage', module: 'Live TV', label: 'Live TV channels' },
  { key: 'users:view', module: 'Users', label: 'View users and their activity' },
  { key: 'users:manage', module: 'Users', label: 'Edit, block and delete users' },
  { key: 'ads:manage', module: 'Advertisements', label: 'Manage ads' },
  { key: 'notifications:manage', module: 'Notifications', label: 'Send notifications' },
  { key: 'reviews:moderate', module: 'Reviews', label: 'Moderate reviews' },
  { key: 'reports:manage', module: 'Reports', label: 'Handle content reports' },
];
export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

// ---------------------------------------------------------------- Permission (reference collection)
const permissionSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  module: { type: String, required: true },
  label: { type: String, required: true },
}, { timestamps: true });
export const Permission = mongoose.model('Permission', permissionSchema);

// ---------------------------------------------------------------- Role
const roleSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 50, unique: true },
  description: { type: String, trim: true, maxlength: 300, default: '' },
  permissions: [{ type: String, enum: PERMISSION_KEYS }],
  isSystem: { type: Boolean, default: false }, // seeded defaults cannot be deleted
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
export const Role = mongoose.model('Role', roleSchema);

// ---------------------------------------------------------------- Admin (one per admin user)
// Logins stay in `users` (role = 'admin'); this holds the admin-only details.
const adminSchema = new mongoose.Schema({
  user: { type: ObjectId, ref: 'User', required: true, unique: true },
  role: { type: ObjectId, ref: 'Role', required: true },
  notes: { type: String, trim: true, maxlength: 300, default: '' },
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
export const Admin = mongoose.model('Admin', adminSchema);

export const DEFAULT_ROLES = [
  { name: 'Full Admin', description: 'Everything except the Super Admin system settings', permissions: PERMISSION_KEYS },
  { name: 'Content Manager', description: 'Manages content and videos; publishing needs approval', permissions: ['dashboard:view', 'content:manage', 'videos:manage', 'taxonomy:manage', 'live:manage'] },
  { name: 'Content Publisher', description: 'Manages content and can publish / approve', permissions: ['dashboard:view', 'content:manage', 'content:publish', 'videos:manage', 'taxonomy:manage', 'live:manage'] },
  { name: 'Moderator', description: 'Looks after reviews, reports and users', permissions: ['dashboard:view', 'reviews:moderate', 'reports:manage', 'users:view', 'users:manage'] },
  { name: 'Marketing', description: 'Ads and notifications', permissions: ['dashboard:view', 'ads:manage', 'notifications:manage'] },
];
