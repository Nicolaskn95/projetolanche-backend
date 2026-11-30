export interface RespostaApi {
  status: number;
  corpo: unknown;
  /** Duracao da requisicao, em ms. */
  ms: number;
  /** Instante (performance.now) em que a resposta chegou. */
  chegouEm: number;
}

export interface OpcoesChamada {
  corpo?: unknown;
  token?: string;
  /** Vira o X-Forwarded-For: um valor por cliente simulado (seção 11.49). */
  ip?: string;
}

export type Chamar = (
  metodo: string,
  caminho: string,
  opcoes?: OpcoesChamada,
) => Promise<RespostaApi>;

export function criarChamar(
  urlApi: string,
  buscar: typeof fetch = fetch,
): Chamar {
  return async (metodo, caminho, opcoes = {}) => {
    const cabecalhos: Record<string, string> = {
      'content-type': 'application/json',
    };
    if (opcoes.token) cabecalhos.authorization = `Bearer ${opcoes.token}`;
    if (opcoes.ip) cabecalhos['x-forwarded-for'] = opcoes.ip;
    const inicio = performance.now();
    const resposta = await buscar(`${urlApi}${caminho}`, {
      method: metodo,
      headers: cabecalhos,
      body:
        opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
    });
    const texto = await resposta.text();
    const fim = performance.now();
    let corpo: unknown = null;
    try {
      corpo = texto === '' ? null : JSON.parse(texto);
    } catch {
      corpo = texto;
    }
    return { status: resposta.status, corpo, ms: fim - inicio, chegouEm: fim };
  };
}
