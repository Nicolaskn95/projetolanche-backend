/**
 * O Socket.io só atende a página do front-end (RNF08), como o CORS das rotas. O navegador manda
 * Origin em toda conexão vinda de outra origem; sem Origin não há página de terceiros por trás
 * (a requisição de mesma origem, atrás do mesmo proxy, pode vir sem ele), e a credencial do `auth`
 * continua obrigatória.
 */
export function origemPermitida(
  origem: string | undefined,
  urlFrontend: string,
): boolean {
  return origem === undefined || origem === urlFrontend;
}
