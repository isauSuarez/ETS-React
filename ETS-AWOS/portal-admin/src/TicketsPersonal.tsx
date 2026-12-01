import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';

const url = 'http://localhost:3000/api/admin/tickets';
const opciones = { withCredentials: true };
const estados = {
  SIN_ASIGNAR: 'Por asignar',
  ASIGNADO: 'Asignado',
  EN_ATENCION: 'En atención',
  PENDIENTE_APROBACION: 'Espera al cliente',
  CERRADO: 'Cerrado',
  CANCELADO: 'Cancelado'
};
const modalidades = { CONSULTA: 'Consulta', REMOTO: 'Remoto', PRESENCIAL: 'Presencial' };
const movimientos: Record<string, string> = {
  CREADO: 'Ticket recibido', ASIGNADO: 'Asignado', REASIGNADO: 'Reasignado',
  DESASIGNADO: 'Devuelto a la bandeja', ATENCION_INICIADA: 'Atención iniciada',
  ENVIADO_A_APROBACION: 'Solución enviada', APROBADO: 'Cliente confirmó la solución',
  NO_SOLUCIONADO: 'El cliente reportó que sigue fallando', CANCELADO: 'Cancelado'
};

type Estado = keyof typeof estados;
type Accion = 'ASIGNAR' | 'QUITAR' | 'INICIAR' | 'ENVIAR';

interface Ticket {
  idTicket: number;
  asunto: string;
  modalidad: keyof typeof modalidades;
  estado: Estado;
  nombreEmpresa: string;
  direccionServicio: string;
  idTecnicoAsignado: number | null;
  tecnico: string | null;
  fechaCreacion: string;
}

interface Detalle extends Ticket {
  descripcion: string;
  imagenAdjunta: string | null;
  historial: {
    idMovimiento: number;
    accion: string;
    comentario: string | null;
    autor: string | null;
    tecnico: string | null;
    fechaMovimiento: string;
  }[];
}

interface Tecnico {
  idEmpleado: number;
  nombre: string;
}

function mensajeApi(error: unknown, mensaje: string) {
  return axios.isAxiosError<{ mensaje: string }>(error) ? error.response?.data?.mensaje ?? mensaje : mensaje;
}

function TicketsPersonal({ rol }: { rol: 'DISPATCHER' | 'TECNICO' }) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [tecnicos, setTecnicos] = useState<Tecnico[]>([]);
  const [filtro, setFiltro] = useState<Estado | ''>('');
  const [idDetalle, setIdDetalle] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<Detalle | null>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  const despacho = rol === 'DISPATCHER';
  // el filtro cambia solo la tabla que ya cargo; quien puede ver cada ticket se decide del lado de la api
  const visibles = tickets.filter((ticket) => !filtro || ticket.estado === filtro);

  async function cargarBandeja() {
    const { data } = await axios.get<Ticket[]>(url, opciones);
    setTickets(data);
  }

  useEffect(() => {
    cargarBandeja()
      .catch((error) => setError(mensajeApi(error, 'No se pudo cargar la bandeja.')))
      .finally(() => setCargando(false));
  }, []);

  useEffect(() => {
    if (!despacho) return;
    axios.get<Tecnico[]>(url + '/tecnicos', opciones)
      .then(({ data }) => setTecnicos(data))
      .catch((error) => setError(mensajeApi(error, 'No se pudieron cargar los técnicos.')));
  }, [despacho]);

  useEffect(() => {
    if (!idDetalle) return;
    // si abres otro folio se cancela el anterior para no mezclar sus datos en el detalle cawn
    const carga = new AbortController();
    axios.get<Detalle>(url + '/' + idDetalle, { ...opciones, signal: carga.signal })
      .then(({ data }) => setDetalle(data))
      .catch((error) => {
        if (!carga.signal.aborted) setError(mensajeApi(error, 'No se pudo cargar el ticket.'));
      });
    return () => carga.abort();
  }, [idDetalle]);

  function abrirTicket(idTicket: number) {
    if (idTicket === idDetalle) return;
    setDetalle(null);
    setError('');
    setMensaje('');
    setIdDetalle(idTicket);
  }

  async function cambiar(accion: Accion, datos: Record<string, unknown> = {}) {
    const ruta = url + '/' + idDetalle;
    setError('');
    setMensaje('');
    setGuardando(true);

    try {
      // despues de cambiar el estado se consultan otra vez el detalle y la bandeja para que los dos muestren el mismo resultado
      const { data } = await axios.patch<{ mensaje: string }>(ruta, { accion, ...datos }, opciones);
      setMensaje(data.mensaje);
      try {
        const respuesta = await axios.get<Detalle>(ruta, opciones);
        setDetalle(respuesta.data);
        await cargarBandeja();
      } catch {
        setError('El ticket se actualizó. Usa Actualizar para volver a cargar los datos.');
      }
    } catch (error) {
      setError(mensajeApi(error, 'No se pudo actualizar el ticket.'));
    } finally {
      setGuardando(false);
    }
  }

  async function actualizar() {
    setError('');
    try {
      await cargarBandeja();
      if (idDetalle) {
        const { data } = await axios.get<Detalle>(url + '/' + idDetalle, opciones);
        setDetalle(data);
      }
    } catch (error) {
      setError(mensajeApi(error, 'No se pudieron actualizar los datos.'));
    }
  }

  function asignar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const idTecnico = new FormData(evento.currentTarget).get('idTecnico');
    void cambiar('ASIGNAR', { idTecnico });
  }

  function enviarSolucion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const comentario = new FormData(evento.currentTarget).get('comentario');
    void cambiar('ENVIAR', { comentario });
  }

  return (
    <>
      <div className="ets-admin-heading mb-4">
        <div>
          <h2 className="h3 mb-1">{despacho ? 'Bandeja de tickets' : 'Mis tickets asignados'}</h2>
          <p className="text-secondary mb-0">
            {despacho ? 'Asigna solicitudes al personal técnico y revisa las devoluciones.' : 'Consulta tus solicitudes y registra la solución para el cliente.'}
          </p>
        </div>
        <button type="button" className="btn btn-outline-success" onClick={actualizar} disabled={guardando}>Actualizar</button>
      </div>

      {mensaje && <p className="alert alert-success" role="status">{mensaje}</p>}
      {error && <p className="alert alert-danger" role="alert">{error}</p>}

      <section className="ets-admin-card p-3 p-lg-4 mb-4" aria-label="Lista de tickets">
        <div className="d-flex align-items-center flex-wrap gap-2 mb-3">
          <label className="fw-semibold" htmlFor="filtroTickets">Estado</label>
          <select id="filtroTickets" className="form-select w-auto" value={filtro}
            onChange={(evento) => setFiltro(evento.target.value as Estado | '')}>
            <option value="">Todos</option>
            {Object.entries(estados).map(([estado, titulo]) => <option value={estado} key={estado}>{titulo}</option>)}
          </select>
        </div>
        {cargando && <p role="status">Cargando tickets…</p>}
        {!cargando && visibles.length === 0 && <p className="text-secondary mb-0">No hay tickets en esta vista.</p>}
        {visibles.length > 0 && (
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">Folio y asunto</th>
                  <th scope="col">Modalidad</th>
                  <th scope="col">Estado</th>
                  {despacho && <th scope="col">Técnico</th>}
                  <th scope="col"><span className="visually-hidden">Detalle</span></th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((ticket) => (
                  <tr key={ticket.idTicket} className={idDetalle === ticket.idTicket ? 'table-success' : ''}>
                    <td><strong>#{ticket.idTicket} · {ticket.asunto}</strong><div className="small text-secondary">{ticket.nombreEmpresa}</div></td>
                    <td>{modalidades[ticket.modalidad]}</td>
                    <td><span className="ets-admin-tag">{estados[ticket.estado]}</span></td>
                    {despacho && <td>{ticket.tecnico ?? 'Por asignar'}</td>}
                    <td>
                      <button type="button" className="btn btn-sm btn-outline-success" disabled={guardando}
                        aria-label={'Ver ticket ' + ticket.idTicket} onClick={() => abrirTicket(ticket.idTicket)}>Ver detalle</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {idDetalle && !detalle && !error && <p role="status">Cargando ticket…</p>}
      {detalle && (
        <section className="ets-admin-card p-4" aria-label={'Ticket ' + detalle.idTicket}>
          <div className="ets-admin-heading mb-2">
            <h3 className="h4 mb-0">#{detalle.idTicket} · {detalle.asunto}</h3>
            <span className="ets-admin-tag">{estados[detalle.estado]}</span>
          </div>
          {/* aqui podriamos abrir la direccion en google maps para las visitas; con un enlace basta, no ocupa clave cawn */}
          <p className="text-secondary">{detalle.nombreEmpresa} · {detalle.direccionServicio} · {detalle.fechaCreacion}</p>
          <p className="ets-admin-nota">{detalle.descripcion}</p>
          {detalle.imagenAdjunta && <img className="ets-admin-imagen img-fluid rounded border mb-3"
            src={url + '/' + detalle.idTicket + '/imagen'} alt="Evidencia adjunta al ticket" />}

          {despacho && ['SIN_ASIGNAR', 'ASIGNADO', 'EN_ATENCION'].includes(detalle.estado) && (
            <div className="ets-admin-acciones mb-4">
              <form className="d-flex flex-wrap gap-2 align-items-end" onSubmit={asignar}>
                <div>
                  <label className="form-label" htmlFor="tecnicoTicket">Técnico</label>
                  <select className="form-select" id="tecnicoTicket" name="idTecnico"
                    key={detalle.idTicket + '-' + detalle.idTecnicoAsignado}
                    defaultValue={detalle.idTecnicoAsignado ?? ''} required>
                    <option value="" disabled>Selecciona un técnico</option>
                    {tecnicos.map((tecnico) => <option key={tecnico.idEmpleado} value={tecnico.idEmpleado}>{tecnico.nombre}</option>)}
                  </select>
                </div>
                <button className="btn btn-success" type="submit" disabled={guardando || tecnicos.length === 0}>
                  {detalle.idTecnicoAsignado ? 'Reasignar' : 'Asignar'}
                </button>
                {detalle.idTecnicoAsignado && (
                  <button type="button" className="btn btn-outline-danger" disabled={guardando}
                    onClick={() => cambiar('QUITAR')}>Quitar asignación</button>
                )}
              </form>
              {tecnicos.length === 0 && <p className="text-secondary mb-0 mt-2">No hay técnicos activos disponibles.</p>}
            </div>
          )}

          {!despacho && detalle.estado === 'ASIGNADO' && (
            <button type="button" className="btn btn-success mb-4" disabled={guardando}
              onClick={() => cambiar('INICIAR')}>Iniciar atención</button>
          )}
          {!despacho && detalle.estado === 'EN_ATENCION' && (
            <form className="ets-admin-acciones mb-4" onSubmit={enviarSolucion} key={detalle.idTicket}>
              <label className="form-label" htmlFor="notaTicket">¿Qué hiciste para resolverlo?</label>
              <textarea className="form-control mb-3" id="notaTicket" name="comentario" rows={3} maxLength={500} required />
              <button type="submit" className="btn btn-success" disabled={guardando}>Enviar al cliente</button>
            </form>
          )}

          <h4 className="h6">Historial</h4>
          <ul className="list-group list-group-flush">
            {detalle.historial.map((movimiento) => (
              <li className="list-group-item bg-transparent px-0" key={movimiento.idMovimiento}>
                <strong>{movimientos[movimiento.accion] ?? movimiento.accion}</strong>
                <div className="small text-secondary">
                  {movimiento.fechaMovimiento}{movimiento.autor ? ' · ' + movimiento.autor : ''}
                  {movimiento.tecnico ? ' · Técnico: ' + movimiento.tecnico : ''}
                </div>
                {movimiento.comentario && <p className="ets-admin-nota mb-0">{movimiento.comentario}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default TicketsPersonal;
