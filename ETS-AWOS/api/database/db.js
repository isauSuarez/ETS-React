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

// el pool presta conexiones a las rutas; para una transaccion se pide una sola y se usa hasta guardar o deshacer
// la base de xampp va en esta compu cawn
const pool = mysql.createPool({
  host: '127.0.0.1',
  user: 'root',
  password: '',
  database: 'soporte_modular_2026',
  port: 3306
});

module.exports = pool;
