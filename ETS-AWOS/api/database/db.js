/* const mysql = require('mysql2/promise');

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: Number(process.env.DB_PORT),

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

module.exports = pool; */


const mysql = require('mysql2/promise');

// la base de todos esta con el isau, entra por tailscale cawn
const pool = mysql.createPool({
  host: '100.110.225.71',
  user: 'localhost',
  password: 'yaporfavordiosito',
  database: 'soporte_modular_2026',
  port: 3306
});

module.exports = pool;
