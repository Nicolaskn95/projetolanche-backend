let contador = 0;

/** Identificador novo no formato do ObjectId em texto (24 caracteres hexadecimais). */
export function proximoId(): string {
  contador += 1;
  return contador.toString(16).padStart(24, '0');
}
