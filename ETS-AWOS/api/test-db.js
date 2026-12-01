
require('dotenv').config();

const db = require('./database/db');

// esta prueba usa la conexion del proyecto para revisar mariaDB desde la terminal sin arrancar el portal
async function probarConexion() {
    try {
        const [resultado] = await db.query(`
            SELECT
                DATABASE() AS base_datos,
                CURRENT_USER() AS usuario
        `);

        console.log('Conexión exitosa con Express y MySQL');
        console.log(resultado[0]);

        const [tablas] = await db.query('SHOW TABLES');

        console.log('Tablas encontradas:');
        console.table(tablas);

    } catch (error) {
    console.error('Error de conexión con MySQL');
    console.error('Código:', error.code);
    console.error('Mensaje:', error.message);
    console.error('Número:', error.errno);
    console.error('Estado SQL:', error.sqlState);
}  finally {
        await db.end();
    }
}

// desde api 
//npm start 
//node test-db.js


probarConexion();
