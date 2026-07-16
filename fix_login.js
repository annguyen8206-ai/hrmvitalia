const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(String(password || ''), salt, 120000, 32, 'sha256').toString('hex');
  return `pbkdf2$sha256$120000$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored) return false;
  const parts = String(stored).split('$');
  if (parts.length !== 5 || parts[0] !== 'pbkdf2' || parts[1] !== 'sha256') return false;
  const [, , roundsText, salt, expected] = parts;
  const actual = crypto.pbkdf2Sync(String(password || ''), salt, Number(roundsText), 32, 'sha256').toString('hex');
  if (actual.length !== expected.length) {
    console.log('HASH LENGTH MISMATCH! actual:', actual.length, 'expected:', expected.length);
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

// Check current hash in DB
const dbPath = path.join(__dirname, 'data', 'hrm-db.json');
const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
const admin = db.adminAccounts[0];
console.log('Current admin:', admin.username);
console.log('Current hash:', admin.passwordHash);
const parts = String(admin.passwordHash).split('$');
console.log('Parts count:', parts.length);
if (parts.length === 5) {
  console.log('Hash part length:', parts[4].length, '(should be 64)');
}

// Test common passwords
const testPasswords = ['admin', 'admin123', 'Admin@2026', 'Hrm@2026', 'vitalia', 'Vitalia@2026'];
let found = null;
for (const pw of testPasswords) {
  try {
    const ok = verifyPassword(pw, admin.passwordHash);
    if (ok) {
      console.log('PASSWORD FOUND:', pw);
      found = pw;
      break;
    } else {
      console.log('Not match:', pw);
    }
  } catch (e) {
    console.log('Error testing', pw, ':', e.message);
  }
}

// Generate new hash for admin password 'admin123' and fix the DB
console.log('\n--- FIXING DB ---');
const newPassword = 'admin123';
const newHash = hashPassword(newPassword);
console.log('New hash for "admin123":', newHash);

// Update and save DB
db.adminAccounts[0].passwordHash = newHash;
fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf8');
console.log('DB saved! Admin password is now: admin123');
