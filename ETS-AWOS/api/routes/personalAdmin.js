var express = require('express');
const router = express.Router();
const { body, param, validationResult } = require('express-validator');
const bcrypt = require('bcrypt');
const db = require('../database/db');
const { autentificaEmpleado, soloJefe } = require('../middleware/autentificaEmpleado');

router.use(autentificaEmpleado, soloJefe);

// alta y edicion comparten tipo, formato y largo de los campos. solo cambia si la clave es obligatoria
const validarDatos = () => [
  body('nombres', 'Escribe un nombre de hasta 80 caracteres.')
    .isString().bail().trim().isLength({ min: 1, max: 80 }),
  body('apellidos', 'Escribe apellidos de hasta 100 caracteres.')
    .isString().bail().trim().isLength({ min: 1, max: 100 }),
  body('correo', 'Escribe un correo válido de hasta 160 caracteres.')
    .isString().bail().trim().isLength({ max: 160 }).bail().isEmail(),
  body('telefono', 'Escribe un teléfono de 7 a 20 caracteres.')
    .isString().bail().trim().isLength({ min: 7, max: 20 }),
  body('rol', 'Selecciona un rol válido.')
    .isString().bail().isIn(['JEFE', 'DISPATCHER', 'TECNICO'])
];

// los 72 son bytes, no letras. algunos caracteres pesan mas de uno y bcrypt recorta lo que sobra
const validarClave = () => body('password', 'La contraseña debe tener al menos 8 caracteres.')
  .isString().bail().isLength({ min: 8 }).bail()
  .custom((password) => Buffer.byteLength(password, 'utf8') <= 72)
  .withMessage('La contraseña es demasiado larga.');

function validarSolicitud(req, res, next) {
  if (!req.is('application/json')) return res.status(415).json({ mensaje: 'Envía los datos en JSON.' });
  const errores = validationResult(req);
  if (!errores.isEmpty()) return res.status(400).json({ mensaje: errores.array()[0].msg });
  next();
}

router.get('/', async (req, res) => {
  try {
    // la lista solo selecciona datos del empleado. passwordHash no sale al portal ni aunque lo abras en la red del navegador
    const [personal] = await db.query(
      `SELECT idEmpleado, nombres, apellidos, correo, telefono, rol, activo
       FROM empleado ORDER BY activo DESC, nombres, apellidos, idEmpleado`
    );
    res.json(personal);
  } catch (error) {
    console.error('Error al consultar personal:', error.code);
    res.status(500).json({ mensaje: 'No se pudo cargar el personal.' });
  }
});

router.post('/', validarDatos(), validarClave(), validarSolicitud, async (req, res) => {
  const { nombres, apellidos, correo, telefono, rol, password } = req.body;

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const [resultado] = await db.query(
      `INSERT INTO empleado (nombres, apellidos, correo, telefono, passwordHash, rol)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [nombres, apellidos, correo.toLowerCase(), telefono, passwordHash, rol]
    );
    res.status(201).json({ idEmpleado: resultado.insertId, mensaje: 'Empleado dado de alta.' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ mensaje: 'Ese correo ya está registrado.' });
    }
    console.error('Error al dar de alta personal:', error.code);
    res.status(500).json({ mensaje: 'No se pudo dar de alta al empleado.' });
  }
});

router.patch('/:idEmpleado', [
  param('idEmpleado', 'El folio del empleado no es válido.').isInt({ min: 1, max: 4294967295 }),
  ...validarDatos(),
  body('activo', 'Indica si la cuenta está activa.').custom((activo) => typeof activo === 'boolean'),
  validarClave().optional()
], validarSolicitud, async (req, res) => {
  const { nombres, apellidos, correo, telefono, rol, activo, password } = req.body;
  const idEmpleado = Number(req.params.idEmpleado);
  let conexion;

  try {
    const passwordHash = password ? await bcrypt.hash(password, 10) : null;
    conexion = await db.getConnection();
    await conexion.beginTransaction();

    // amarra a los jefes, si dos se dan de baja al mismo tiempo nos quedamos sin jefe cawn
    // FOR UPDATE obliga a revisar los jefes activos con el candado puesto, antes de guardar una baja o un cambio de rol
    const [jefes] = await conexion.query(
      "SELECT idEmpleado FROM empleado WHERE rol = 'JEFE' AND activo = 1 ORDER BY idEmpleado FOR UPDATE"
    );
    if (!jefes.some((jefe) => jefe.idEmpleado === req.empleado.idEmpleado)) {
      return res.status(403).json({ mensaje: 'Tu cuenta ya no tiene permisos de jefe.' });
    }
    if (jefes.length === 1 && jefes[0].idEmpleado === idEmpleado && (!activo || rol !== 'JEFE')) {
      return res.status(409).json({ mensaje: 'Debe quedar al menos un jefe activo.' });
    }

    const [filas] = await conexion.query('SELECT rol FROM empleado WHERE idEmpleado = ? FOR UPDATE', [idEmpleado]);
    if (!filas[0]) return res.status(404).json({ mensaje: 'Empleado no encontrado.' });

    if (filas[0].rol === 'TECNICO' && (!activo || rol !== 'TECNICO')) {
      // primero mueve los tickets en curso para que no queden valiendo madre cawn
      const [tickets] = await conexion.query(
        "SELECT idTicket FROM ticket WHERE idTecnicoAsignado = ? AND estado IN ('ASIGNADO', 'EN_ATENCION') LIMIT 1",
        [idEmpleado]
      );
      if (tickets.length) {
        return res.status(409).json({ mensaje: 'Reasigna los tickets en curso de este técnico antes de cambiar su cuenta.' });
      }
    }

    // COALESCE deja el hash anterior cuando el jefe no escribio una nueva clave en el formulario
    await conexion.query(
      `UPDATE empleado SET nombres = ?, apellidos = ?, correo = ?, telefono = ?, rol = ?,
           activo = ?, passwordHash = COALESCE(?, passwordHash)
       WHERE idEmpleado = ?`,
      [nombres, apellidos, correo.toLowerCase(), telefono, rol, Number(activo), passwordHash, idEmpleado]
    );
    await conexion.commit();
    res.json({ mensaje: 'Empleado actualizado.' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ mensaje: 'Ese correo ya está registrado.' });
    }
    console.error('Error al actualizar personal:', error.code);
    res.status(500).json({ mensaje: 'No se pudo actualizar al empleado.' });
  } finally {
    if (conexion) {
      try {
        await conexion.rollback();
        conexion.release();
      } catch (error) {
        conexion.destroy();
        console.error('Error al liberar la conexión:', error.code);
      }
    }
  }
});

module.exports = router;
