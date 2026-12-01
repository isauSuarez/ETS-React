import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { apiJefe, mensajeApi } from './apiJefe';

const estadosTicket = {
  SIN_ASIGNAR: 'Por asignar', ASIGNADO: 'Asignados', EN_ATENCION: 'En atención',
  PENDIENTE_APROBACION: 'Por confirmar', CERRADO: 'Cerrados', CANCELADO: 'Cancelados'
};
const modalidades = { CONSULTA: 'Consulta', REMOTO: 'Remoto', PRESENCIAL: 'Presencial' };
const estadosPoliza = { PENDIENTE: 'Pendientes', ACTIVA: 'Activas', CANCELADA: 'Canceladas', VENCIDA: 'Vencidas' };

interface Reporte {
  tickets: { estado: keyof typeof estadosTicket; modalidad: keyof typeof modalidades; total: number }[];
  polizas: { estadoActual: keyof typeof estadosPoliza; total: number }[];
  tecnicos: { idEmpleado: number; nombre: string; abiertos: number; cerrados: number }[];
}

function ReportesAdmin() {
  const [reporte, setReporte] = useState<Reporte | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  async function cargar(params: Record<string, FormDataEntryValue> = {}) {
    setCargando(true);
    setError('');
    try {
      const { data } = await apiJefe.get<Reporte>('/reportes', { params });
      setReporte(data);
    } catch (error) {
      setError(mensajeApi(error, 'No se pudo cargar el reporte.'));
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { void cargar(); }, []);

  function filtrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    // las fechas vacias se quitan de los parametros para que la api no las trate como fechas invalidas
    void cargar(Object.fromEntries(Array.from(datos).filter(([, valor]) => valor !== '')));
  }

  // el server ya manda los grupos. se suman para las tarjetas y si falta una combinacion en la tabla se muestra cero
  // aqui podriamos bajar los resultados del periodo en CSV desde el navegador, con los datos que ya trae el reporte cawn
  const totalTickets = reporte?.tickets.reduce((total, ticket) => total + Number(ticket.total), 0) ?? 0;
  const cerrados = reporte?.tickets.filter((ticket) => ticket.estado === 'CERRADO')
    .reduce((total, ticket) => total + Number(ticket.total), 0) ?? 0;
  const activas = reporte?.polizas.find((poliza) => poliza.estadoActual === 'ACTIVA')?.total ?? 0;

  return (
    <section>
      <h2 className="h3 mb-2">Reportes</h2>
      <p className="text-secondary">El filtro usa la fecha de creación del ticket y la fecha de solicitud de la póliza.</p>
      <form className="ets-admin-acciones d-flex flex-wrap align-items-end gap-3 mb-4" onSubmit={filtrar}>
        <div>
          <label className="form-label" htmlFor="reporteDesde">Desde</label>
          <input className="form-control" id="reporteDesde" name="desde" type="date" />
        </div>
        <div>
          <label className="form-label" htmlFor="reporteHasta">Hasta</label>
          <input className="form-control" id="reporteHasta" name="hasta" type="date" />
        </div>
        <button className="btn btn-success" type="submit" disabled={cargando}>Consultar</button>
        <button className="btn btn-outline-success" type="reset" disabled={cargando} onClick={() => cargar()}>Ver todo</button>
      </form>
      {cargando && <p role="status">Cargando reporte…</p>}
      {error && <p className="alert alert-danger" role="alert">{error}</p>}
      {reporte && !cargando && !error && (
        <>
          <div className="row g-3 mb-4">
            {[
              ['Tickets registrados', totalTickets], ['Tickets cerrados', cerrados], ['Pólizas activas', activas]
            ].map(([titulo, cantidad]) => (
              <div className="col-sm-4" key={titulo}>
                <div className="ets-admin-acciones h-100">
                  <div className="fs-3 fw-bold text-success">{cantidad}</div><div>{titulo}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="row g-4">
            <section className="col-lg-8">
              <h3 className="h5">Tickets por estado y modalidad</h3>
              <div className="table-responsive">
                <table className="table table-sm align-middle">
                  <thead><tr><th scope="col">Estado</th>{Object.values(modalidades).map((titulo) => <th scope="col" key={titulo}>{titulo}</th>)}</tr></thead>
                  <tbody>
                    {Object.entries(estadosTicket).map(([estado, titulo]) => (
                      <tr key={estado}>
                        <th scope="row">{titulo}</th>
                        {Object.keys(modalidades).map((modalidad) => (
                          <td key={modalidad}>{reporte.tickets.find((ticket) => ticket.estado === estado && ticket.modalidad === modalidad)?.total ?? 0}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="col-lg-4">
              <h3 className="h5">Pólizas por estado</h3>
              <ul className="list-group list-group-flush">
                {Object.entries(estadosPoliza).map(([estado, titulo]) => (
                  <li className="list-group-item d-flex justify-content-between px-0" key={estado}>
                    <span>{titulo}</span><strong>{reporte.polizas.find((poliza) => poliza.estadoActual === estado)?.total ?? 0}</strong>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <h3 className="h5 mt-4">Tickets por técnico asignado</h3>
          {reporte.tecnicos.length === 0 ? <p className="text-secondary">Todavía no hay técnicos registrados.</p> : (
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0">
                <thead><tr><th scope="col">Técnico</th><th scope="col">Abiertos</th><th scope="col">Cerrados</th></tr></thead>
                <tbody>
                  {reporte.tecnicos.map((tecnico) => (
                    <tr key={tecnico.idEmpleado}><td>{tecnico.nombre}</td><td>{tecnico.abiertos}</td><td>{tecnico.cerrados}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default ReportesAdmin;
