var express = require('express');
var router = express.Router();

/* GET users listing. */
router.get('/', function(req, res, next) {
  // esta ruta quedo de la plantilla de express; las cuentas del proyecto van por clientes y empleados
  res.send('respond with a resource');
});

module.exports = router;
