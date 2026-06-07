USE HostelManagementDB;

-- Step 1: Drop and recreate the broken view
DROP VIEW IF EXISTS vw_ActiveAllocations;
GO

CREATE VIEW vw_ActiveAllocations AS
SELECT 
    a.allocation_id,
    a.resident_id,
    a.room_id,
    a.alloc_date,
    a.checkout_date,
    r.name AS resident_name,
    r.cnic,
    r.phone,
    rm.room_number,
    rm.floor
FROM Allocation a
JOIN Resident r ON a.resident_id = r.resident_id
JOIN Room rm ON a.room_id = rm.room_id;
GO

-- Step 2: Verify it works now
SELECT * FROM vw_ActiveAllocations;