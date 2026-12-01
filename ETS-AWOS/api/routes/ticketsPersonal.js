var express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const db = require('../database/db');
const { autentificaEmpleado } = require('../middleware/autentificaEmpleado');

router.use(autentificaEmpleado);
router.use((req, res, next) => {
  if (!['DISPATCHER', 'TECNICO'].includes(req.empleado.rol)) {
    return res.status(403).json({ mensaje: 'La bandeja es para el dispatcher y los técnicos.' });
  }
  next();
});

const columnasTicket = `t.idTicket, t.asunto, t.modalidad, t.estado, t.idTecnicoAsignado,
                  NULLIF(CONCAT_WS(' ', e.nombres, e.apellidos), '') AS tecnico,
                  p.nombreEmpresa, p.direccionServicio,
                  DATE_FORMAT(t.fechaCreacion, '%Y-%m-%d %H:%i') AS fechaCreacion`;
const origenTicket = ` FROM ticket AS t
           INNER JOIN poliza AS p ON p.idPoliza = t.idPoliza
           LEFT JOIN empleado AS e ON e.idEmpleado = t.idTecnicoAsignado`;
// el dispatcher puede ver toda la bandeja. al tecnico se le filtra por el id asignado, hasta para ver la imagen
const accesoTicket = "(? = 'DISPATCHER' OR t.idTecnicoAsignado = ?)";
const estadosDespacho = ['SIN_ASIGNAR', 'ASIGNADO', 'EN_ATENCION'];
const accionesDespacho = ['ASIGNAR', 'QUITAR'];

router.param('idTicket', (req, res, next, idTicket) => {
  if (!/^\d+$/.test(idTicket) || Number(idTicket) < 1 || Number(idTicket) > 4294967295) {
    return res.status(400).json({ mensaje: 'El folio del ticket no es válido.' });
  }
  next();
});

router.get('/tecnicos', async (req, res) => {
  if (req.empleado.rol !== 'DISPATCHER') {
    return res.status(403).json({ mensaje: 'Solo el dispatcher puede consultar la lista de técnicos.' });
  }

  try {
    const [tecnicos] = await db.query(
      `SELECT idEmpleado, CONCAT_WS(' ', nombres, apellidos) AS nombre
       FROM empleado WHERE rol = 'TECNICO' AND activo = 1 ORDER BY nombres, apellidos`
    );
    res.json(tecnicos);
  } catch (error) {
    console.error('Error al consultar técnicos:', error.code);
    res.status(500).json({ mensaje: 'No se pudieron cargar los técnicos.' });
  }
});

router.get('/', async (req, res) => {
  try {
    const [tickets] = await db.query(
      'SELECT ' + columnasTicket + origenTicket + ` WHERE ${accesoTicket}
       ORDER BY (t.estado = 'SIN_ASIGNAR') DESC, t.idTicket DESC`,
      [req.empleado.rol, req.empleado.idEmpleado]
    );
    res.json(tickets);
  } catch (error) {
    console.error('Error al consultar la bandeja:', error.code);
    res.status(500).json({ mensaje: 'No se pudo cargar la bandeja.' });
  }
});

router.get('/:idTicket', async (req, res) => {
  try {
    const [tickets] = await db.query(
      'SELECT t.descripcion, t.imagenAdjunta, ' + columnasTicket + origenTicket +
        ' WHERE t.idTicket = ? AND ' + accesoTicket,
      [req.params.idTicket, req.empleado.rol, req.empleado.idEmpleado]
    );
    if (!tickets[0]) return res.status(404).json({ mensaje: 'Ticket no encontrado.' });

    // el historial junta nombres de clientes y empleados para que se vea quien movio el ticket y quien lo atendio
    const [historial] = await db.query(
      `SELECT h.idMovimiento, h.accion, h.comentario,
              COALESCE(NULLIF(CONCAT_WS(' ', autor.nombres, autor.apellidos), ''),
                       NULLIF(CONCAT_WS(' ', c.nombres, c.apellidos), '')) AS autor,
              NULLIF(CONCAT_WS(' ', e.nombres, e.apellidos), '') AS tecnico,
              DATE_FORMAT(h.fechaMovimiento, '%Y-%m-%d %H:%i') AS fechaMovimiento
       FROM ticket_historial AS h
       LEFT JOIN empleado AS autor ON autor.idEmpleado = h.idEmpleadoAutor
       LEFT JOIN cliente AS c ON c.idCliente = h.idClienteAutor
       LEFT JOIN empleado AS e ON e.idEmpleado = h.idTecnicoRelacionado
       WHERE h.idTicket = ?
       ORDER BY h.idMovimiento DESC`,
      [req.params.idTicket]
    );
    res.json({ ...tickets[0], historial });
  } catch (error) {
    console.error('Error al consultar el ticket:', error.code);
    res.status(500).json({ mensaje: 'No se pudo cargar el ticket.' });
  }
});

router.get('/:idTicket/imagen', async (req, res) => {
  try {
    const [filas] = await db.query(
      `SELECT i.tipoMime, i.contenido
       FROM ticket_imagen AS i INNER JOIN ticket AS t ON t.idTicket = i.idTicket
       WHERE i.idTicket = ? AND ${accesoTicket}`,
      [req.params.idTicket, req.empleado.rol, req.empleado.idEmpleado]
    );
    if (!filas[0]) return res.status(404).json({ mensaje: 'Imagen no encontrada.' });
    res.set('X-Content-Type-Options', 'nosniff');
    res.type(filas[0].tipoMime).send(filas[0].contenido);
  } catch (error) {
    console.error('Error al cargar la imagen:', error.code);
    res.status(500).json({ mensaje: 'No se pudo cargar la imagen.' });
  }
});

router.patch('/:idTicket', [
  body('accion', 'Selecciona una acción válida.').isString().bail()
    .isIn(['ASIGNAR', 'QUITAR', 'INICIAR', 'ENVIAR']),
  body('idTecnico', 'Selecciona un técnico válido.').optional()
    .isInt({ min: 1, max: 4294967295 }),
  body('comentario', 'La solución debe tener hasta 500 caracteres.')
    .optional().isString().bail().trim().isLength({ max: 500 })
], async (req, res) => {
  if (!req.is('application/json')) return res.status(415).json({ mensaje: 'Envía los datos en JSON.' });
  const errores = validationResult(req);
  if (!errores.isEmpty()) return res.status(400).json({ mensaje: errores.array()[0].msg });

  const { accion, idTecnico, comentario } = req.body;
  // primero se cruzan rol y accion. asignar o quitar es del dispatcher; iniciar o mandar solucion es del tecnico
  const desdeDespacho = accionesDespacho.includes(accion);
  const { rol, idEmpleado } = req.empleado;
  const { idTicket } = req.params;
  if (desdeDespacho !== (rol === 'DISPATCHER')) {
    return res.status(403).json({ mensaje: 'Tu rol no puede realizar esa acción.' });
  }
  if (accion === 'ASIGNAR' && !idTecnico) {
    return res.status(400).json({ mensaje: 'Selecciona un técnico.' });
  }
  if (accion === 'ENVIAR' && !comentario) {
    return res.status(400).json({ mensaje: 'Escribe qué hiciste para resolver el ticket.' });
  }

  let conexion;
  try {
    conexion = await db.getConnection();
    await conexion.beginTransaction();

    // amarra el ticket para que dos compas no cambien el mismo estado a la vez cawn
    const [filas] = await conexion.query(
      `SELECT t.estado, t.idTecnicoAsignado FROM ticket AS t
       WHERE t.idTicket = ? AND ${accesoTicket} FOR UPDATE`,
      [idTicket, rol, idEmpleado]
    );
    const ticket = filas[0];
    if (!ticket) return res.status(404).json({ mensaje: 'Ticket no encontrado.' });

    let nuevoEstado;
    let movimiento;
    let tecnicoAsignado = ticket.idTecnicoAsignado;
    let tecnicoHistorial = tecnicoAsignado;

    if (desdeDespacho) {
      if (!estadosDespacho.includes(ticket.estado)) {
        return res.status(409).json({ mensaje: 'El ticket ya no está disponible para asignar.' });
      }

      if (accion === 'ASIGNAR') {
        // antes de asignar se vuelve a checar que el empleado siga activo y sea tecnico. el select del portal puede estar desactualizado cawn
        const [tecnicos] = await conexion.query(
          "SELECT idEmpleado FROM empleado WHERE idEmpleado = ? AND rol = 'TECNICO' AND activo = 1 FOR UPDATE",
          [Number(idTecnico)]
        );
        if (!tecnicos[0]) return res.status(400).json({ mensaje: 'Ese técnico ya no está disponible.' });
        if (tecnicos[0].idEmpleado === tecnicoAsignado) {
          return res.status(409).json({ mensaje: 'El ticket ya está asignado a ese técnico.' });
        }
        movimiento = tecnicoAsignado ? 'REASIGNADO' : 'ASIGNADO';
        tecnicoAsignado = tecnicos[0].idEmpleado;
        tecnicoHistorial = tecnicoAsignado;
        nuevoEstado = 'ASIGNADO';
      } else {
        if (!tecnicoAsignado) return res.status(409).json({ mensaje: 'El ticket ya está sin asignar.' });
        tecnicoAsignado = null;
        nuevoEstado = 'SIN_ASIGNAR';
        movimiento = 'DESASIGNADO';
      }
    } else if (accion === 'INICIAR' && ticket.estado === 'ASIGNADO') {
      nuevoEstado = 'EN_ATENCION';
      movimiento = 'ATENCION_INICIADA';
    } else if (accion === 'ENVIAR' && ticket.estado === 'EN_ATENCION') {
      // el tecnico manda la solucion, el cliente es quien cierra el ticket cawn
      nuevoEstado = 'PENDIENTE_APROBACION';
      movimiento = 'ENVIADO_A_APROBACION';
    } else {
      return res.status(409).json({ mensaje: 'El ticket ya cambió de estado. Actualiza el detalle.' });
    }

    await conexion.query(
      'UPDATE ticket SET estado = ?, idTecnicoAsignado = ? WHERE idTicket = ?',
      [nuevoEstado, tecnicoAsignado, idTicket]
    );
    await conexion.query(
      `INSERT INTO ticket_historial
         (idTicket, idEmpleadoAutor, idTecnicoRelacionado, accion, comentario)
       VALUES (?, ?, ?, ?, ?)`,
      [idTicket, idEmpleado, tecnicoHistorial, movimiento, comentario || null]
    );
    // el cambio de estado y la nota quedan juntos; si falla uno, no se guarda el otro
    await conexion.commit();
    res.json({ estado: nuevoEstado, mensaje: 'Ticket actualizado.' });
  } catch (error) {
    console.error('Error al actualizar el ticket:', error.code);
    res.status(500).json({ mensaje: 'No se pudo actualizar el ticket.' });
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
