  var createError = require('http-errors');
  var express = require('express');
  var path = require('path');
  // Cargar variables de entorno
require('dotenv').config({
  path: path.join(__dirname, '.env')
});
  var cookieParser = require('cookie-parser');
  var logger = require('morgan');

  var cors = require('cors');

  var indexRouter = require('./routes/index');
  var usersRouter = require('./routes/users');
  var planesRouter = require('./routes/planes');
  var clientesRouter = require('./routes/clientes');
  var polizasRouter = require('./routes/polizas');
  var ticketsRouter = require('./routes/tickets');
  var empleadosRouter = require('./routes/empleados');
  var polizasAdminRouter = require('./routes/polizasAdmin');
  var ticketsPersonalRouter = require('./routes/ticketsPersonal');
  var personalAdminRouter = require('./routes/personalAdmin');
  var reportesAdminRouter = require('./routes/reportesAdmin');
  

  var app = express();

  // view engine setup
  app.set('views', path.join(__dirname, 'views'));
  app.set('view engine', 'ejs');

  app.use(logger('dev'));
  // estos middleware leen el body y las cookies antes de entrar a las rutas; si van abajo, las rutas reciben datos vacios cawn
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
  app.use(express.static(path.join(__dirname, 'public')));

  // vite y express tienen puertos distintos. cors deja pasar a los dos portales y credentials deja que manden la cookie
  app.use(cors({
    origin: ['http://localhost:5173', 'http://localhost:5174'],
    credentials: true
  }));

  app.use('/', indexRouter);
  app.use('/users', usersRouter);
  app.use('/api/planes', planesRouter);
  app.use('/api/clientes', clientesRouter);
  app.use('/api/polizas', polizasRouter);
  app.use('/api/tickets', ticketsRouter);
  app.use('/api/empleados', empleadosRouter);
  // el prefijo admin acomoda las rutas del personal; el permiso de cada rol se revisa dentro de su router cawn
  app.use('/api/admin/polizas', polizasAdminRouter);
  app.use('/api/admin/tickets', ticketsPersonalRouter);
  app.use('/api/admin/personal', personalAdminRouter);
  app.use('/api/admin/reportes', reportesAdminRouter);

  // catch 404 and forward to error handler
  app.use(function(req, res, next) {
    next(createError(404));
  });

  // error handler
  app.use(function(err, req, res, next) {
    // set locals, only providing error in development
    res.locals.message = err.message;
    res.locals.error = req.app.get('env') === 'development' ? err : {};

    // render the error page
    res.status(err.status || 500);
    res.render('error');
  });

  module.exports = app;
