/**
 * Error controlado para respuestas HTTP de la API.
 * El manejador global de errores lo convierte al formato { error: { codigo, mensaje } }.
 */
export class ErrorHttp extends Error {
  constructor(estado, codigo, mensaje) {
    super(mensaje);
    this.name = 'ErrorHttp';
    this.estado = estado;
    this.codigo = codigo;
    this.mensaje = mensaje;
  }
}
