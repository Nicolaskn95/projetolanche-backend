/** Variáveis que a regra de produção inspeciona (RNF08). */
export interface VariaveisDeProducao {
  readonly NODE_ENV: 'development' | 'test' | 'production';
  readonly COOKIE_SEGURO: boolean;
  readonly URL_FRONTEND: string;
  readonly URL_API_PUBLICA: string;
  readonly ALERTA_EMAIL_DESTINO: string | null;
}

export interface ProblemaDeProducao {
  readonly variavel:
    | 'COOKIE_SEGURO'
    | 'URL_FRONTEND'
    | 'URL_API_PUBLICA'
    | 'ALERTA_EMAIL_DESTINO';
  readonly mensagem: string;
}

/**
 * Em produção, recusa cookie sem o atributo Secure e endereços sem HTTPS (RNF08). Em
 * desenvolvimento e teste não há problema algum.
 */
export function problemasDeProducao(
  variaveis: VariaveisDeProducao,
): ProblemaDeProducao[] {
  if (variaveis.NODE_ENV !== 'production') return [];
  const problemas: ProblemaDeProducao[] = [];
  if (!variaveis.COOKIE_SEGURO) {
    problemas.push({
      variavel: 'COOKIE_SEGURO',
      mensagem: 'Em produção use true.',
    });
  }
  if (!variaveis.URL_FRONTEND.startsWith('https://')) {
    problemas.push({
      variavel: 'URL_FRONTEND',
      mensagem: 'Em produção use um endereço https://.',
    });
  }
  if (!variaveis.URL_API_PUBLICA.startsWith('https://')) {
    problemas.push({
      variavel: 'URL_API_PUBLICA',
      mensagem: 'Em produção use um endereço https://.',
    });
  }
  if (variaveis.ALERTA_EMAIL_DESTINO === null) {
    problemas.push({
      variavel: 'ALERTA_EMAIL_DESTINO',
      mensagem: 'Em produção informe o e-mail que recebe os alertas.',
    });
  }
  return problemas;
}
