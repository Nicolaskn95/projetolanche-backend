/**
 * Leitura e recusas do script de carga (B62, RNF11): os numeros de telefone vem so do ambiente, nunca de arquivo
 * ou do codigo, e o script nunca roda contra o dominio de producao.
 */
export interface ConfiguracaoCarga {
  urlApi: string;
  telefones: string[];
  /** Redis do ambiente medido, para conexoes, memoria e fila; `null` = nao medir. */
  urlRedis: string | null;
  /** Ritmo e duracao (RNF11: 50 por minuto, 10 min, algumas lojas). */
  pedidosPorMinuto: number;
  minutos: number;
  quantidadeLojas: number;
}

export type ResultadoConfiguracao =
  { ok: true; configuracao: ConfiguracaoCarga } | { ok: false; motivo: string };

type Ambiente = Record<string, string | undefined>;

const lista = (valor: string | undefined): string[] =>
  (valor ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');

const recusa = (motivo: string): ResultadoConfiguracao => ({
  ok: false,
  motivo,
});

function pertenceAoDominio(host: string, dominio: string): boolean {
  const d = dominio.toLowerCase();
  return host === d || host.endsWith(`.${d}`);
}

function lerHost(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function lerNumero(valor: string | undefined, padrao: number): number {
  const n = valor === undefined || valor.trim() === '' ? padrao : Number(valor);
  return Number.isFinite(n) && n > 0 ? n : Number.NaN;
}

export function lerConfiguracaoCarga(
  ambiente: Ambiente,
): ResultadoConfiguracao {
  const url = (ambiente.URL_AMBIENTE_MEDICAO ?? '').trim();
  if (url === '')
    return recusa('Defina URL_AMBIENTE_MEDICAO (endereco da API medida).');
  const telefones = lista(ambiente.TELEFONES_TESTE_CARGA);
  if (telefones.length === 0) {
    return recusa(
      'Defina TELEFONES_TESTE_CARGA com os numeros fornecidos pelo dono, separados por virgula.',
    );
  }
  if (telefones.some((t) => !/^\d{10,11}$/.test(t))) {
    return recusa(
      'Telefone invalido em TELEFONES_TESTE_CARGA (so digitos, DDD e numero).',
    );
  }
  const producao = lista(ambiente.DOMINIOS_PRODUCAO);
  if (producao.length === 0)
    return recusa(
      'Defina DOMINIOS_PRODUCAO (dominios de producao, separados por virgula).',
    );
  const host = lerHost(url);
  if (host === null)
    return recusa('URL_AMBIENTE_MEDICAO nao e um endereco valido.');
  if (producao.some((dominio) => pertenceAoDominio(host, dominio))) {
    return recusa(
      'URL_AMBIENTE_MEDICAO aponta para o dominio de producao; a medicao so roda no ambiente de medicao.',
    );
  }
  const pedidosPorMinuto = lerNumero(ambiente.CARGA_PEDIDOS_POR_MINUTO, 50);
  const minutos = lerNumero(ambiente.CARGA_MINUTOS, 10);
  const quantidadeLojas = lerNumero(ambiente.CARGA_LOJAS, 3);
  if ([pedidosPorMinuto, minutos, quantidadeLojas].some(Number.isNaN)) {
    return recusa(
      'CARGA_PEDIDOS_POR_MINUTO, CARGA_MINUTOS e CARGA_LOJAS, se definidas, devem ser numeros positivos.',
    );
  }
  return {
    ok: true,
    configuracao: {
      urlApi: url.replace(/\/+$/, ''),
      telefones,
      urlRedis: (ambiente.REDIS_URL_MEDICAO ?? '').trim() || null,
      pedidosPorMinuto,
      minutos,
      quantidadeLojas: Math.floor(quantidadeLojas),
    },
  };
}
