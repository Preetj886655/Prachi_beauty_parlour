// scripts/grant-admin.js
// The configured ADMIN_EMAIL must already have a customer account.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const User = require('../models/User');

async function grantSuperAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!email) {
    throw new Error('Set ADMIN_EMAIL in backend/.env to the account that should receive Admin access.');
  }
  if (!process.env.MONGO_URI) {
    throw new Error('Set MONGO_URI in backend/.env before running this command.');
  }

  await mongoose.connect(process.env.MONGO_URI);
  const user = await User.findOne({ email });
  if (!user) {
    throw new Error('No account found for ADMIN_EMAIL. Sign up with that address first, then run this command again.');
  }

  const otherAdmins = await User.find({
    role: 'super_admin',
    _id: { $ne: user._id }
  }).select('_id');
  const transferRequested = process.argv.includes('--transfer');
  if (otherAdmins.length > 0 && !transferRequested) {
    throw new Error('A different Super Admin is already configured. To explicitly transfer access, run npm run admin:grant -- --transfer.');
  }

  user.role = 'super_admin';
  user.isActive = true;
  user.permissions = [];
  await user.save();

  if (otherAdmins.length > 0) {
    await User.updateMany(
      { _id: { $in: otherAdmins.map(admin => admin._id) }, role: 'super_admin' },
      { $set: { role: 'user', permissions: [] } }
    );
  }

  console.log(`✅ Super Admin access granted to the configured account${otherAdmins.length ? `; demoted ${otherAdmins.length} previous Super Admin account(s)` : ''}.`);
  console.log('Sign out and sign in again to refresh your dashboard permissions.');
}

grantSuperAdmin()
  .catch(error => {
    console.error(`Could not grant Super Admin access: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
