import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import PolizasAdmin from './PolizasAdmin';
import PersonalAdmin from './PersonalAdmin';
import ReportesAdmin from './ReportesAdmin';
import { roles } from './apiJefe';
import TicketsPersonal from './TicketsPersonal';
import './App.css';

interface Empleado {
  idEmpleado: number;
  nombres: string;
  rol: 'JEFE' | 'DISPATCHER' | 'TECNICO';
}

const seccionesJefe = { polizas: 'Pólizas', personal: 'Personal', reportes: 'Reportes' };
const urlEmpleados = 'http://localhost:3000/api/empleados';
const opciones = { withCredentials: true };

function App() {
  const [empleado, setEmpleado] = useState<Empleado | null>(null);
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [vistaJefe, setVistaJefe] = useState<keyof typeof seccionesJefe>('polizas');

  // al abrir se checa la cookie del personal. la respuesta de la api trae el rol que decide que pantalla toca
  useEffect(() => {
    axios.get<{ empleado: Empleado }>(urlEmpleados + '/sesion', opciones)
      .then(({ data }) => setEmpleado(data.empleado))
      .catch((error) => {
        if (error.response?.status !== 401) setError('No se pudo consultar la sesión.');
      })
      .finally(() => setCargando(false));
  }, []);

  async function iniciarSesion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = Object.fromEntries(new FormData(evento.currentTarget));
    setError('');
    setEnviando(true);

    try {
      const { data } = await axios.post<{ empleado: Empleado }>(
        urlEmpleados + '/iniciosesion', datos, opciones
      );
      setEmpleado(data.empleado);
    } catch (error) {
      if (axios.isAxiosError<{ mensaje: string }>(error)) {
        setError(error.response?.data?.mensaje ?? 'No se pudo conectar con la API.');
      } else {
        setError('No se pudo iniciar sesión.');
      }
    } finally {
      setEnviando(false);
    }
  }

  // despues de editar personal se vuelve a consultar la sesion por si cambiaron el nombre, rol o acceso de la cuenta actual
  function recargarSesion() {
    axios.get<{ empleado: Empleado }>(urlEmpleados + '/sesion', opciones)
      .then(({ data }) => setEmpleado(data.empleado))
      .catch((error) => {
        if (error.response?.status === 401) setEmpleado(null);
        else setError('No se pudo consultar la sesión.');
      });
  }

  async function cerrarSesion() {
    setError('');

    try {
      await axios.post(urlEmpleados + '/cerrarsesion', {}, opciones);
      setEmpleado(null);
      setVistaJefe('polizas');
    } catch {
      setError('No se pudo cerrar la sesión.');
    }
  }

  return (
    <>
      <header className="ets-admin-header sticky-top">
        <div className="container ets-admin-heading py-3">
          <div className="d-flex align-items-center gap-2">
            <img src="/logo-ets.png" alt="" width="45" height="45" />
            <div>
              <strong>Expert Technical Support</strong>
              <small className="d-block text-secondary">Portal administrativo</small>
            </div>
          </div>
          {empleado && <button type="button" className="btn btn-outline-success btn-sm" onClick={cerrarSesion}>Salir</button>}
        </div>
      </header>
      <main className="container py-4 py-lg-5">
        {error && <p className="alert alert-danger" role="alert">{error}</p>}
        {cargando ? <p role="status">Consultando sesión…</p> : empleado ? (
          <>
            <section className="ets-admin-hero mb-4">
              <p className="mb-1">{roles[empleado.rol]}</p>
              <h1 className="h2 mb-0">Hola, {empleado.nombres}</h1>
            </section>
            {empleado.rol === 'JEFE' ? (
              <>
                <nav className="d-flex flex-wrap gap-2 mb-3" aria-label="Opciones del jefe">
                  {Object.entries(seccionesJefe).map(([seccion, titulo]) => (
                    <button type="button" key={seccion}
                      className={'btn ' + (vistaJefe === seccion ? 'btn-success' : 'btn-outline-success')}
                      aria-current={vistaJefe === seccion ? 'page' : undefined}
                      onClick={() => setVistaJefe(seccion as keyof typeof seccionesJefe)}>
                      {titulo}
                    </button>
                  ))}
                </nav>
                <div className="ets-admin-card p-4">
                  {vistaJefe === 'polizas' && <PolizasAdmin />}
                  {vistaJefe === 'personal' && <PersonalAdmin onCuentaActualizada={recargarSesion} />}
                  {vistaJefe === 'reportes' && <ReportesAdmin />}
                </div>
              </>
            ) : (
              <TicketsPersonal rol={empleado.rol} />
            )}
          </>
        ) : (
          <div className="row g-3 g-lg-4">
            <section className="col-lg-7">
              <div className="ets-admin-hero h-100">
                <h1>Portal administrativo</h1>
                <p className="mb-0">Gestiona las pólizas y las solicitudes de soporte de ETS.</p>
              </div>
            </section>
            <section className="col-lg-5">
              <div className="ets-admin-card p-4 h-100">
                <h2 className="h4 mb-3">Iniciar sesión</h2>
                <form onSubmit={iniciarSesion}>
                  <div className="mb-3">
                    <label className="form-label" htmlFor="correo">Correo</label>
                    <input className="form-control" id="correo" name="correo" type="email" autoComplete="username" required />
                  </div>
                  <div className="mb-3">
                    <label className="form-label" htmlFor="password">Contraseña</label>
                    <input className="form-control" id="password" name="password" type="password" autoComplete="current-password" required />
                  </div>
                  <button type="submit" className="btn btn-success" disabled={enviando}>
                    {enviando ? 'Entrando…' : 'Entrar'}
                  </button>
                </form>
              </div>
            </section>
          </div>
        )}
      </main>
    </>
  );
}

export default App;
