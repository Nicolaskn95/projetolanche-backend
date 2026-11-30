import { executarComandoLimparImagensOrfas } from '../../../../src/compartilhado/imagens/comando-limpar-imagens-orfas';
import type { LimparImagensOrfas } from '../../../../src/compartilhado/imagens/limpar-imagens-orfas';

const LOJA = 'aaaaaaaaaaaaaaaaaaaaaaaa';

function casoComResultado(
  chamadas: boolean[],
): Pick<LimparImagensOrfas, 'executar'> {
  return {
    executar: (executar: boolean) => {
      chamadas.push(executar);
      return Promise.resolve({
        lojasComObjetos: 1,
        orfasPorLoja: new Map([[LOJA, 2]]),
        removidas: executar ? 2 : 0,
      });
    },
  };
}

describe('comando limpar-imagens-orfas', () => {
  it('sem --executar, informa as quantidades e não remove', async () => {
    const chamadas: boolean[] = [];
    const saida: string[] = [];

    const codigo = await executarComandoLimparImagensOrfas(
      [],
      casoComResultado(chamadas),
      (t) => saida.push(t),
    );

    expect(codigo).toBe(0);
    expect(chamadas).toEqual([false]);
    expect(saida).toEqual([
      `${LOJA}: 2 imagem(ns) órfã(s)`,
      '1 de 1 loja(s) com imagens órfãs; nada removido (use --executar para remover)',
    ]);
  });

  it('com --executar, informa as removidas', async () => {
    const chamadas: boolean[] = [];
    const saida: string[] = [];

    await executarComandoLimparImagensOrfas(
      ['--executar'],
      casoComResultado(chamadas),
      (t) => saida.push(t),
    );

    expect(chamadas).toEqual([true]);
    expect(saida[1]).toBe('1 de 1 loja(s) com imagens órfãs; 2 removida(s)');
  });

  it('bucket ou banco fora do ar: código 1 e mensagem sem detalhes', async () => {
    const saida: string[] = [];
    const caso: Pick<LimparImagensOrfas, 'executar'> = {
      executar: () => Promise.reject(new Error('segredo-na-mensagem')),
    };

    const codigo = await executarComandoLimparImagensOrfas([], caso, (t) =>
      saida.push(t),
    );

    expect(codigo).toBe(1);
    expect(saida.join()).not.toContain('segredo');
  });
});
