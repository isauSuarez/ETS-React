import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { apiJefe, mensajeApi, roles } from './apiJefe';

interface Empleado {
  idEmpleado: number;
  nombres: string;
  apellidos: string;
  correo: string;
  telefono: string;
  rol: keyof typeof roles;
  activo: number;
}

const campos = [
  { nombre: 'nombres', etiqueta: 'Nombres', tipo: 'text', max: 80 },
  { nombre: 'apellidos', etiqueta: 'Apellidos', tipo: 'text', max: 100 },
  { nombre: 'correo', etiqueta: 'Correo', tipo: 'email', max: 160 },
  { nombre: 'telefono', etiqueta: 'Teléfono', tipo: 'tel', max: 20 }
] as const;

function PersonalAdmin({ onCuentaActualizada }: { onCuentaActualizada: () => void }) {
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [seleccion, setSeleccion] = useState<Empleado | 'alta' | null>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  // la seleccion marca si toca alta o edicion; la edicion llena el form con el empleado que se eligio
  // aqui podriamos meter un buscador por nombre o correo usando la lista que ya se cargo cawn
  const empleado = typeof seleccion === 'object' ? seleccion : null;

  async function cargarPersonal() {
    const { data } = await apiJefe.get<Empleado[]>('/personal');
    setEmpleados(data);
  }

  useEffect(() => {
    cargarPersonal()
      .catch((error) => setError(mensajeApi(error, 'No se pudo cargar el personal.')))
      .finally(() => setCargando(false));
  }, []);

  function abrir(nuevaSeleccion: Empleado | 'alta' | null) {
    setError('');
    setMensaje('');
    setSeleccion(nuevaSeleccion);
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const { password, activo, ...datos } = Object.fromEntries(new FormData(evento.currentTarget));
    setGuardando(true);
    setError('');
    setMensaje('');

    try {
      // para editar se manda PATCH con el folio y el checkbox como booleano. si la clave queda vacia no se manda
      const respuesta = empleado
        ? await apiJefe.patch<{ mensaje: string }>('/personal/' + empleado.idEmpleado, {
          ...datos, activo: activo === 'on', ...(password ? { password } : {})
        })
        : await apiJefe.post<{ mensaje: string }>('/personal', { ...datos, password });
      setMensaje(respuesta.data.mensaje);
      setSeleccion(null);
      if (empleado) onCuentaActualizada();
      await cargarPersonal().catch(() => setError('El cambio se guardó. Vuelve a abrir Personal para actualizar la lista.'));
    } catch (error) {
      setError(mensajeApi(error, 'No se pudo guardar al empleado.'));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section>
      <div className="ets-admin-heading mb-3">
        <h2 className="h3 mb-0">Personal</h2>
        <button type="button" className="btn btn-success" disabled={guardando} onClick={() => abrir('alta')}>
          Dar de alta
        </button>
      </div>
      {mensaje && <p className="alert alert-success" role="status">{mensaje}</p>}
      {error && <p className="alert alert-danger" role="alert">{error}</p>}

      {seleccion && (
        <form className="ets-admin-acciones mb-4" onSubmit={guardar} key={empleado?.idEmpleado ?? 'alta'}>
          <h3 className="h5 mb-3">{empleado ? 'Editar empleado' : 'Nuevo empleado'}</h3>
          <fieldset disabled={guardando} className="row g-3">
            {campos.map(({ nombre, etiqueta, tipo, max }) => (
              <div className="col-md-6" key={nombre}>
                <label className="form-label" htmlFor={'personal-' + nombre}>{etiqueta}</label>
                <input className="form-control" id={'personal-' + nombre} name={nombre} type={tipo}
                  defaultValue={empleado?.[nombre]} minLength={tipo === 'tel' ? 7 : undefined} maxLength={max} required />
              </div>
            ))}
            <div className="col-md-6">
              <label className="form-label" htmlFor="personalRol">Rol</label>
              <select className="form-select" id="personalRol" name="rol" defaultValue={empleado?.rol ?? ''} required>
                <option value="" disabled>Selecciona un rol</option>
                {Object.entries(roles).map(([rol, nombre]) => <option key={rol} value={rol}>{nombre}</option>)}
              </select>
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="personalPassword">
                {empleado ? 'Nueva contraseña (opcional)' : 'Contraseña'}
              </label>
              <input className="form-control" id="personalPassword" name="password" type="password"
                autoComplete="new-password" minLength={8} required={!empleado} />
            </div>
            {empleado && (
              <div className="col-12">
                <div className="form-check">
                  <input className="form-check-input" id="personalActivo" name="activo" type="checkbox" defaultChecked={Boolean(empleado.activo)} />
                  <label className="form-check-label" htmlFor="personalActivo">Cuenta activa</label>
                </div>
              </div>
            )}
            <div className="col-12 d-flex gap-2">
              <button className="btn btn-success" type="submit">{guardando ? 'Guardando…' : 'Guardar'}</button>
              <button className="btn btn-outline-secondary" type="button" onClick={() => abrir(null)}>Cancelar</button>
            </div>
          </fieldset>
        </form>
      )}

      {cargando && <p role="status">Cargando personal…</p>}
      {!cargando && !error && empleados.length === 0 && <p className="text-secondary mb-0">Todavía no hay empleados.</p>}
      {empleados.length > 0 && (
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th scope="col">Nombre</th><th scope="col">Contacto</th>
                <th scope="col">Rol</th><th scope="col">Estado</th>
                <th scope="col"><span className="visually-hidden">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {empleados.map((persona) => (
                <tr key={persona.idEmpleado}>
                  <td className="fw-semibold">{persona.nombres} {persona.apellidos}</td>
                  <td>{persona.correo}<div className="small text-secondary">{persona.telefono}</div></td>
                  <td>{roles[persona.rol]}</td>
                  <td><span className={persona.activo ? 'ets-admin-tag' : 'badge text-bg-secondary'}>{persona.activo ? 'Activa' : 'Inactiva'}</span></td>
                  <td>
                    <button type="button" className="btn btn-sm btn-outline-success" disabled={guardando}
                      aria-label={'Editar a ' + persona.nombres + ' ' + persona.apellidos}
                      onClick={() => abrir(persona)}>Editar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default PersonalAdmin;
