import type { LimparImagensOrfas } from './limpar-imagens-orfas';

/**
 * Comando `npm run limpar-imagens-orfas` (RNF17, seção 11.50): devolve o código de saída. Escreve
 * só quantidades e `tenantId`, nunca nome de arquivo (RNF13). Falha de bucket ou banco: código 1.
 */
export async function executarComandoLimparImagensOrfas(
  argumentos: readonly string[],
  caso: Pick<LimparImagensOrfas, 'executar'>,
  escrever: (texto: string) => void,
): Promise<number> {
  const executar = argumentos.includes('--executar');
  try {
    const resultado = await caso.executar(executar);
    for (const [tenantId, quantidade] of resultado.orfasPorLoja) {
      escrever(`${tenantId}: ${quantidade} imagem(ns) órfã(s)`);
    }
    const lojas = `${resultado.orfasPorLoja.size} de ${resultado.lojasComObjetos} loja(s) com imagens órfãs`;
    escrever(
      executar
        ? `${lojas}; ${resultado.removidas} removida(s)`
        : `${lojas}; nada removido (use --executar para remover)`,
    );
    return 0;
  } catch {
    escrever('Falha ao limpar imagens órfãs. Verifique o bucket e o banco.');
    return 1;
  }
}
