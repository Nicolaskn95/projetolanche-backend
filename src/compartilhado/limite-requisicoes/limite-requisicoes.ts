import {
  rotaCalcularEntregaRaio,
  rotaLocalizarEnderecoEntrega,
  rotaObterEnderecoPorLocalizacao,
  type DefinicaoRota,
} from '../../contratos';
import { fabricaErro } from '../erros/erro-aplicacao';

/**
 * Único lugar do limite de requisições por IP (RNF08). Os requisitos não trazem números; o
 * padrão é a suposição da seção 12.1 do ARQUITETURA.md: 10 por minuto, por IP, em cada rota.
 */
export const LIMITE_REQUISICOES = { maximo: 10, janelaSegundos: 60 } as const;

/**
 * Rotas de mapa do cliente (S6-8): 30 por minuto por IP, cada uma. O mapa é usado várias vezes por pedido (pino
 * arrastado, nova localização), e o limite protege a cota do provedor de todas as lojas.
 */
const MAXIMO_ROTAS_DE_MAPA = 30;
const MAXIMO_POR_ROTA = new Map<DefinicaoRota, number>([
  [rotaLocalizarEnderecoEntrega, MAXIMO_ROTAS_DE_MAPA],
  [rotaObterEnderecoPorLocalizacao, MAXIMO_ROTAS_DE_MAPA],
  [rotaCalcularEntregaRaio, MAXIMO_ROTAS_DE_MAPA],
]);

/** Máximo de requisições por janela da rota: o próprio da rota ou o padrão. */
export function maximoDaRota(definicao: DefinicaoRota): number {
  const proprio = MAXIMO_POR_ROTA.get(definicao);
  return proprio === undefined ? LIMITE_REQUISICOES.maximo : proprio;
}

/** Começo das chaves dos contadores no Redis. */
export const PREFIXO_CHAVE_LIMITE = 'limite-requisicoes';

/** Só é limitada a rota cujo contrato prevê o erro LIMITE_REQUISICOES. */
export function rotaTemLimite(definicao: DefinicaoRota): boolean {
  return definicao.erros.includes('LIMITE_REQUISICOES');
}

/** Um contador por rota e por IP: o limite de uma rota não consome o de outra. */
export function chaveContador(definicao: DefinicaoRota, ip: string): string {
  return `${PREFIXO_CHAVE_LIMITE}:${definicao.metodo} ${definicao.caminho}:${ip}`;
}

export const limiteExcedido = fabricaErro(
  'LIMITE_REQUISICOES',
  'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.',
);

/** O contador não respondeu (Redis fora do ar ou lento). */
export const CONTAGEM_INDISPONIVEL = null;

/**
 * Recusa a requisição que passou do máximo da janela. Sem contagem, deixa passar (falha aberta,
 * ARQUITETURA.md seção 5.2): o argon2id já encarece cada tentativa, e recusar tudo derrubaria o
 * login de todas as lojas enquanto o Redis estiver fora.
 */
export function conferirContagem(
  contagem: number | typeof CONTAGEM_INDISPONIVEL,
  maximo: number = LIMITE_REQUISICOES.maximo,
): void {
  if (contagem !== CONTAGEM_INDISPONIVEL && contagem > maximo)
    throw limiteExcedido();
}
