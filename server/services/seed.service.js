import { config } from '../config/env.js';
import { User } from '../models/User.js';
import { Profile } from '../models/Profile.js';

// Creates the first Super Admin from SUPERADMIN_EMAIL / SUPERADMIN_PASSWORD if none exists yet.
export async function ensureSuperAdmin() {
  const { SUPERADMIN_EMAIL: email, SUPERADMIN_PASSWORD: password, SUPERADMIN_NAME: name } = config;
  if (!email || !password) return;
  if (await User.exists({ role: 'superadmin' })) return;

  if (password.length < 10) {
    console.warn('[seed] SUPERADMIN_PASSWORD must be at least 10 characters - super admin not created');
    return;
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    existing.role = 'superadmin';
    existing.isEmailVerified = true;
    await existing.save();
    console.log(`[seed] Promoted ${email} to superadmin`);
    return;
  }

  const user = await User.create({ name, email, password, role: 'superadmin', isEmailVerified: true });
  await Profile.create({ user: user._id, name: 'Admin', type: 'adult', isDefault: true });
  console.log(`[seed] Super admin created: ${email}`);
}
