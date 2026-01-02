const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const app = express();

app.use(cors());
app.use(express.json());

// 1. เชื่อมต่อ/สร้าง Database
const db = new sqlite3.Database('./game.db', (err) => {
    if (err) console.error(err.message);
    else console.log('Connected to SQLite database.');
});

// 2. สร้างตารางอัตโนมัติ
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS players (
        player_id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT,
        coins INTEGER DEFAULT 0
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS items (
        item_id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_name TEXT,
        price INTEGER,
        damage_bonus INTEGER
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS player_inventory (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id INTEGER,
        item_id INTEGER,
        FOREIGN KEY (player_id) REFERENCES players(player_id),
        FOREIGN KEY (item_id) REFERENCES items(item_id)
    )`);

    // เพิ่มข้อมูลตัวอย่าง (ถ้าไม่มี)
    db.get("SELECT count(*) as count FROM items", (err, row) => {
        if (row.count == 0) {
            const stmt = db.prepare("INSERT INTO items (item_name, price, damage_bonus) VALUES (?, ?, ?)");
            stmt.run("Health Potion", 50, 0);
            stmt.run("Mega Cannon", 500, 50);
            stmt.finalize();
        }
    });
});

// --- API Endpoints ---

// Login / Register (ง่ายๆ เช็คชื่อถ้ามีคือ Login ถ้าไม่มีคือสมัครใหม่)
app.post('/api/login', (req, res) => {
    const { username } = req.body;
    db.get("SELECT * FROM players WHERE username = ?", [username], (err, row) => {
        if (row) {
            res.json(row); // ส่งข้อมูลคนเดิมกลับไป
        } else {
            db.run("INSERT INTO players (username, password, coins) VALUES (?, '1234', 0)", [username], function(err) {
                res.json({ player_id: this.lastID, username: username, coins: 0 }); // ส่งข้อมูลคนใหม่กลับไป
            });
        }
    });
});

// ดึงรายการไอเทม
app.get('/api/items', (req, res) => {
    db.all("SELECT * FROM items", [], (err, rows) => res.json(rows));
});

// ซื้อของ
app.post('/api/buy', (req, res) => {
    const { player_id, item_id, price } = req.body;
    // 1. ตัดเงิน
    db.run("UPDATE players SET coins = coins - ? WHERE player_id = ?", [price, player_id], (err) => {
        if(err) return res.status(500).json(err);
        // 2. เพิ่มของเข้าตัว
        db.run("INSERT INTO player_inventory (player_id, item_id) VALUES (?, ?)", [player_id, item_id], (err) => {
            res.json({ success: true });
        });
    });
});

// อัปเดตเงิน (ใช้ตอนจบเกม หรือเก็บเหรียญ)
app.post('/api/update-coins', (req, res) => {
    const { player_id, coins } = req.body;
    db.run("UPDATE players SET coins = ? WHERE player_id = ?", [coins, player_id], (err) => {
        res.json({ success: true });
    });
});

// API สำหรับดึงของในตัวผู้เล่น (Inventory)
app.get('/api/inventory/:player_id', (req, res) => {
    const player_id = req.params.player_id;
    
    // คำสั่ง SQL (เช็คชื่อตารางดีๆ ว่าตรงกับที่สร้างไว้ข้างบนไหม)
    const sql = `
        SELECT items.item_name, items.damage_bonus 
        FROM player_inventory 
        JOIN items ON player_inventory.item_id = items.item_id 
        WHERE player_inventory.player_id = ?
    `;

    db.all(sql, [player_id], (err, rows) => {
        if (err) {
            // *** เพิ่มบรรทัดนี้ เพื่อให้เห็น Error ในหน้าจอดำๆ (Terminal) ***
            console.error("Database Error:", err.message); 
            
            res.status(500).json({ error: err.message });
        } else {
            res.json(rows);
        }
    });
});

app.listen(3000, () => console.log('Server running on port 3000'));