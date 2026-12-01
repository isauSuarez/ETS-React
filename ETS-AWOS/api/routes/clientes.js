  var express = require('express');
  const router = express.Router();
  const { body, validationResult } = require('express-validator');
  const bcrypt = require('bcrypt');
  const db = require('../database/db');
  const jwt = require('jsonwebtoken');
  const claveJwt = require('../config/jwt.local');
  const autentificaCliente = require('../middleware/autentificaCliente');

  //Este es el endpoint del retgistro de clientes, con validaciones y hash de contraseña cawn
  // isString checa el tipo, bail se brinca lo demas si ya fallo y trim limpia las orillas de texto antes de medirlo
  router.post('/registro', [
    body('nombres', 'Escribe un nombre de hasta 80 caracteres.')
      .isString().bail().trim().isLength({ min: 1, max: 80 }),
    body('apellidos', 'Escribe apellidos de hasta 100 caracteres.')
      .isString().bail().trim().isLength({ min: 1, max: 100 }),
    body('correo', 'Escribe un correo válido de hasta 160 caracteres.')
      .isString().bail().trim().isLength({ max: 160 }).bail().isEmail(),
    body('telefono', 'Escribe un teléfono de 7 a 20 caracteres.')
      .isString().bail().trim().isLength({ min: 7, max: 20 }),
    body('password', 'La contraseña debe tener al menos 8 caracteres.')
      .isString().bail().isLength({ min: 8 }).bail()
      .custom((password) => Buffer.byteLength(password, 'utf8') <= 72)
      .withMessage('La contraseña es demasiado larga.'),
      // bcrypt solo usa los primeros 72 bytes; rechazamos las claves mas largas para que no se recorten por debajo del agua cawn

  ], async (req, res) => {
    const errores = validationResult(req);

    if (!errores.isEmpty()) {
      return res.status(400).json({ mensaje: errores.array()[0].msg });
    }

    const { nombres, apellidos, correo, telefono, password } = req.body;

    try {
      const passwordHash = await bcrypt.hash(password, 10);

      // este es el cuero del sqlazo, que inserta el cliente en la base de datos cawn
      // los signos ? toman los valores del arreglo en ese orden. el correo va en minusculas y la clave va como hash
      const [resultado] = await db.query(
        `INSERT INTO cliente (nombres, apellidos, correo, telefono, passwordHash)
        VALUES (?, ?, ?, ?, ?)`,
        [nombres, apellidos, correo.toLowerCase(), telefono, passwordHash]
      );

      res.status(201).json({
        mensaje: 'Cuenta creada correctamente.',
        idCliente: resultado.insertId
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ mensaje: 'Ese correo ya está registrado.' });
      }
      // este dup entry es para que no se pueda registrar dos veces el mismo correo cawn
      //alrato se checa que pedo con el registro via google account cawn

      console.error('Error al registrar cliente:', error.code);
      res.status(500).json({ mensaje: 'No se pudo crear la cuenta.' });
    }
  });

  const opcionesCookie = { httpOnly: true, sameSite: 'lax', path: '/' };

  router.post('/iniciosesion', async (req, res) => {
    if (!req.is('application/json')) {
      return res.status(415).json({ mensaje: 'Envía los datos en JSON.' });
    }

    const { correo, password } = req.body ?? {};

    if (typeof correo !== 'string' || typeof password !== 'string' ||
        !correo.trim() || correo.trim().length > 160 ||
        !password || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ mensaje: 'Revisa el correo y la contraseña.' });
    }

    try {
      const [filas] = await db.query(
        'SELECT idCliente, nombres, passwordHash FROM cliente WHERE correo = ?',
        [correo.trim().toLowerCase()]
      );

      const cliente = filas[0];

      if (!cliente?.passwordHash || !(await bcrypt.compare(password, cliente.passwordHash))) {
        return res.status(401).json({ mensaje: 'Correo o contraseña incorrectos.' });
      }

      const perfil = { idCliente: cliente.idCliente, nombres: cliente.nombres };
      // al entrar se firma el id del cliente. la cookie HttpOnly la manda el navegador sin pasarle el token al javascript de la pantalla
      const token = jwt.sign({ ...perfil, tipo: 'cliente' }, claveJwt, {
        algorithm: 'HS256',
        expiresIn: '2h'
      });

      res.cookie('tokenCliente', token, {
        ...opcionesCookie,
        maxAge: 2 * 60 * 60 * 1000
      });

      res.json({ cliente: perfil });
    } catch (error) {
      console.error('Error al iniciar sesión:', error.code);
      res.status(500).json({ mensaje: 'No se pudo iniciar sesión.' });
    }
  });

  // se busca el nombre en la bd otra vez para que salga el nuevo si el cliente edito su perfil
  router.get('/sesion', autentificaCliente, async (req, res) => {
    try {
      const [filas] = await db.query('SELECT idCliente, nombres FROM cliente WHERE idCliente = ?',
        [req.cliente.idCliente]);
      if (!filas[0]) return res.status(401).json({ mensaje: 'Inicia sesión como cliente.' });
      res.json({ cliente: filas[0] });
    } catch (error) {
      console.error('Error al consultar sesión:', error.code);
      res.status(500).json({ mensaje: 'No se pudo consultar la sesión.' });
    }
  });

  router.get('/perfil', autentificaCliente, async (req, res) => {
    try {
      const [filas] = await db.query(
        'SELECT nombres, apellidos, correo, telefono FROM cliente WHERE idCliente = ?',
        [req.cliente.idCliente]
      );
      if (!filas[0]) return res.status(404).json({ mensaje: 'No se encontró tu perfil.' });
      res.json(filas[0]);
    } catch (error) {
      console.error('Error al consultar perfil:', error.code);
      res.status(500).json({ mensaje: 'No se pudo cargar tu perfil.' });
    }
  });

  // el perfil que se cambia es el de la cookie. aunque el body traiga otro folio, la consulta usa el de la sesion cawn
  router.patch('/perfil', autentificaCliente, [
    body('nombres', 'Escribe un nombre de hasta 80 caracteres.')
      .isString().bail().trim().isLength({ min: 1, max: 80 }),
    body('apellidos', 'Escribe apellidos de hasta 100 caracteres.')
      .isString().bail().trim().isLength({ min: 1, max: 100 }),
    body('telefono', 'Escribe un teléfono de 7 a 20 caracteres.')
      .isString().bail().trim().isLength({ min: 7, max: 20 })
  ], async (req, res) => {
    if (!req.is('application/json')) return res.status(415).json({ mensaje: 'Envía los datos en JSON.' });

    const errores = validationResult(req);
    if (!errores.isEmpty()) return res.status(400).json({ mensaje: errores.array()[0].msg });

    const { nombres, apellidos, telefono } = req.body;
    try {
      const [resultado] = await db.query(
        'UPDATE cliente SET nombres = ?, apellidos = ?, telefono = ? WHERE idCliente = ?',
        [nombres, apellidos, telefono, req.cliente.idCliente]
      );
      if (!resultado.affectedRows) return res.status(404).json({ mensaje: 'No se encontró tu perfil.' });
      res.json({ nombres, apellidos, telefono, mensaje: 'Perfil actualizado.' });
    } catch (error) {
      console.error('Error al guardar perfil:', error.code);
      res.status(500).json({ mensaje: 'No se pudo actualizar tu perfil.' });
    }
  });

  router.post('/cerrarsesion', (req, res) => {
    if (!req.is('application/json')) {
      return res.status(415).json({ mensaje: 'Envía la solicitud en JSON.' });
    }

    res.clearCookie('tokenCliente', opcionesCookie);
    res.status(204).end();
  });

  module.exports = router;