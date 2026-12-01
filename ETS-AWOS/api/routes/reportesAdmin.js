var express = require('express');
const router = express.Router();
const { query, validationResult } = require('express-validator');
const db = require('../database/db');
const { autentificaEmpleado, soloJefe } = require('../middleware/autentificaEmpleado');

router.use(autentificaEmpleado, soloJefe);

// desde y hasta son opcionales. si vienen, se valida el formato y luego que el rango vaya en orden
router.get('/', [
  query('desde', 'La fecha inicial no es válida.').optional().isDate({ format: 'YYYY-MM-DD', strictMode: true }),
  query('hasta', 'La fecha final no es válida.').optional().isDate({ format: 'YYYY-MM-DD', strictMode: true })
], async (req, res) => {
  const errores = validationResult(req);
  if (!errores.isEmpty()) return res.status(400).json({ mensaje: errores.array()[0].msg });

  const { desde = null, hasta = null } = req.query;
  if (desde && hasta && desde > hasta) {
    return res.status(400).json({ mensaje: 'La fecha inicial debe ser anterior o igual a la fecha final.' });
  }

  try {
    // mete todo el ultimo dia, si comparas con la pura fecha se te pelan los tickets de la tarde cawn
    // cada limite se pasa dos veces: primero para ver si llego y despues para hacer la comparacion con la fecha
    const fechas = [desde, desde, hasta, hasta];
    // las tres consultas salen juntas. group by junta filas del mismo estado y modalidad en lugar de mandar todos los registros
    const [[tickets], [polizas], [tecnicos]] = await Promise.all([
      db.query(
        `SELECT estado, modalidad, COUNT(*) AS total FROM ticket
         WHERE (? IS NULL OR fechaCreacion >= ?)
           AND (? IS NULL OR fechaCreacion <= CONCAT(?, ' 23:59:59'))
         GROUP BY estado, modalidad`, fechas
      ),
      db.query(
        `SELECT CASE WHEN estado = 'ACTIVA' AND fechaVencimiento <= CURDATE()
                     THEN 'VENCIDA' ELSE estado END AS estadoActual,
                COUNT(*) AS total
         FROM poliza WHERE (? IS NULL OR fechaSolicitud >= ?)
           AND (? IS NULL OR fechaSolicitud <= CONCAT(?, ' 23:59:59'))
         GROUP BY estadoActual`, fechas
      ),
      // el left join conserva a los tecnicos sin tickets para que salgan con cero, sin desaparecer del reporte
      db.query(
        `SELECT e.idEmpleado, CONCAT_WS(' ', e.nombres, e.apellidos) AS nombre,
                COUNT(CASE WHEN t.estado IN ('ASIGNADO', 'EN_ATENCION', 'PENDIENTE_APROBACION') THEN 1 END) AS abiertos,
                COUNT(CASE WHEN t.estado = 'CERRADO' THEN 1 END) AS cerrados
         FROM empleado AS e
         LEFT JOIN ticket AS t ON e.idEmpleado = t.idTecnicoAsignado
           AND (? IS NULL OR t.fechaCreacion >= ?)
           AND (? IS NULL OR t.fechaCreacion <= CONCAT(?, ' 23:59:59'))
         WHERE e.rol = 'TECNICO'
         GROUP BY e.idEmpleado, e.nombres, e.apellidos
         ORDER BY e.nombres, e.apellidos`, fechas
      )
    ]);
    res.json({ tickets, polizas, tecnicos });
  } catch (error) {
    console.error('Error al consultar reportes:', error.code);
    res.status(500).json({ mensaje: 'No se pudo cargar el reporte.' });
  }
});

module.exports = router;
