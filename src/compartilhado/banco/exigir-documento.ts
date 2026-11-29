/** Devolve o documento lido; se ele não existe, lança o erro com a mensagem (leitura que deveria achar). */
export function exigirDocumento<D>(documento: D | null, mensagem: string): D {
  if (documento === null) throw new Error(mensagem);
  return documento;
}
