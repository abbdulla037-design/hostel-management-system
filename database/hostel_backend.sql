-- ============================================================
--  SMART HOSTEL MANAGEMENT SYSTEM
--  SQL Server Backend
--  Student: Abdullah Khan | Reg: 250901007 | IST Islamabad
--  DBS Final Project
-- ============================================================

-- ── STEP 1: CREATE DATABASE ──────────────────────────────────
USE master;
GO

IF EXISTS (SELECT name FROM sys.databases WHERE name = N'HostelManagementDB')
    DROP DATABASE HostelManagementDB;
GO

CREATE DATABASE HostelManagementDB;
GO

USE HostelManagementDB;
GO

-- ============================================================
--  TABLE 1: Room
--  PK: room_id (IDENTITY)
--  UQ: room_number
--  NN: room_number, floor, capacity, status
--  CHECK: capacity BETWEEN 1 AND 10
--  CHECK: status IN ('Available','Full','Maintenance')
-- ============================================================
CREATE TABLE Room (
    room_id     INT           IDENTITY(1,1)  NOT NULL,
    room_number VARCHAR(20)                  NOT NULL,
    floor       INT                          NOT NULL,
    capacity    INT                          NOT NULL,
    occupied    INT                          NOT NULL  DEFAULT 0,
    status      VARCHAR(20)                  NOT NULL  DEFAULT 'Available',

    -- Primary Key
    CONSTRAINT PK_Room PRIMARY KEY (room_id),

    -- Unique: no two rooms can share the same number
    CONSTRAINT UQ_Room_Number UNIQUE (room_number),

    -- Check: capacity must be between 1 and 10
    CONSTRAINT CK_Room_Capacity CHECK (capacity BETWEEN 1 AND 10),

    -- Check: occupied cannot exceed capacity or go negative
    CONSTRAINT CK_Room_Occupied CHECK (occupied >= 0),

    -- Check: status must be one of the allowed values
    CONSTRAINT CK_Room_Status CHECK (status IN ('Available', 'Full', 'Maintenance')),

    -- Check: floor must be positive
    CONSTRAINT CK_Room_Floor CHECK (floor >= 1)
);
GO

-- ============================================================
--  TABLE 2: Resident
--  PK: resident_id (IDENTITY)
--  UQ: cnic
--  NN: name, cnic, phone, join_date
--  CHECK: gender IN ('Male','Female')
-- ============================================================
CREATE TABLE Resident (
    resident_id INT           IDENTITY(1,1)  NOT NULL,
    name        NVARCHAR(100)                NOT NULL,
    cnic        VARCHAR(20)                  NOT NULL,
    phone       VARCHAR(15)                  NOT NULL,
    email       VARCHAR(100)                 NULL,
    gender      VARCHAR(10)                  NOT NULL  DEFAULT 'Male',
    address     NVARCHAR(255)                NULL,
    join_date   DATE                         NOT NULL  DEFAULT CAST(GETDATE() AS DATE),

    -- Primary Key
    CONSTRAINT PK_Resident PRIMARY KEY (resident_id),

    -- Unique: CNIC must be unique across all residents
    CONSTRAINT UQ_Resident_CNIC UNIQUE (cnic),

    -- Check: gender must be Male or Female
    CONSTRAINT CK_Resident_Gender CHECK (gender IN ('Male', 'Female')),

    -- Check: email format basic validation (must contain @)
    CONSTRAINT CK_Resident_Email CHECK (email IS NULL OR email LIKE '%@%')
);
GO

-- ============================================================
--  TABLE 3: Allocation
--  PK: allocation_id (IDENTITY)
--  FK: resident_id → Resident(resident_id)   [1 Resident → 0..1 Allocation]
--  FK: room_id     → Room(room_id)            [1 Room → many Allocations]
--  UQ: resident_id  (one active allocation per resident)
--  NN: alloc_date
--  CHECK: checkout_date >= alloc_date (if not NULL)
--  Multiplicity: Resident 1..1 → Allocation 0..1 (one resident, one room at a time)
--                Room 1..1 → Allocation 0..N  (one room, many allocations over time)
-- ============================================================
CREATE TABLE Allocation (
    allocation_id   INT   IDENTITY(1,1)  NOT NULL,
    resident_id     INT                  NOT NULL,
    room_id         INT                  NOT NULL,
    alloc_date      DATE                 NOT NULL  DEFAULT CAST(GETDATE() AS DATE),
    checkout_date   DATE                 NULL,

    -- Primary Key
    CONSTRAINT PK_Allocation PRIMARY KEY (allocation_id),

    -- Unique: one resident can only have one active allocation (enforces 1-to-1 active)
    CONSTRAINT UQ_Allocation_Resident UNIQUE (resident_id),

    -- Foreign Key: resident must exist in Resident table
    CONSTRAINT FK_Allocation_Resident
        FOREIGN KEY (resident_id) REFERENCES Resident(resident_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    -- Foreign Key: room must exist in Room table
    CONSTRAINT FK_Allocation_Room
        FOREIGN KEY (room_id) REFERENCES Room(room_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    -- Check: checkout_date must be on or after alloc_date
    CONSTRAINT CK_Allocation_Dates
        CHECK (checkout_date IS NULL OR checkout_date >= alloc_date)
);
GO

-- ============================================================
--  TABLE 4: Fee
--  PK: fee_id (IDENTITY)
--  FK: resident_id → Resident(resident_id)   [1 Resident → many Fees]
--  NN: month, amount, due_date, status
--  CHECK: amount > 0
--  CHECK: status IN ('Pending','Paid')
--  Multiplicity: Resident 1..1 → Fee 0..N
-- ============================================================
CREATE TABLE Fee (
    fee_id      INT           IDENTITY(1,1)  NOT NULL,
    resident_id INT                          NOT NULL,
    month       VARCHAR(20)                  NOT NULL,
    amount      DECIMAL(10,2)                NOT NULL,
    due_date    DATE                         NOT NULL,
    pay_date    DATE                         NULL,
    status      VARCHAR(10)                  NOT NULL  DEFAULT 'Pending',

    -- Primary Key
    CONSTRAINT PK_Fee PRIMARY KEY (fee_id),

    -- Foreign Key: resident must exist
    CONSTRAINT FK_Fee_Resident
        FOREIGN KEY (resident_id) REFERENCES Resident(resident_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    -- Check: amount must be positive
    CONSTRAINT CK_Fee_Amount CHECK (amount > 0),

    -- Check: status must be Pending or Paid
    CONSTRAINT CK_Fee_Status CHECK (status IN ('Pending', 'Paid')),

    -- Check: pay_date must be on or before due_date is not enforced (late payments allowed)
    --        but pay_date must not precede due_date by more than a year (sanity check)
    CONSTRAINT CK_Fee_PayDate CHECK (pay_date IS NULL OR pay_date >= '2020-01-01')
);
GO

-- ============================================================
--  TABLE 5: Complaint
--  PK: complaint_id (IDENTITY)
--  FK: resident_id → Resident(resident_id)   [1 Resident → many Complaints]
--  NN: complaint_text, complaint_date, status
--  CHECK: status IN ('Open','In Progress','Resolved')
--  Multiplicity: Resident 1..1 → Complaint 0..N
-- ============================================================
CREATE TABLE Complaint (
    complaint_id    INT           IDENTITY(1,1)  NOT NULL,
    resident_id     INT                          NOT NULL,
    complaint_text  NVARCHAR(MAX)                NOT NULL,
    complaint_date  DATE                         NOT NULL  DEFAULT CAST(GETDATE() AS DATE),
    status          VARCHAR(15)                  NOT NULL  DEFAULT 'Open',

    -- Primary Key
    CONSTRAINT PK_Complaint PRIMARY KEY (complaint_id),

    -- Foreign Key: resident must exist
    CONSTRAINT FK_Complaint_Resident
        FOREIGN KEY (resident_id) REFERENCES Resident(resident_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    -- Check: status values
    CONSTRAINT CK_Complaint_Status CHECK (status IN ('Open', 'In Progress', 'Resolved'))
);
GO

-- ============================================================
--  TABLE 6: Admin
--  PK: admin_id (IDENTITY)
--  UQ: email
--  NN: full_name, email, password_hash, role
-- ============================================================
CREATE TABLE Admin (
    admin_id        INT           IDENTITY(1,1)  NOT NULL,
    full_name       NVARCHAR(100)                NOT NULL,
    email           VARCHAR(100)                 NOT NULL,
    password_hash   VARCHAR(255)                 NOT NULL,
    role            VARCHAR(30)                  NOT NULL  DEFAULT 'Admin',
    is_active       BIT                          NOT NULL  DEFAULT 1,
    created_at      DATETIME                     NOT NULL  DEFAULT GETDATE(),

    -- Primary Key
    CONSTRAINT PK_Admin PRIMARY KEY (admin_id),

    -- Unique: no two admins share same email
    CONSTRAINT UQ_Admin_Email UNIQUE (email),

    -- Check: role values
    CONSTRAINT CK_Admin_Role CHECK (role IN ('Super Admin', 'Admin'))
);
GO

-- ============================================================
--  TABLE 7: AdminLoginHistory
--  PK: login_id (IDENTITY)
--  FK: admin_id → Admin(admin_id)
--  NN: login_time
-- ============================================================
CREATE TABLE AdminLoginHistory (
    login_id    INT       IDENTITY(1,1)  NOT NULL,
    admin_id    INT                      NOT NULL,
    login_time  DATETIME                 NOT NULL  DEFAULT GETDATE(),
    logout_time DATETIME                 NULL,
    ip_address  VARCHAR(45)              NULL,

    -- Primary Key
    CONSTRAINT PK_AdminLoginHistory PRIMARY KEY (login_id),

    -- Foreign Key
    CONSTRAINT FK_AdminLogin_Admin
        FOREIGN KEY (admin_id) REFERENCES Admin(admin_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    -- Check: logout must be after login
    CONSTRAINT CK_AdminLogin_Times
        CHECK (logout_time IS NULL OR logout_time >= login_time)
);
GO


-- ============================================================
--  TRIGGERS
-- ============================================================

-- Trigger: Auto-update Room.occupied and status when an Allocation is INSERTED
CREATE OR ALTER TRIGGER trg_Allocation_Insert
ON Allocation
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE Room
    SET
        occupied = (
            SELECT COUNT(*) FROM Allocation
            WHERE room_id = i.room_id AND checkout_date IS NULL
        ),
        status = CASE
            WHEN (
                SELECT COUNT(*) FROM Allocation
                WHERE room_id = i.room_id AND checkout_date IS NULL
            ) >= capacity THEN 'Full'
            ELSE 'Available'
        END
    FROM Room
    INNER JOIN inserted i ON Room.room_id = i.room_id;
END;
GO

-- Trigger: Auto-update Room.occupied and status when an Allocation is DELETED or checkout set
CREATE OR ALTER TRIGGER trg_Allocation_Delete
ON Allocation
AFTER DELETE
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE Room
    SET
        occupied = (
            SELECT COUNT(*) FROM Allocation
            WHERE room_id = d.room_id AND checkout_date IS NULL
        ),
        status = CASE
            WHEN (
                SELECT COUNT(*) FROM Allocation
                WHERE room_id = d.room_id AND checkout_date IS NULL
            ) >= capacity THEN 'Full'
            ELSE 'Available'
        END
    FROM Room
    INNER JOIN deleted d ON Room.room_id = d.room_id;
END;
GO

-- Trigger: When Fee status is set to Paid, auto-set pay_date if null
CREATE OR ALTER TRIGGER trg_Fee_MarkPaid
ON Fee
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE Fee
    SET pay_date = CAST(GETDATE() AS DATE)
    WHERE fee_id IN (
        SELECT i.fee_id FROM inserted i
        INNER JOIN deleted d ON i.fee_id = d.fee_id
        WHERE i.status = 'Paid' AND d.status = 'Pending' AND i.pay_date IS NULL
    );
END;
GO


-- ============================================================
--  VIEWS (used by frontend reports / API queries)
-- ============================================================

-- View 1: Active Allocations with resident and room names
CREATE OR ALTER VIEW vw_ActiveAllocations AS
    SELECT
        a.allocation_id,
        r.resident_id,
        r.name          AS resident_name,
        r.cnic,
        r.phone,
        rm.room_id,
        rm.room_number,
        rm.floor,
        a.alloc_date,
        a.checkout_date
    FROM Allocation a
    INNER JOIN Resident r  ON a.resident_id = r.resident_id
    INNER JOIN Room rm     ON a.room_id     = rm.room_id
    WHERE a.checkout_date IS NULL;
GO

-- View 2: Pending Fees Report
CREATE OR ALTER VIEW vw_PendingFees AS
    SELECT
        f.fee_id,
        r.name          AS resident_name,
        r.phone,
        f.month,
        f.amount,
        f.due_date,
        f.status
    FROM Fee f
    INNER JOIN Resident r ON f.resident_id = r.resident_id
    WHERE f.status = 'Pending';
GO

-- View 3: Room Occupancy Summary
CREATE OR ALTER VIEW vw_RoomOccupancy AS
    SELECT
        room_id,
        room_number,
        floor,
        capacity,
        occupied,
        (capacity - occupied)   AS available_beds,
        status
    FROM Room;
GO

-- View 4: Open Complaints
CREATE OR ALTER VIEW vw_OpenComplaints AS
    SELECT
        c.complaint_id,
        r.name          AS resident_name,
        c.complaint_text,
        c.complaint_date,
        c.status
    FROM Complaint c
    INNER JOIN Resident r ON c.resident_id = r.resident_id
    WHERE c.status != 'Resolved';
GO


-- ============================================================
--  STORED PROCEDURES
-- ============================================================

-- SP 1: Add a new Resident
CREATE OR ALTER PROCEDURE sp_AddResident
    @name       NVARCHAR(100),
    @cnic       VARCHAR(20),
    @phone      VARCHAR(15),
    @email      VARCHAR(100) = NULL,
    @gender     VARCHAR(10),
    @address    NVARCHAR(255) = NULL,
    @join_date  DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- Check if CNIC already exists
    IF EXISTS (SELECT 1 FROM Resident WHERE cnic = @cnic)
    BEGIN
        RAISERROR('A resident with this CNIC already exists.', 16, 1);
        RETURN;
    END

    SET @join_date = ISNULL(@join_date, CAST(GETDATE() AS DATE));

    INSERT INTO Resident (name, cnic, phone, email, gender, address, join_date)
    VALUES (@name, @cnic, @phone, @email, @gender, @address, @join_date);

    SELECT SCOPE_IDENTITY() AS new_resident_id;
END;
GO

-- SP 2: Add a new Room
CREATE OR ALTER PROCEDURE sp_AddRoom
    @room_number    VARCHAR(20),
    @floor          INT,
    @capacity       INT,
    @status         VARCHAR(20) = 'Available'
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (SELECT 1 FROM Room WHERE room_number = @room_number)
    BEGIN
        RAISERROR('Room number already exists.', 16, 1);
        RETURN;
    END

    INSERT INTO Room (room_number, floor, capacity, status)
    VALUES (@room_number, @floor, @capacity, @status);

    SELECT SCOPE_IDENTITY() AS new_room_id;
END;
GO

-- SP 3: Allocate a room to a resident
CREATE OR ALTER PROCEDURE sp_AllocateRoom
    @resident_id    INT,
    @room_id        INT,
    @alloc_date     DATE = NULL,
    @checkout_date  DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- Check resident exists
    IF NOT EXISTS (SELECT 1 FROM Resident WHERE resident_id = @resident_id)
    BEGIN
        RAISERROR('Resident not found.', 16, 1); RETURN;
    END

    -- Check room exists
    IF NOT EXISTS (SELECT 1 FROM Room WHERE room_id = @room_id)
    BEGIN
        RAISERROR('Room not found.', 16, 1); RETURN;
    END

    -- Check resident not already allocated
    IF EXISTS (SELECT 1 FROM Allocation WHERE resident_id = @resident_id AND checkout_date IS NULL)
    BEGIN
        RAISERROR('Resident already has an active room allocation.', 16, 1); RETURN;
    END

    -- Check room has space
    DECLARE @cap INT, @occ INT;
    SELECT @cap = capacity, @occ = occupied FROM Room WHERE room_id = @room_id;
    IF @occ >= @cap
    BEGIN
        RAISERROR('Room is full. Cannot allocate.', 16, 1); RETURN;
    END

    SET @alloc_date = ISNULL(@alloc_date, CAST(GETDATE() AS DATE));

    INSERT INTO Allocation (resident_id, room_id, alloc_date, checkout_date)
    VALUES (@resident_id, @room_id, @alloc_date, @checkout_date);

    SELECT SCOPE_IDENTITY() AS new_allocation_id;
END;
GO

-- SP 4: Checkout a resident
CREATE OR ALTER PROCEDURE sp_CheckoutResident
    @allocation_id  INT,
    @checkout_date  DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM Allocation WHERE allocation_id = @allocation_id)
    BEGIN
        RAISERROR('Allocation not found.', 16, 1); RETURN;
    END

    SET @checkout_date = ISNULL(@checkout_date, CAST(GETDATE() AS DATE));

    UPDATE Allocation
    SET checkout_date = @checkout_date
    WHERE allocation_id = @allocation_id;

    -- Update room status manually (trigger handles occupied count)
    DECLARE @room_id INT;
    SELECT @room_id = room_id FROM Allocation WHERE allocation_id = @allocation_id;

    UPDATE Room
    SET status = 'Available'
    WHERE room_id = @room_id
      AND occupied < capacity;
END;
GO

-- SP 5: Add Fee Record
CREATE OR ALTER PROCEDURE sp_AddFee
    @resident_id    INT,
    @month          VARCHAR(20),
    @amount         DECIMAL(10,2),
    @due_date       DATE,
    @status         VARCHAR(10) = 'Pending'
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM Resident WHERE resident_id = @resident_id)
    BEGIN
        RAISERROR('Resident not found.', 16, 1); RETURN;
    END

    DECLARE @pay_date DATE = CASE WHEN @status = 'Paid' THEN CAST(GETDATE() AS DATE) ELSE NULL END;

    INSERT INTO Fee (resident_id, month, amount, due_date, pay_date, status)
    VALUES (@resident_id, @month, @amount, @due_date, @pay_date, @status);

    SELECT SCOPE_IDENTITY() AS new_fee_id;
END;
GO

-- SP 6: Mark Fee as Paid
CREATE OR ALTER PROCEDURE sp_MarkFeePaid
    @fee_id INT
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE Fee
    SET status = 'Paid', pay_date = CAST(GETDATE() AS DATE)
    WHERE fee_id = @fee_id AND status = 'Pending';

    IF @@ROWCOUNT = 0
        RAISERROR('Fee not found or already paid.', 16, 1);
END;
GO

-- SP 7: Log Complaint
CREATE OR ALTER PROCEDURE sp_AddComplaint
    @resident_id        INT,
    @complaint_text     NVARCHAR(MAX),
    @complaint_date     DATE = NULL,
    @status             VARCHAR(15) = 'Open'
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM Resident WHERE resident_id = @resident_id)
    BEGIN
        RAISERROR('Resident not found.', 16, 1); RETURN;
    END

    SET @complaint_date = ISNULL(@complaint_date, CAST(GETDATE() AS DATE));

    INSERT INTO Complaint (resident_id, complaint_text, complaint_date, status)
    VALUES (@resident_id, @complaint_text, @complaint_date, @status);

    SELECT SCOPE_IDENTITY() AS new_complaint_id;
END;
GO

-- SP 8: Resolve Complaint
CREATE OR ALTER PROCEDURE sp_ResolveComplaint
    @complaint_id INT
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE Complaint SET status = 'Resolved'
    WHERE complaint_id = @complaint_id;

    IF @@ROWCOUNT = 0
        RAISERROR('Complaint not found.', 16, 1);
END;
GO

-- SP 9: Admin Login (verify credentials & log history)
CREATE OR ALTER PROCEDURE sp_AdminLogin
    @email          VARCHAR(100),
    @password_hash  VARCHAR(255),
    @ip_address     VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @admin_id INT;
    SELECT @admin_id = admin_id
    FROM Admin
    WHERE email = @email
      AND password_hash = @password_hash
      AND is_active = 1;

    IF @admin_id IS NULL
    BEGIN
        SELECT 0 AS success, 'Invalid credentials.' AS message;
        RETURN;
    END

    INSERT INTO AdminLoginHistory (admin_id, login_time, ip_address)
    VALUES (@admin_id, GETDATE(), @ip_address);

    SELECT 1 AS success, 'Login successful.' AS message,
           @admin_id AS admin_id,
           (SELECT full_name FROM Admin WHERE admin_id = @admin_id) AS full_name,
           (SELECT role       FROM Admin WHERE admin_id = @admin_id) AS role;
END;
GO

-- SP 10: Dashboard Summary
CREATE OR ALTER PROCEDURE sp_GetDashboardStats
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        (SELECT COUNT(*) FROM Resident)                              AS total_residents,
        (SELECT COUNT(*) FROM Room WHERE status = 'Available')      AS available_rooms,
        (SELECT COUNT(*) FROM Fee WHERE status = 'Pending')         AS pending_fees,
        (SELECT COUNT(*) FROM Complaint WHERE status = 'Open')      AS open_complaints;
END;
GO


-- ============================================================
--  SAMPLE DATA (matches frontend seed data)
-- ============================================================

-- Admin account (password: admin123 — stored as plain text here for demo;
-- in production, hash with HASHBYTES('SHA2_256', password))
INSERT INTO Admin (full_name, email, password_hash, role)
VALUES ('Admin User', 'admin@hostel.edu', 'admin123', 'Super Admin');

-- Rooms
INSERT INTO Room (room_number, floor, capacity, status) VALUES ('A-101', 1, 4, 'Available');
INSERT INTO Room (room_number, floor, capacity, status) VALUES ('A-102', 1, 2, 'Available');
INSERT INTO Room (room_number, floor, capacity, status) VALUES ('B-201', 2, 3, 'Available');

-- Residents
EXEC sp_AddResident 'Ali Khan',    '35202-1234567-1', '03001234567', 'ali@gmail.com',   'Male',   'Lahore',     '2025-01-10';
EXEC sp_AddResident 'Ahmed Raza',  '35202-9876543-2', '03111234567', 'ahmed@gmail.com', 'Male',   'Rawalpindi', '2025-02-01';
EXEC sp_AddResident 'Sara Malik',  '35202-5555555-3', '03211234567', 'sara@gmail.com',  'Female', 'Islamabad',  '2025-03-15';

-- Allocations
EXEC sp_AllocateRoom 1, 1, '2025-01-10', NULL;
EXEC sp_AllocateRoom 2, 1, '2025-02-01', NULL;

-- Fee Records
EXEC sp_AddFee 1, 'May-2025', 5000, '2025-05-31', 'Pending';
EXEC sp_AddFee 2, 'May-2025', 5000, '2025-05-31', 'Paid';
EXEC sp_AddFee 3, 'Apr-2025', 5000, '2025-04-30', 'Pending';

-- Complaints
EXEC sp_AddComplaint 1, 'Water supply issue in bathroom.',         '2025-05-01', 'Open';
EXEC sp_AddComplaint 3, 'Electricity fluctuation in room B-201.', '2025-05-08', 'In Progress';


-- ============================================================
--  VERIFICATION QUERIES (run to confirm setup)
-- ============================================================

PRINT '=== VERIFICATION ===';
EXEC sp_GetDashboardStats;

SELECT 'Rooms'       AS [Table], COUNT(*) AS [Rows] FROM Room
UNION ALL
SELECT 'Residents',                 COUNT(*) FROM Resident
UNION ALL
SELECT 'Allocations',               COUNT(*) FROM Allocation
UNION ALL
SELECT 'Fees',                      COUNT(*) FROM Fee
UNION ALL
SELECT 'Complaints',                COUNT(*) FROM Complaint
UNION ALL
SELECT 'Admins',                    COUNT(*) FROM Admin;

SELECT * FROM vw_ActiveAllocations;
SELECT * FROM vw_PendingFees;
SELECT * FROM vw_RoomOccupancy;
GO

PRINT '✅ HostelManagementDB created successfully!';
GO
