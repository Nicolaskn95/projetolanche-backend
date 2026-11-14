const CABECALHO_BEARER = /^Bearer (\S+)$/;

/** Token do cabeçalho `Authorization: Bearer <token>`, ou null em qualquer outro formato. */
export function extrairTokenBearer(cabecalho = ''): string | null {
  const encontrado = CABECALHO_BEARER.exec(cabecalho);
  return encontrado === null ? null : encontrado[1];
}
