var express = require('express');
var router = express.Router();

/* GET home page. */
router.get('/', function(req, res, next) {
  // esta vista ejs sirve para ver que express levanto. los portales de react llaman las rutas /api
  res.render('index', { title: 'Express' });
});

module.exports = router;
