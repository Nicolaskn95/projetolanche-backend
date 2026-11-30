import type { Relogio } from '../tempo/relogio.porta';
import type { ArmazenamentoImagens } from './armazenamento-imagens.porta';
import { encontrarOrfas } from './imagens-orfas';
import type { ReferenciasImagens } from './referencias-imagens.porta';

export interface ResultadoLimpeza {
  readonly lojasComObjetos: number;
  /** Quantas órfãs há em cada loja (nunca o nome do arquivo, RNF13). */
  readonly orfasPorLoja: ReadonlyMap<string, number>;
  readonly removidas: number;
}

/** As quatro portas da limpeza, em um objeto só (um construtor de injeção a menos para o dryer). */
export interface PortasLimpezaImagens {
  readonly armazenamento: ArmazenamentoImagens;
  readonly referenciasLojas: ReferenciasImagens;
  readonly referenciasProdutos: ReferenciasImagens;
  readonly relogio: Relogio;
}

/**
 * Limpeza de imagens órfãs (RNF17, seção 11.50). Lê o bucket e as referências inteiros antes de
 * remover qualquer coisa: falha de leitura não remove nada. Sem `executar`, só conta.
 */
export class LimparImagensOrfas {
  constructor(private readonly portas: PortasLimpezaImagens) {}

  async executar(executar: boolean): Promise<ResultadoLimpeza> {
    const { armazenamento, referenciasLojas, referenciasProdutos, relogio } =
      this.portas;
    const objetos = await armazenamento.listar();
    const referencias = [
      ...(await referenciasLojas.listarDeTodasAsLojas()),
      ...(await referenciasProdutos.listarDeTodasAsLojas()),
    ];
    const { lojasComObjetos, orfas } = encontrarOrfas(
      objetos,
      referencias,
      relogio.agora(),
    );
    if (executar) {
      for (const { chave } of orfas) await armazenamento.remover(chave);
    }
    return {
      lojasComObjetos,
      orfasPorLoja: new Map(
        [...new Set(orfas.map(({ tenantId }) => tenantId))].map((loja) => [
          loja,
          orfas.filter(({ tenantId }) => tenantId === loja).length,
        ]),
      ),
      removidas: executar ? orfas.length : 0,
    };
  }
}
