import axios from 'axios';

// las pantallas del jefe comparten la url y mandan la cookie; el permiso de jefe se vuelve a checar en express
export const apiJefe = axios.create({
  baseURL: 'http://localhost:3000/api/admin',
  withCredentials: true
});

export const roles = { JEFE: 'Jefe', DISPATCHER: 'Dispatcher', TECNICO: 'Técnico' };

export function mensajeApi(error: unknown, mensaje: string) {
  return axios.isAxiosError<{ mensaje: string }>(error) ? error.response?.data?.mensaje ?? mensaje : mensaje;
}
