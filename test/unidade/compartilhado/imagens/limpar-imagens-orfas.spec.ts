import { LimparImagensOrfas } from '../../../../src/compartilhado/imagens/limpar-imagens-orfas';
import type {
  ReferenciaImagem,
  ReferenciasImagens,
} from '../../../../src/compartilhado/imagens/referencias-imagens.porta';
import { tenantIdDe } from '../../../../src/compartilhado/tenant/tenant-id';
import { ArmazenamentoImagensMemoria } from '../../../apoio/armazenamento-imagens.memoria';
import { RelogioFixo } from '../../../apoio/relogio.fixo';

const LOJA_A = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const LOJA_B = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const HORA = 60 * 60 * 1000;

function referencias(...lista: ReferenciaImagem[]): ReferenciasImagens {
  return { listarDeTodasAsLojas: () => Promise.resolve(lista) };
}

describe('LimparImagensOrfas (RNF17)', () => {
  const relogio = new RelogioFixo();
  let armazenamento: ArmazenamentoImagensMemoria;

  function guardar(chave: string, horasAtras: number) {
    armazenamento.arquivos.set(chave, Buffer.from('x'));
    armazenamento.modificadoEm.set(
      chave,
      new Date(relogio.agora().getTime() - horasAtras * HORA),
    );
  }
  function limpeza(
    lojas: ReferenciasImagens = referencias(),
    produtos: ReferenciasImagens = referencias(),
  ) {
    return new LimparImagensOrfas({
      armazenamento,
      referenciasLojas: lojas,
      referenciasProdutos: produtos,
      relogio,
    });
  }

  beforeEach(() => {
    armazenamento = new ArmazenamentoImagensMemoria();
  });

  it('sem executar, só conta: nada é removido', async () => {
    guardar(`${LOJA_A}/logo/velha.webp`, 48);

    const resultado = await limpeza().executar(false);

    expect(resultado.orfasPorLoja).toEqual(new Map([[LOJA_A, 1]]));
    expect(resultado.removidas).toBe(0);
    expect(armazenamento.removidas).toEqual([]);
  });

  it('executando, remove só a órfã antiga; logo e foto referenciados e arquivo recente ficam', async () => {
    guardar(`${LOJA_A}/logo/em-uso.webp`, 48);
    guardar(`${LOJA_A}/produtos/em-uso.webp`, 48);
    guardar(`${LOJA_A}/produtos/orfa.webp`, 48);
    guardar(`${LOJA_A}/produtos/recente.webp`, 23);

    const resultado = await limpeza(
      referencias({ tenantId: LOJA_A, chave: `${LOJA_A}/logo/em-uso.webp` }),
      referencias({
        tenantId: LOJA_A,
        chave: `${LOJA_A}/produtos/em-uso.webp`,
      }),
    ).executar(true);

    expect(armazenamento.removidas).toEqual([`${LOJA_A}/produtos/orfa.webp`]);
    expect(resultado).toEqual({
      lojasComObjetos: 1,
      orfasPorLoja: new Map([[LOJA_A, 1]]),
      removidas: 1,
    });
  });

  it('arquivo com exatamente 24 h ainda não é órfão (mais de 24 h)', async () => {
    guardar(`${LOJA_A}/logo/limite.webp`, 24);

    await limpeza().executar(true);

    expect(armazenamento.removidas).toEqual([]);
  });

  it('chave que é só o prefixo da loja, sem arquivo, não é de loja', async () => {
    guardar(`${LOJA_A}`, 48);
    guardar(`${LOJA_A}/`, 48);

    const resultado = await limpeza().executar(true);

    expect(armazenamento.removidas).toEqual([]);
    expect(resultado.lojasComObjetos).toBe(0);
  });

  it('referência de outra loja não protege o arquivo', async () => {
    guardar(`${LOJA_A}/logo/x.webp`, 48);

    await limpeza(
      referencias({ tenantId: LOJA_B, chave: `${LOJA_A}/logo/x.webp` }),
    ).executar(true);

    expect(armazenamento.removidas).toEqual([`${LOJA_A}/logo/x.webp`]);
  });

  it('não toca em chave sem prefixo de loja', async () => {
    guardar('teste-integracao/x.webp', 48);
    guardar('solto.webp', 48);

    const resultado = await limpeza().executar(true);

    expect(armazenamento.removidas).toEqual([]);
    expect(resultado.lojasComObjetos).toBe(0);
  });

  it('conta as lojas com arquivos, mesmo as sem órfã', async () => {
    guardar(`${LOJA_A}/logo/a.webp`, 48);
    guardar(`${LOJA_B}/logo/b.webp`, 48);

    const resultado = await limpeza(
      referencias({ tenantId: LOJA_B, chave: `${LOJA_B}/logo/b.webp` }),
    ).executar(false);

    expect(resultado.lojasComObjetos).toBe(2);
    expect(resultado.orfasPorLoja).toEqual(new Map([[LOJA_A, 1]]));
  });

  it('se o banco falha, nada é removido', async () => {
    guardar(`${LOJA_A}/logo/velha.webp`, 48);
    const banco: ReferenciasImagens = {
      listarDeTodasAsLojas: () => Promise.reject(new Error('banco fora')),
    };

    await expect(limpeza(banco).executar(true)).rejects.toThrow('banco fora');
    expect(armazenamento.removidas).toEqual([]);
  });
});
