import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Admin, PERMISSIONS, PERMISSION_KEYS, Role } from '../../models/rbac.js';
import { User } from '../../models/User.js';
import { Profile } from '../../models/Profile.js';
import { revokeAllSessions } from '../../services/session.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const oid = (v) => mongoose.isValidObjectId(v);

// ---------------------------------------------------------------- Permissions & roles
export const listPermissions = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { items: PERMISSIONS } });
});

export const roleSchema = z.object({
  name: z.string().trim().min(2).max(50),
  description: z.string().trim().max(300).optional(),
  permissions: z.array(z.enum(PERMISSION_KEYS)).min(1, 'Choose at least one permission'),
});

export const listRoles = asyncHandler(async (req, res) => {
  const [roles, counts] = await Promise.all([
    Role.find().sort({ isSystem: -1, name: 1 }).lean(),
    Admin.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
  ]);
  const used = new Map(counts.map((c) => [c._id.toString(), c.n]));
  res.json({ success: true, data: { items: roles.map((r) => ({ ...r, admins: used.get(r._id.toString()) ?? 0 })) } });
});

export const createRole = asyncHandler(async (req, res) => {
  if (await Role.exists({ name: new RegExp(`^${req.body.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') })) throw ApiError.conflict('A role with this name already exists');
  const role = await Role.create({ ...req.body, createdBy: req.user._id });
  res.status(201).json({ success: true, data: { item: role } });
});

export const updateRole = asyncHandler(async (req, res) => {
  const role = oid(req.params.id) && (await Role.findById(req.params.id));
  if (!role) throw ApiError.notFound('Role not found');
  role.set(req.body);
  await role.save();
  res.json({ success: true, data: { item: role } });
});

export const deleteRole = asyncHandler(async (req, res) => {
  const role = oid(req.params.id) && (await Role.findById(req.params.id));
  if (!role) throw ApiError.notFound('Role not found');
  if (role.isSystem) throw ApiError.badRequest('Default roles cannot be deleted (you can edit them)');
  if (await Admin.exists({ role: role._id })) throw ApiError.conflict('This role is assigned to an admin. Change their role first.');
  await role.deleteOne();
  res.json({ success: true, data: { deleted: role._id } });
});

// ---------------------------------------------------------------- Admins
export const listAdmins = asyncHandler(async (req, res) => {
  const users = await User.find({ role: { $in: ['admin', 'superadmin'] } }).sort({ role: -1, createdAt: 1 }).lean();
  const admins = await Admin.find({ user: { $in: users.map((u) => u._id) } }).populate('role', 'name permissions').populate('createdBy', 'name').lean();
  const byUser = new Map(admins.map((a) => [a.user.toString(), a]));
  res.json({
    success: true,
    data: {
      items: users.map((u) => {
        const a = byUser.get(u._id.toString());
        return {
          id: u._id.toString(), name: u.name, email: u.email, role: u.role, status: u.status, lastLoginAt: u.lastLoginAt, createdAt: u.createdAt,
          adminRole: a?.role ? { id: a.role._id.toString(), name: a.role.name, permissions: a.role.permissions } : null,
          notes: a?.notes ?? '', createdBy: a?.createdBy?.name ?? null,
        };
      }),
    },
  });
});

export const createAdminSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().min(2).max(60).optional(),
  roleId: z.string().refine(oid, 'Choose a role'),
  notes: z.string().trim().max(300).optional(),
});

// POST /api/super/admins - promote an existing user, or create a new admin account
export const createAdmin = asyncHandler(async (req, res) => {
  const { email, name, roleId, notes } = req.body;
  const role = await Role.findById(roleId);
  if (!role) throw ApiError.badRequest('Role not found');
  let user = await User.findOne({ email });
  let tempPassword = null;

  if (user) {
    if (user.role === 'superadmin') throw ApiError.badRequest('This user is a Super Admin');
    if (user.role === 'admin') throw ApiError.conflict('This user is already an admin. Edit them to change the role.');
    if (user.status === 'blocked') throw ApiError.badRequest('A blocked user cannot be made an admin');
    user.role = 'admin';
    user.tokenVersion += 1; // new role takes effect on next token
    await user.save();
  } else {
    if (!name) throw ApiError.badRequest('A name is required for a new account');
    tempPassword = `Stv-${crypto.randomBytes(9).toString('base64url')}9`;
    user = await User.create({ name, email, password: tempPassword, role: 'admin', isEmailVerified: true });
    await Profile.create({ user: user._id, name: name.split(' ')[0].slice(0, 30), type: 'adult', isDefault: true });
  }
  await Admin.findOneAndUpdate({ user: user._id }, { user: user._id, role: role._id, notes: notes ?? '', createdBy: req.user._id }, { upsert: true });

  res.status(201).json({
    success: true,
    message: tempPassword ? 'Admin account created. Share the temporary password securely; it should be changed after the first login.' : 'The user is now an admin',
    data: { id: user._id.toString(), email: user.email, role: role.name, tempPassword },
  });
});

export const updateAdminSchema = z.object({ roleId: z.string().refine(oid).optional(), notes: z.string().trim().max(300).optional() });

export const updateAdmin = asyncHandler(async (req, res) => {
  const user = oid(req.params.userId) && (await User.findById(req.params.userId));
  if (!user || user.role !== 'admin') throw ApiError.notFound('Admin not found');
  const patch = {};
  if (req.body.roleId) {
    if (!(await Role.exists({ _id: req.body.roleId }))) throw ApiError.badRequest('Role not found');
    patch.role = req.body.roleId;
  }
  if (req.body.notes !== undefined) patch.notes = req.body.notes;
  await Admin.findOneAndUpdate({ user: user._id }, patch, { upsert: !!patch.role });
  res.json({ success: true });
});

// DELETE /api/super/admins/:userId?mode=demote|delete
export const removeAdmin = asyncHandler(async (req, res) => {
  const user = oid(req.params.userId) && (await User.findById(req.params.userId));
  if (!user || user.role !== 'admin') throw ApiError.notFound('Admin not found');
  await Admin.deleteOne({ user: user._id });
  await revokeAllSessions(user._id);
  if (req.query.mode === 'delete') {
    await Profile.deleteMany({ user: user._id });
    await user.deleteOne();
    return res.json({ success: true, message: 'Admin account deleted' });
  }
  user.role = 'user';
  user.tokenVersion += 1;
  await user.save();
  return res.json({ success: true, message: 'Admin access removed (the account is now a normal user)' });
});

// Seed the permission reference collection + default roles (idempotent)
export async function seedRbac() {
  for (const p of PERMISSIONS) {
    await mongoose.model('Permission').updateOne({ key: p.key }, { $set: p }, { upsert: true });
  }
  const { DEFAULT_ROLES } = await import('../../models/rbac.js');
  for (const r of DEFAULT_ROLES) {
    await Role.updateOne({ name: r.name }, { $setOnInsert: { ...r, isSystem: true } }, { upsert: true });
  }
  // Any admin user without an Admin record gets "Full Admin" so nobody is locked out after upgrading
  const full = await Role.findOne({ name: 'Full Admin' });
  const admins = await User.find({ role: 'admin' }).select('_id').lean();
  for (const a of admins) {
    await Admin.updateOne({ user: a._id }, { $setOnInsert: { user: a._id, role: full._id } }, { upsert: true });
  }
}
