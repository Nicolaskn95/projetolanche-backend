/** Campo booleano que pode faltar nos documentos antigos: falta vale falso. */
export function campoLigado(valor: boolean | undefined): boolean {
  return valor === true;
}
