import type { ExclusaoRegistrada } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/reaplicar-exclusoes.caso-de-uso';
import { executarComandoReaplicarExclusoes } from '../../../../../../src/modulos/pedidos/infraestrutura/entrada/comando-reaplicar-exclusoes';

const ANA = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const CARLA = 'cccccccccccccccccccccccc';
const DAVI = 'dddddddddddddddddddddddd';

/** Caso falso: guarda o que recebeu e responde que anonimizou um a menos (um já estava excluído). */
function casoQueGuarda(recebidas: ExclusaoRegistrada[][]) {
  return {
    executar: (exclusoes: readonly ExclusaoRegistrada[]) => {
      recebidas.push([...exclusoes]);
      return Promise.resolve(Math.max(exclusoes.length - 1, 0));
    },
  };
}

async function rodar(
  argumentos: string[],
  conteudo: string | Error,
  recebidas: ExclusaoRegistrada[][] = [],
) {
  const saida: string[] = [];
  const lidos: string[] = [];
  const codigo = await executarComandoReaplicarExclusoes(
    argumentos,
    (caminho) => {
      lidos.push(caminho);
      return conteudo instanceof Error
        ? Promise.reject(conteudo)
        : Promise.resolve(conteudo);
    },
    casoQueGuarda(recebidas),
    (texto) => saida.push(texto),
  );
  return { codigo, saida, lidos };
}

describe('comando reaplicar-exclusoes (RNF09, G5)', () => {
  it('lê as linhas do log da exclusão e as do banco de origem, e ignora as outras', async () => {
    const recebidas: ExclusaoRegistrada[][] = [];
    const conteudo = [
      JSON.stringify({
        instante: '2026-11-30T10:00:00.000Z',
        nivel: 'info',
        contexto: 'ExcluirDadosCliente',
        mensagem: 'Dados do cliente excluídos.',
        tenantId: ANA,
        clienteId: CARLA,
      }),
      JSON.stringify({ tenantId: ANA, clienteId: DAVI }),
      JSON.stringify({
        mensagem: 'Outra coisa.',
        tenantId: ANA,
        clienteId: DAVI,
      }),
      JSON.stringify({ tenantId: ANA, clienteId: 'nao-e-id' }),
      JSON.stringify({ tenantId: ANA }),
      '[1]',
      'texto solto',
      '',
    ].join('\n');

    const { codigo, saida, lidos } = await rodar(
      ['exclusoes.jsonl'],
      conteudo,
      recebidas,
    );

    expect(codigo).toBe(0);
    expect(lidos).toEqual(['exclusoes.jsonl']);
    expect(recebidas).toEqual([
      [
        { tenantId: ANA, clienteId: CARLA },
        { tenantId: ANA, clienteId: DAVI },
      ],
    ]);
    expect(saida).toEqual([
      '2 exclusão(ões) lida(s), 5 linha(s) ignorada(s); 1 cliente(s) anonimizado(s) agora',
    ]);
  });

  it('sem o arquivo, explica o uso e não chama o caso', async () => {
    const recebidas: ExclusaoRegistrada[][] = [];
    const { codigo, saida } = await rodar([], '', recebidas);

    expect(codigo).toBe(2);
    expect(recebidas).toEqual([]);
    expect(saida).toEqual([
      'Uso: npm run reaplicar-exclusoes -- <arquivo com uma exclusão por linha>',
    ]);
  });

  it('arquivo ilegível ou banco fora: código 1, sem detalhe', async () => {
    const { codigo, saida } = await rodar(['x'], new Error('ENOENT x'));

    expect(codigo).toBe(1);
    expect(saida).toEqual([
      'Falha ao reaplicar as exclusões. Verifique o arquivo e o banco.',
    ]);
  });
});
