// ============================================================
//  SMART HOSTEL MANAGEMENT SYSTEM — REST API
//  Student: Abdullah Khan | Reg: 250901007 | IST Islamabad
//  DBS Final Project — Backend Server
// ============================================================

const express = require('express');
const sql     = require('mssql');
const cors    = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// ── SQL Server Connection Config ──────────────────────────────
// Change server/userName/password to match your SSMS setup
const dbConfig = {
  server:   'localhost',              // or your PC name e.g. 'DESKTOP-ABC123'
  database: 'HostelManagementDB',
  options: {
    encrypt:                 false,
    trustServerCertificate:  true,
    enableArithAbort:        true
  },
  authentication: {
    type: 'default',
    options: {
      userName: 'sa',                 // ← your SSMS login
      password: 'Admin123'    // ← your SSMS password
    }
  }
};

// ── Connect on startup ────────────────────────────────────────
let dbConnected = false;

sql.connect(dbConfig)
  .then(() => {
    dbConnected = true;
    console.log('✅ Connected to SQL Server — HostelManagementDB');
  })
  .catch(err => {
    console.error('❌ Could not connect to SQL Server:', err.message);
    console.warn('⚠️  API will still start but DB calls will fail.');
  });

// ── Helper: run a query safely ────────────────────────────────
async function runQuery(queryFn, res) {
  try {
    const result = await queryFn();
    res.json(result);
  } catch (err) {
    console.error('DB Error:', err.message);
    res.status(200).json({ error: err.message });
  }
}

// ── Health check ──────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', dbConnected });
});

// ── Debug: see raw allocation table ───────────────────────────
app.get('/api/debug/allocations', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    const result = await pool.request()
      .query('SELECT a.*, r.name as resident_name, rm.room_number FROM Allocation a JOIN Resident r ON a.resident_id=r.resident_id JOIN Room rm ON a.room_id=rm.room_id ORDER BY a.allocation_id DESC');
    return result.recordset;
  }, res);
});

// =============================================================
//  AUTH
// =============================================================

// POST /api/auth/login
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .input('email',         sql.VarChar(100), email)
      .input('password_hash', sql.VarChar(255), password)
      .execute('sp_AdminLogin');
    return result.recordset[0] || { success: 0, message: 'Invalid credentials.' };
  }, res);
});

// =============================================================
//  DASHBOARD
// =============================================================

// GET /api/stats
app.get('/api/stats', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request().execute('sp_GetDashboardStats');
    return result.recordset[0];
  }, res);
});

// =============================================================
//  RESIDENTS
// =============================================================

// GET /api/residents
app.get('/api/residents', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .query('SELECT * FROM Resident ORDER BY resident_id DESC');
    return result.recordset;
  }, res);
});

// POST /api/residents
app.post('/api/residents', (req, res) => {
  const { name, cnic, phone, email, gender, address, join_date } = req.body;
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .input('name',      sql.NVarChar(100), name)
      .input('cnic',      sql.VarChar(20),   cnic)
      .input('phone',     sql.VarChar(15),   phone)
      .input('email',     sql.VarChar(100),  email     || null)
      .input('gender',    sql.VarChar(10),   gender)
      .input('address',   sql.NVarChar(255), address   || null)
      .input('join_date', sql.Date,          join_date || null)
      .execute('sp_AddResident');
    return result.recordset[0];
  }, res);
});

// DELETE /api/residents/:id
app.delete('/api/residents/:id', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query('DELETE FROM Resident WHERE resident_id = @id');
    return { success: true };
  }, res);
});

// =============================================================
//  ROOMS
// =============================================================

// GET /api/rooms
app.get('/api/rooms', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .query('SELECT * FROM Room ORDER BY room_id');
    return result.recordset;
  }, res);
});

// POST /api/rooms
app.post('/api/rooms', (req, res) => {
  const { room_number, floor, capacity, status } = req.body;
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .input('room_number', sql.VarChar(20), room_number)
      .input('floor',       sql.Int,         parseInt(floor))
      .input('capacity',    sql.Int,         parseInt(capacity))
      .input('status',      sql.VarChar(20), status || 'Available')
      .execute('sp_AddRoom');
    return result.recordset[0];
  }, res);
});

// DELETE /api/rooms/:id
app.delete('/api/rooms/:id', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query('DELETE FROM Room WHERE room_id = @id');
    return { success: true };
  }, res);
});

// =============================================================
//  ALLOCATIONS
// =============================================================

// GET /api/allocations
app.get('/api/allocations', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .query('SELECT * FROM vw_ActiveAllocations ORDER BY allocation_id DESC');
    return result.recordset;
  }, res);
});

// POST /api/allocations
app.post('/api/allocations', (req, res) => {
  const { resident_id, room_id, alloc_date, checkout_date } = req.body;
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    // Insert directly (bypass SP to avoid UQ constraint issue on re-allocation)
    await pool.request()
      .input('resident_id',   sql.Int,  parseInt(resident_id))
      .input('room_id',       sql.Int,  parseInt(room_id))
      .input('alloc_date',    sql.Date, alloc_date || null)
      .input('checkout_date', sql.Date, (checkout_date && checkout_date !== 'null') ? checkout_date : null)
      .query(`INSERT INTO Allocation (resident_id, room_id, alloc_date, checkout_date)
              VALUES (@resident_id, @room_id, @alloc_date, @checkout_date)`);
    // Update room occupancy
    await pool.request()
      .input('room_id', sql.Int, parseInt(room_id))
      .execute('sp_UpdateRoomOccupancy');
    // Return the newly created allocation with full joined data
    const result = await pool.request()
      .input('rid', sql.Int, parseInt(resident_id))
      .query('SELECT * FROM vw_ActiveAllocations WHERE resident_id = @rid');
    return result.recordset[0] || { success: true };
  }, res);
});

// DELETE /api/allocations/:id
app.delete('/api/allocations/:id', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    // Get room_id before deleting
    const roomRes = await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query('SELECT room_id FROM Allocation WHERE allocation_id = @id');
    const room_id = roomRes.recordset[0]?.room_id;

    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query('DELETE FROM Allocation WHERE allocation_id = @id');

    // Update room occupied count via stored procedure
    if (room_id) {
      await pool.request()
        .input('room_id', sql.Int, room_id)
        .execute('sp_UpdateRoomOccupancy');
    }
    return { success: true };
  }, res);
});

// =============================================================
//  FEES
// =============================================================

// GET /api/fees
app.get('/api/fees', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .query('SELECT f.*, r.name AS resident_name FROM Fee f JOIN Resident r ON f.resident_id = r.resident_id ORDER BY f.fee_id DESC');
    return result.recordset;
  }, res);
});

// POST /api/fees
app.post('/api/fees', (req, res) => {
  const { resident_id, month, amount, due_date, status } = req.body;
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .input('resident_id', sql.Int,          parseInt(resident_id))
      .input('month',       sql.VarChar(20),  month)
      .input('amount',      sql.Decimal(10,2),parseFloat(amount))
      .input('due_date',    sql.Date,         due_date)
      .input('status',      sql.VarChar(10),  status || 'Pending')
      .execute('sp_AddFee');
    return result.recordset[0];
  }, res);
});

// PUT /api/fees/:id/pay
app.put('/api/fees/:id/pay', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('fee_id', sql.Int, parseInt(req.params.id))
      .execute('sp_MarkFeePaid');
    return { success: true };
  }, res);
});

// DELETE /api/fees/:id
app.delete('/api/fees/:id', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query('DELETE FROM Fee WHERE fee_id = @id');
    return { success: true };
  }, res);
});

// =============================================================
//  COMPLAINTS
// =============================================================

// GET /api/complaints
app.get('/api/complaints', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .query('SELECT c.*, r.name AS resident_name FROM Complaint c JOIN Resident r ON c.resident_id = r.resident_id ORDER BY c.complaint_id DESC');
    return result.recordset;
  }, res);
});

// POST /api/complaints
app.post('/api/complaints', (req, res) => {
  const { resident_id, complaint_text, complaint_date, status } = req.body;
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .input('resident_id',     sql.Int,          parseInt(resident_id))
      .input('complaint_text',  sql.NVarChar(sql.MAX), complaint_text)
      .input('complaint_date',  sql.Date,         complaint_date || null)
      .input('status',          sql.VarChar(15),  status || 'Open')
      .execute('sp_AddComplaint');
    return result.recordset[0];
  }, res);
});

// PUT /api/complaints/:id/resolve
app.put('/api/complaints/:id/resolve', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('complaint_id', sql.Int, parseInt(req.params.id))
      .execute('sp_ResolveComplaint');
    return { success: true };
  }, res);
});

// DELETE /api/complaints/:id
app.delete('/api/complaints/:id', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query('DELETE FROM Complaint WHERE complaint_id = @id');
    return { success: true };
  }, res);
});

// =============================================================
//  START SERVER
// =============================================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Hostel API running at http://localhost:${PORT}`);
  console.log(`📋 Health check: http://localhost:${PORT}/api/health`);
});
