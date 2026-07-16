/**
 * Script reset mật khẩu admin trên MySQL hosting
 * Chạy: node reset_admin_password.js [mật_khẩu_mới]
 * Mặc định mật khẩu mới: admin123
 */
const crypto = require('crypto');
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

function loadEnvFile(filePath = path.join(__dirname, '.env')) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const separator = trimmed.indexOf('=');
    if (separator === -1) return;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) process.env[key] = value;
  });
}

loadEnvFile();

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
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

const MYSQL_STATE_TABLE = process.env.DB_STATE_TABLE || 'hrm_state';
const newPassword = process.argv[2] || 'admin123';

async function main() {
  const MYSQL_ENABLED = process.env.DB_CLIENT === 'mysql' || String(process.env.DATABASE_URL || '').startsWith('mysql://');
  
  console.log('DB_CLIENT:', process.env.DB_CLIENT);
  console.log('MYSQL_ENABLED:', MYSQL_ENABLED);
  console.log('New password to set:', newPassword);

  const newHash = hashPassword(newPassword);
  console.log('New hash:', newHash);
  console.log('Hash length:', newHash.split('$')[4].length);

  if (MYSQL_ENABLED) {
    // Reset trên MySQL
    const config = {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      waitForConnections: true,
      connectionLimit: 5,
      charset: 'utf8mb4',
    };
    console.log('\nConnecting to MySQL:', config.host, config.database);
    
    let pool;
    try {
      pool = mysql.createPool(config);
      const [rows] = await pool.query(`SELECT data FROM \`${MYSQL_STATE_TABLE}\` WHERE id = ? LIMIT 1`, ['main']);
      
      if (!rows.length) {
        console.error('ERROR: No data found in MySQL table', MYSQL_STATE_TABLE);
        await pool.end();
        return;
      }
      
      const db = JSON.parse(rows[0].data);
      console.log('\nCurrent adminAccounts:', JSON.stringify(db.adminAccounts?.map(a => ({
        id: a.id, username: a.username, status: a.status, hashLen: a.passwordHash?.split('$')[4]?.length
      })), null, 2));
      
      // Reset all admin passwords
      if (!db.adminAccounts || !db.adminAccounts.length) {
        db.adminAccounts = [{
          id: 'ADM001', username: 'admin', fullName: 'Admin HR',
          systemRole: 'hr_admin', passwordHash: newHash, status: 'ACTIVE'
        }];
        console.log('Created new admin account');
      } else {
        for (const acc of db.adminAccounts) {
          acc.passwordHash = newHash;
          console.log(`Reset password for: ${acc.username}`);
        }
      }
      
      // Clear sessions to force re-login
      db.sessions = [];
      
      await pool.query(
        `INSERT INTO \`${MYSQL_STATE_TABLE}\` (id, data) VALUES (?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)`,
        ['main', JSON.stringify(db)]
      );
      
      console.log('\n✅ MySQL updated successfully!');
      console.log('Admin username: admin');
      console.log('Admin password:', newPassword);
      await pool.end();
    } catch (err) {
      console.error('MySQL Error:', err.message);
      if (pool) await pool.end().catch(() => {});
    }
  } else {
    // Reset trên JSON file
    const dbPath = path.join(__dirname, 'data', 'hrm-db.json');
    const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    
    if (!db.adminAccounts || !db.adminAccounts.length) {
      db.adminAccounts = [{
        id: 'ADM001', username: 'admin', fullName: 'Admin HR',
        systemRole: 'hr_admin', passwordHash: newHash, status: 'ACTIVE'
      }];
    } else {
      for (const acc of db.adminAccounts) {
        const oldHashLen = acc.passwordHash?.split('$')[4]?.length;
        acc.passwordHash = newHash;
        console.log(`Reset password for: ${acc.username} (old hash length was ${oldHashLen})`);
      }
    }
    db.sessions = [];
    
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf8');
    console.log('\n✅ JSON DB updated successfully!');
    console.log('Admin username: admin');
    console.log('Admin password:', newPassword);
    
    // Verify
    const ok = verifyPassword(newPassword, db.adminAccounts[0].passwordHash);
    console.log('Verification:', ok ? '✅ PASSED' : '❌ FAILED');
  }
}

main().catch(console.error);
