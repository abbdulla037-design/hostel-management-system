# 🏠 Smart Hostel Management System

> **DBS Final Project** — Institute of Space Technology, Islamabad  
> **Student:** Abdullah Khan &nbsp;|&nbsp; **Reg No:** 250901007 &nbsp;|&nbsp; **Section:** AI-02

---

## 📌 Project Overview

A full-stack **3-tier web application** for managing a university hostel. It features a modern admin dashboard connected to a SQL Server database through a Node.js REST API.

### Features
- 👥 Resident registration and management
- 🚪 Room inventory with live occupancy tracking
- 🔑 Room allocation (1 resident → 1 room enforced via DB constraint)
- 💳 Fee tracking with Pending/Paid status
- 📋 Complaint logging and resolution
- 🛡️ Admin authentication with login history
- 📊 Dashboard with real-time stats and reports
- 🌙 Fully responsive dark-themed UI

---

## 🏗️ Architecture

```
┌─────────────────────┐     HTTP/JSON      ┌──────────────────────┐     T-SQL      ┌──────────────────────┐
│   Frontend (HTML)   │ ◄────────────────► │  Backend (Node.js)   │ ◄────────────► │  SQL Server (SSMS)   │
│  frontend/index.html│                    │  backend/server.js   │                │  HostelManagementDB  │
└─────────────────────┘                    └──────────────────────┘                └──────────────────────┘
```

---

## 🗄️ Database Design

**7 Tables** with full constraint implementation:

| Table | Primary Key | Foreign Keys | Notable Constraints |
|---|---|---|---|
| `Room` | `room_id` (IDENTITY) | — | UQ: room_number, CHECK: capacity 1–10, CHECK: status |
| `Resident` | `resident_id` (IDENTITY) | — | UQ: cnic, NOT NULL: name/cnic/phone, CHECK: gender |
| `Allocation` | `allocation_id` (IDENTITY) | → Resident, → Room | UQ: resident_id (1 active room per resident) |
| `Fee` | `fee_id` (IDENTITY) | → Resident | CHECK: amount > 0, CHECK: status IN ('Pending','Paid') |
| `Complaint` | `complaint_id` (IDENTITY) | → Resident | CHECK: status IN ('Open','In Progress','Resolved') |
| `Admin` | `admin_id` (IDENTITY) | — | UQ: email, CHECK: role |
| `AdminLoginHistory` | `login_id` (IDENTITY) | → Admin | CHECK: logout >= login |

### Relationships (from ER Diagram)
```
Room      1 ──────────── N  Allocation
Resident  1 ──────────── 1  Allocation  (UQ constraint on resident_id)
Resident  1 ──────────── N  Fee
Resident  1 ──────────── N  Complaint
Admin     1 ──────────── N  AdminLoginHistory
```

### Also Included
- **3 Triggers** — auto-update room occupancy on allocation insert/delete
- **4 Views** — ActiveAllocations, PendingFees, RoomOccupancy, OpenComplaints
- **10 Stored Procedures** — sp_AddResident, sp_AddRoom, sp_AllocateRoom, sp_CheckoutResident, sp_AddFee, sp_MarkFeePaid, sp_AddComplaint, sp_ResolveComplaint, sp_AdminLogin, sp_GetDashboardStats

---

## 🚀 How to Run

### Prerequisites
- [SQL Server](https://www.microsoft.com/en-us/sql-server/sql-server-downloads) + SSMS
- [Node.js](https://nodejs.org/) (v18 or above)
- A modern web browser

---

### Step 1 — Set Up the Database

1. Open **SQL Server Management Studio (SSMS)**
2. Connect to your local server
3. Open `database/hostel_backend.sql`
4. Press **F5** to execute — this creates the database, all tables, constraints, triggers, views, stored procedures, and sample data automatically

---

### Step 2 — Configure the Backend

```bash
cd backend
npm install
```

Copy the example config and fill in your credentials:
```bash
# Windows
copy .env.example .env

# Mac/Linux
cp .env.example .env
```

Open `.env` and update:
```
DB_SERVER=localhost        ← or your PC name (check SSMS connection)
DB_USER=sa                 ← your SSMS username
DB_PASSWORD=YourPassword   ← your SSMS password
```

Start the server:
```bash
npm start
```

You should see:
```
✅ Connected to SQL Server — HostelManagementDB
🚀 Hostel API running at http://localhost:3000
```

---

### Step 3 — Open the Frontend

Simply open `frontend/index.html` in your browser.

- If the backend is running → it connects to your live SQL Server database
- If the backend is **not** running → it automatically uses **demo mode** with sample data

**Demo login credentials:**
```
Email:    admin@hostel.edu
Password: admin123
```

---

## 📁 Folder Structure

```
hostel-management-system/
│
├── frontend/
│   └── index.html              ← Single-page admin dashboard
│
├── backend/
│   ├── server.js               ← Express REST API (10 endpoints)
│   ├── package.json
│   └── .env.example            ← Config template (rename to .env)
│
├── database/
│   └── hostel_backend.sql      ← Complete SQL Server schema + data
│
├── .gitignore
└── README.md
```

---

## 🔗 API Endpoints

| Method | Endpoint | Description | SP Called |
|---|---|---|---|
| POST | `/api/auth/login` | Admin login | `sp_AdminLogin` |
| GET | `/api/stats` | Dashboard stats | `sp_GetDashboardStats` |
| GET | `/api/residents` | List all residents | — |
| POST | `/api/residents` | Add resident | `sp_AddResident` |
| DELETE | `/api/residents/:id` | Delete resident | — |
| GET | `/api/rooms` | List all rooms | — |
| POST | `/api/rooms` | Add room | `sp_AddRoom` |
| DELETE | `/api/rooms/:id` | Delete room | — |
| GET | `/api/allocations` | List allocations | `vw_ActiveAllocations` |
| POST | `/api/allocations` | Allocate room | `sp_AllocateRoom` |
| DELETE | `/api/allocations/:id` | Remove allocation | — |
| GET | `/api/fees` | List fee records | — |
| POST | `/api/fees` | Add fee record | `sp_AddFee` |
| PUT | `/api/fees/:id/pay` | Mark fee as paid | `sp_MarkFeePaid` |
| DELETE | `/api/fees/:id` | Delete fee | — |
| GET | `/api/complaints` | List complaints | — |
| POST | `/api/complaints` | Log complaint | `sp_AddComplaint` |
| PUT | `/api/complaints/:id/resolve` | Resolve complaint | `sp_ResolveComplaint` |
| DELETE | `/api/complaints/:id` | Delete complaint | — |

---

## 👨‍💻 Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | Node.js, Express.js |
| Database | Microsoft SQL Server (SSMS) |
| DB Driver | `mssql` npm package |

---

*IST Islamabad — BS Artificial Intelligence — Database Systems*
