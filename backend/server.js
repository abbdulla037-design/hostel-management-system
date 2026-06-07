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

const dbConfig = {
  server:   'localhost',
  database: 'HostelManagementDB',
  options: {
    encrypt:                false,
    trustServerCertificate: true,
    enableArithAbort:       true
  },
  authentication: {
    type: 'default',
    options: {
      userName: 'sa',
      password: 'Admin123'
    }
  }
};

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

async function runQuery(queryFn, res) {
  try {
    const result = await queryFn();
    res.json(result);
  } catch (err) {
    console.error('DB Error:', err.message);
    res.status(500).json({ error: err.message });
  }
}

// ── Health check ──────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', dbConnected });
});

// ── Debug ─────────────────────────────────────────────────────
app.get('/api/debug/allocations', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    const result = await pool.request()
      .query(`SELECT a.*, r.name as resident_name, rm.room_number
              FROM Allocation a
              JOIN Resident r  ON a.resident_id = r.resident_id
              JOIN Room rm     ON a.room_id     = rm.room_id
              ORDER BY a.allocation_id DESC`);
    return result.recordset;
  }, res);
});

// =============================================================
//  AUTH
// =============================================================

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

app.get('/api/stats', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request().execute('sp_GetDashboardStats');
    return result.recordset[0];
  }, res);
});

// =============================================================
//  RESIDENTS  (GET, POST, PUT, DELETE)
//  Related tables: Allocation, Fee, Complaint
//  — CASCADE DELETE handles Fee+Complaint+Allocation on delete
//  — PUT update: name change reflects in fees/complaints via JOIN
// =============================================================

app.get('/api/residents', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .query('SELECT * FROM Resident ORDER BY resident_id DESC');
    return result.recordset;
  }, res);
});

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

// UPDATE resident — reflects instantly in fees/complaints (they join by resident_id)
app.put('/api/residents/:id', (req, res) => {
  const { name, cnic, phone, email, gender, address } = req.body;
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id',      sql.Int,          parseInt(req.params.id))
      .input('name',    sql.NVarChar(100), name)
      .input('cnic',    sql.VarChar(20),   cnic)
      .input('phone',   sql.VarChar(15),   phone)
      .input('email',   sql.VarChar(100),  email   || null)
      .input('gender',  sql.VarChar(10),   gender)
      .input('address', sql.NVarChar(255), address || null)
      .query(`UPDATE Resident SET
                name    = @name,
                cnic    = @cnic,
                phone   = @phone,
                email   = @email,
                gender  = @gender,
                address = @address
              WHERE resident_id = @id`);
    // Return updated resident with their current room allocation
    const result = await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query(`SELECT r.*,
                rm.room_number AS allocated_room,
                a.allocation_id
              FROM Resident r
              LEFT JOIN Allocation a ON a.resident_id = r.resident_id
                AND (a.checkout_date IS NULL OR a.checkout_date >= CAST(GETDATE() AS DATE))
              LEFT JOIN Room rm ON a.room_id = rm.room_id
              WHERE r.resident_id = @id`);
    return result.recordset[0];
  }, res);
});

// DELETE resident — CASCADE removes their Allocations, Fees, Complaints
app.delete('/api/residents/:id', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query('DELETE FROM Resident WHERE resident_id = @id');
    return { success: true, message: 'Resident and all linked records deleted (CASCADE).' };
  }, res);
});

// =============================================================
//  ROOMS  (GET, POST, PUT, DELETE)
//  Related tables: Allocation
//  — occupied count auto-updated by trigger on Allocation
//  — status auto-updates via trigger when occupied = capacity
//  — CASCADE DELETE removes all Allocations for this room
// =============================================================

app.get('/api/rooms', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .query('SELECT * FROM Room ORDER BY room_id');
    return result.recordset;
  }, res);
});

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

// UPDATE room — capacity/status change reflects in allocation dropdowns
app.put('/api/rooms/:id', (req, res) => {
  const { room_number, floor, capacity, status } = req.body;
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id',          sql.Int,        parseInt(req.params.id))
      .input('room_number', sql.VarChar(20), room_number)
      .input('floor',       sql.Int,         parseInt(floor))
      .input('capacity',    sql.Int,         parseInt(capacity))
      .input('status',      sql.VarChar(20), status)
      .query(`UPDATE Room SET
                room_number = @room_number,
                floor       = @floor,
                capacity    = @capacity,
                status      = @status
              WHERE room_id = @id`);
    // Re-sync room status based on actual occupancy
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query(`UPDATE Room SET
                status = CASE
                  WHEN occupied >= capacity THEN 'Full'
                  WHEN occupied = 0         THEN 'Available'
                  ELSE 'Partially Occupied'
                END
              WHERE room_id = @id`);
    const result = await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query('SELECT * FROM Room WHERE room_id = @id');
    return result.recordset[0];
  }, res);
});

// DELETE room — CASCADE removes all Allocations for this room
app.delete('/api/rooms/:id', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query('DELETE FROM Room WHERE room_id = @id');
    return { success: true, message: 'Room and all linked allocations deleted (CASCADE).' };
  }, res);
});

// =============================================================
//  ALLOCATIONS  (GET, POST, PUT, DELETE)
//  Related tables: Resident, Room
//  — INSERT: auto-increments Room.occupied via DB trigger
//  — DELETE: auto-decrements Room.occupied via DB trigger
//  — Room.status auto-syncs to Full/Available via trigger
// =============================================================

app.get('/api/allocations', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .query('SELECT * FROM vw_ActiveAllocations ORDER BY allocation_id DESC');
    return result.recordset;
  }, res);
});

app.post('/api/allocations', (req, res) => {
  const { resident_id, room_id, alloc_date, checkout_date } = req.body;
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('resident_id',   sql.Int,  parseInt(resident_id))
      .input('room_id',       sql.Int,  parseInt(room_id))
      .input('alloc_date',    sql.Date, alloc_date || null)
      .input('checkout_date', sql.Date, (checkout_date && checkout_date !== 'null') ? checkout_date : null)
      .query(`INSERT INTO Allocation (resident_id, room_id, alloc_date, checkout_date)
              VALUES (@resident_id, @room_id, @alloc_date, @checkout_date)`);

    // Manually sync room occupied count (in case trigger doesn't exist)
    await pool.request()
      .input('room_id', sql.Int, parseInt(room_id))
      .query(`UPDATE Room SET
                occupied = (SELECT COUNT(*) FROM Allocation
                            WHERE room_id = @room_id
                            AND (checkout_date IS NULL OR checkout_date >= CAST(GETDATE() AS DATE))),
                status   = CASE
                  WHEN (SELECT COUNT(*) FROM Allocation WHERE room_id = @room_id
                        AND (checkout_date IS NULL OR checkout_date >= CAST(GETDATE() AS DATE))) >= capacity
                  THEN 'Full'
                  WHEN (SELECT COUNT(*) FROM Allocation WHERE room_id = @room_id
                        AND (checkout_date IS NULL OR checkout_date >= CAST(GETDATE() AS DATE))) = 0
                  THEN 'Available'
                  ELSE 'Partially Occupied'
                END
              WHERE room_id = @room_id`);

    const result = await pool.request()
      .input('rid', sql.Int, parseInt(resident_id))
      .query('SELECT * FROM vw_ActiveAllocations WHERE resident_id = @rid ORDER BY allocation_id DESC');
    return result.recordset[0] || { success: true };
  }, res);
});

// UPDATE allocation checkout date (check-out a resident)
app.put('/api/allocations/:id/checkout', (req, res) => {
  const { checkout_date, room_id } = req.body;
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id',            sql.Int,  parseInt(req.params.id))
      .input('checkout_date', sql.Date, checkout_date)
      .query(`UPDATE Allocation SET checkout_date = @checkout_date WHERE allocation_id = @id`);

    // Sync room occupied count after checkout
    await pool.request()
      .input('room_id', sql.Int, parseInt(room_id))
      .query(`UPDATE Room SET
                occupied = (SELECT COUNT(*) FROM Allocation
                            WHERE room_id = @room_id
                            AND (checkout_date IS NULL OR checkout_date >= CAST(GETDATE() AS DATE))),
                status   = CASE
                  WHEN (SELECT COUNT(*) FROM Allocation WHERE room_id = @room_id
                        AND (checkout_date IS NULL OR checkout_date >= CAST(GETDATE() AS DATE))) >= capacity
                  THEN 'Full'
                  WHEN (SELECT COUNT(*) FROM Allocation WHERE room_id = @room_id
                        AND (checkout_date IS NULL OR checkout_date >= CAST(GETDATE() AS DATE))) = 0
                  THEN 'Available'
                  ELSE 'Partially Occupied'
                END
              WHERE room_id = @room_id`);
    return { success: true };
  }, res);
});

// DELETE allocation — also syncs room occupied count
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

    // Sync room count after delete
    if (room_id) {
      await pool.request()
        .input('room_id', sql.Int, room_id)
        .query(`UPDATE Room SET
                  occupied = (SELECT COUNT(*) FROM Allocation
                              WHERE room_id = @room_id
                              AND (checkout_date IS NULL OR checkout_date >= CAST(GETDATE() AS DATE))),
                  status   = CASE
                    WHEN (SELECT COUNT(*) FROM Allocation WHERE room_id = @room_id
                          AND (checkout_date IS NULL OR checkout_date >= CAST(GETDATE() AS DATE))) >= capacity
                    THEN 'Full'
                    WHEN (SELECT COUNT(*) FROM Allocation WHERE room_id = @room_id
                          AND (checkout_date IS NULL OR checkout_date >= CAST(GETDATE() AS DATE))) = 0
                    THEN 'Available'
                    ELSE 'Partially Occupied'
                  END
                WHERE room_id = @room_id`);
    }
    return { success: true, message: 'Allocation deleted. Room count updated.' };
  }, res);
});

// =============================================================
//  FEES  (GET, POST, PUT pay, PUT update, DELETE)
//  Related tables: Resident (FK resident_id)
//  — fees always show resident name via JOIN
// =============================================================

app.get('/api/fees', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .query(`SELECT f.*, r.name AS resident_name
              FROM Fee f
              JOIN Resident r ON f.resident_id = r.resident_id
              ORDER BY f.fee_id DESC`);
    return result.recordset;
  }, res);
});

app.post('/api/fees', (req, res) => {
  const { resident_id, month, amount, due_date, status } = req.body;
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .input('resident_id', sql.Int,           parseInt(resident_id))
      .input('month',       sql.VarChar(20),   month)
      .input('amount',      sql.Decimal(10,2), parseFloat(amount))
      .input('due_date',    sql.Date,          due_date)
      .input('status',      sql.VarChar(10),   status || 'Pending')
      .execute('sp_AddFee');
    return result.recordset[0];
  }, res);
});

// UPDATE fee record
app.put('/api/fees/:id', (req, res) => {
  const { month, amount, due_date, status } = req.body;
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id',       sql.Int,           parseInt(req.params.id))
      .input('month',    sql.VarChar(20),   month)
      .input('amount',   sql.Decimal(10,2), parseFloat(amount))
      .input('due_date', sql.Date,          due_date)
      .input('status',   sql.VarChar(10),   status)
      .query(`UPDATE Fee SET
                month    = @month,
                amount   = @amount,
                due_date = @due_date,
                status   = @status
              WHERE fee_id = @id`);
    return { success: true };
  }, res);
});

// Mark fee as paid
app.put('/api/fees/:id/pay', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('fee_id', sql.Int, parseInt(req.params.id))
      .execute('sp_MarkFeePaid');
    return { success: true };
  }, res);
});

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
//  COMPLAINTS  (GET, POST, PUT resolve, PUT update, DELETE)
//  Related tables: Resident (FK resident_id)
// =============================================================

app.get('/api/complaints', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .query(`SELECT c.*, r.name AS resident_name
              FROM Complaint c
              JOIN Resident r ON c.resident_id = r.resident_id
              ORDER BY c.complaint_id DESC`);
    return result.recordset;
  }, res);
});

app.post('/api/complaints', (req, res) => {
  const { resident_id, complaint_text, complaint_date, status } = req.body;
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .input('resident_id',    sql.Int,              parseInt(resident_id))
      .input('complaint_text', sql.NVarChar(sql.MAX), complaint_text)
      .input('complaint_date', sql.Date,             complaint_date || null)
      .input('status',         sql.VarChar(15),      status || 'Open')
      .execute('sp_AddComplaint');
    return result.recordset[0];
  }, res);
});

// UPDATE complaint status
app.put('/api/complaints/:id', (req, res) => {
  const { status, complaint_text } = req.body;
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id',              sql.Int,              parseInt(req.params.id))
      .input('status',          sql.VarChar(15),      status)
      .input('complaint_text',  sql.NVarChar(sql.MAX), complaint_text)
      .query(`UPDATE Complaint SET
                status          = @status,
                complaint_text  = @complaint_text
              WHERE complaint_id = @id`);
    return { success: true };
  }, res);
});

// Resolve complaint
app.put('/api/complaints/:id/resolve', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('complaint_id', sql.Int, parseInt(req.params.id))
      .execute('sp_ResolveComplaint');
    return { success: true };
  }, res);
});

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
//  ADMINS  (GET, POST, DELETE)
// =============================================================

app.get('/api/admins', (req, res) => {
  runQuery(async () => {
    const pool   = await sql.connect(dbConfig);
    const result = await pool.request()
      .query('SELECT admin_id, full_name, email, role, created_at FROM Admin ORDER BY admin_id DESC');
    return result.recordset;
  }, res);
});

app.post('/api/admins', (req, res) => {
  const { full_name, email, password, role } = req.body;
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('full_name', sql.NVarChar(100), full_name)
      .input('email',     sql.VarChar(100),  email)
      .input('password',  sql.VarChar(255),  password)
      .input('role',      sql.VarChar(20),   role || 'Admin')
      .query(`INSERT INTO Admin (full_name, email, password_hash, role)
              VALUES (@full_name, @email, @password, @role)`);
    return { success: true };
  }, res);
});

app.delete('/api/admins/:id', (req, res) => {
  runQuery(async () => {
    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id))
      .query('DELETE FROM Admin WHERE admin_id = @id');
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
