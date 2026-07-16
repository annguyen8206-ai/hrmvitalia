
require('dotenv').config();
const mysql = require('mysql2/promise');

async function updateDb() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT
  });
  
  try {
    const [rows] = await pool.query('SELECT data FROM hrm_state WHERE id = ?', ['main']);
    if (rows.length > 0) {
      const db = JSON.parse(rows[0].data);
      let changed = false;
      const unpaidLeave = db.leaveTypes.find(lt => lt.code === 'UNPAID_LEAVE');
      if (unpaidLeave && unpaidLeave.approvalLevel === 2) {
        unpaidLeave.approvalLevel = 1;
        changed = true;
      }
      
      if (changed) {
        await pool.query('UPDATE hrm_state SET data = ? WHERE id = ?', [JSON.stringify(db), 'main']);
        console.log('Successfully updated UNPAID_LEAVE approvalLevel to 1 in MySQL.');
      } else {
        console.log('UNPAID_LEAVE is not found or already has approvalLevel 1 in MySQL.');
      }
    } else {
      console.log('No data found in MySQL hrm_state.');
    }
  } catch (err) {
    console.error('Error updating DB:', err);
  } finally {
    await pool.end();
  }
}
updateDb();
