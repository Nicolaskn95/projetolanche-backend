import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import { Types, type Model } from 'mongoose';

import type { EnderecoLoja } from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  REPOSITORIO_LOJAS,
  type RepositorioLojas,
} from '../../../../../../src/modulos/lojas/aplicacao/portas/repositorio-lojas.porta';
import type { ConexaoPix } from '../../../../../../src/modulos/lojas/dominio/conexao-pix';
import { novaLoja } from '../../../../../../src/modulos/lojas/dominio/loja';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { LojasModule } from '../../../../../../src/modulos/lojas/lojas.module';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

describe('RepositorioLojasMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioLojas;
  let modelo: Model<DocumentoLoja>;

  beforeAll(async () => {
    modulo = await compilarComBanco(LojasModule);
    repositorio = modulo.get(REPOSITORIO_LOJAS, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_LOJAS), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_LOJAS);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava a loja nova com os padrões dos campos das etapas seguintes e a lê de volta', async () => {
    const criada = await repositorio.inserir(
      novaLoja({ nome: 'Lanche do Zé', slug: 'lanche-do-ze' }),
    );

    expect(await repositorio.buscarPorId(criada.id)).toEqual(criada);
    const gravada = await modelo.findById(criada.id).lean();
    expect(gravada).toMatchObject({
      nome: 'Lanche do Zé',
      slug: 'lanche-do-ze',
      situacao: 'teste',
      corPrincipal: '#C2410C',
      padraoFundo: 'nenhum',
      estiloCabecalho: 'toldo',
      capaChave: null,
      logoChave: null,
      telefone: null,
      endereco: null,
      pausada: false,
      pedidoMinimo: 0,
      tempoEstimadoEntregaMinutos: null,
      tempoEstimadoRetiradaMinutos: null,
      provedorPix: null,
      whatsapp: { instancia: null, situacao: 'desconectado', numero: null },
      motivoBloqueio: null,
      horarios: novaLoja({ nome: 'x', slug: 'x' }).horarios,
    });
    expect(gravada?.criadoEm).toBeInstanceOf(Date);
    expect(gravada?.whatsapp.atualizadoEm).toBeInstanceOf(Date);
  });

  it('RF29, RNF08: lê a conexão com o provedor PIX com as datas e os tokens como gravados (cifrados)', async () => {
    const criada = await repositorio.inserir(
      novaLoja({ nome: 'Lanche PIX', slug: 'lanche-pix' }),
    );
    const conexao = {
      provedor: 'mercado_pago',
      idConta: '998877',
      tokenAcessoCifrado: 'v1.a.b.c',
      tokenRenovacaoCifrado: 'v1.d.e.f',
      expiraEm: new Date('2027-05-20T00:00:00.000Z'),
      conectadoEm: new Date('2026-11-21T00:00:00.000Z'),
      credenciaisRecusadasEm: null,
    } as const;
    await modelo.updateOne(
      { _id: criada.id },
      { $set: { provedorPix: conexao } },
    );

    expect((await repositorio.buscarPorId(criada.id))?.provedorPix).toEqual(
      conexao,
    );
  });

  it('lê a loja gravada antes da etapa 2, sem pausa, pedido mínimo nem tempos no documento, com os padrões', async () => {
    const criada = await repositorio.inserir(
      novaLoja({ nome: 'Lanche antigo', slug: 'lanche-antigo' }),
    );
    await modelo.collection.updateOne(
      { _id: new Types.ObjectId(criada.id) },
      {
        $unset: {
          pausada: '',
          pedidoMinimo: '',
          tempoEstimadoEntregaMinutos: '',
          tempoEstimadoRetiradaMinutos: '',
        },
      },
    );
    expect(
      await modelo.collection.findOne({ slug: 'lanche-antigo' }),
    ).not.toHaveProperty('pausada');

    expect(await repositorio.buscarPorId(criada.id)).toEqual(criada);
  });

  it('grava e lê de volta a pausa e as regras de pedido', async () => {
    const criada = await repositorio.inserir(
      novaLoja({ nome: 'Lanche do Zé', slug: 'lanche-do-ze' }),
    );
    const regras = {
      pausada: true,
      pedidoMinimo: 2500,
      tempoEstimadoEntregaMinutos: 45,
      tempoEstimadoRetiradaMinutos: 20,
    };

    expect(await repositorio.atualizar(criada.id, regras)).toEqual({
      ...criada,
      ...regras,
    });
    expect(await modelo.findById(criada.id).lean()).toMatchObject(regras);
    expect(
      await repositorio.atualizar(criada.id, {
        pausada: false,
        tempoEstimadoEntregaMinutos: null,
      }),
    ).toEqual({
      ...criada,
      ...regras,
      pausada: false,
      tempoEstimadoEntregaMinutos: null,
    });
  });

  it('responde SLUG_INDISPONIVEL quando o slug já é de outra loja', async () => {
    await repositorio.inserir(novaLoja({ nome: 'Primeira', slug: 'ze' }));

    await expect(
      repositorio.inserir(novaLoja({ nome: 'Segunda', slug: 'ze' })),
    ).rejects.toMatchObject({ codigo: 'SLUG_INDISPONIVEL' });
    expect(await modelo.countDocuments()).toBe(1);
  });

  it('isolamento (RNF14): o tenantId de uma loja nunca lê a outra', async () => {
    const primeira = await repositorio.inserir(
      novaLoja({ nome: 'Primeira', slug: 'primeira' }),
    );
    const segunda = await repositorio.inserir(
      novaLoja({ nome: 'Segunda', slug: 'segunda' }),
    );

    expect((await repositorio.buscarPorId(primeira.id))?.nome).toBe('Primeira');
    expect((await repositorio.buscarPorId(segunda.id))?.nome).toBe('Segunda');
    expect(
      await repositorio.buscarPorId(tenantIdDe('ffffffffffffffffffffffff')),
    ).toBeNull();
  });

  it('busca pelo slug só a loja daquele slug, e null para slug sem loja', async () => {
    const primeira = await repositorio.inserir(
      novaLoja({ nome: 'Primeira', slug: 'primeira' }),
    );
    const segunda = await repositorio.inserir(
      novaLoja({ nome: 'Segunda', slug: 'segunda' }),
    );

    expect(await repositorio.buscarPorSlug('primeira')).toEqual(primeira);
    expect(await repositorio.buscarPorSlug('segunda')).toEqual(segunda);
    expect(await repositorio.buscarPorSlug('terceira')).toBeNull();
  });

  const ENDERECO: EnderecoLoja = {
    cep: '01310100',
    logradouro: 'Avenida Paulista',
    numero: '1000',
    complemento: 'Loja 2',
    bairro: 'Bela Vista',
    cidade: 'São Paulo',
    uf: 'SP',
  };

  it('atualiza só os campos informados e devolve a loja atualizada', async () => {
    const criada = await repositorio.inserir(
      novaLoja({ nome: 'Lanche do Zé', slug: 'lanche-do-ze' }),
    );
    const horarios = {
      ...criada.horarios,
      sexta: [{ abertura: '18:00', fechamento: '02:00' }],
    };

    const atualizada = await repositorio.atualizar(criada.id, {
      nome: 'Lanche do Zé 2',
      telefone: '11987654321',
      endereco: ENDERECO,
      horarios,
      corPrincipal: '#1D4ED8',
    });

    const esperada = {
      ...criada,
      nome: 'Lanche do Zé 2',
      telefone: '11987654321',
      endereco: ENDERECO,
      horarios,
      corPrincipal: '#1D4ED8',
    };
    expect(atualizada).toEqual(esperada);
    expect(await repositorio.buscarPorId(criada.id)).toEqual(esperada);
    expect(await modelo.findById(criada.id).lean()).toMatchObject({
      slug: 'lanche-do-ze',
      situacao: 'teste',
      endereco: ENDERECO,
    });

    expect(
      await repositorio.atualizar(criada.id, { corPrincipal: '#000000' }),
    ).toEqual({ ...esperada, corPrincipal: '#000000' });
  });

  it('grava o complemento nulo do endereço como null', async () => {
    const criada = await repositorio.inserir(
      novaLoja({ nome: 'Lanche do Zé', slug: 'lanche-do-ze' }),
    );

    const atualizada = await repositorio.atualizar(criada.id, {
      endereco: { ...ENDERECO, complemento: null },
    });

    expect(atualizada?.endereco).toEqual({ ...ENDERECO, complemento: null });
  });

  it('isolamento (RNF14): atualizar com o tenantId de outra loja não altera nada e devolve null', async () => {
    const primeira = await repositorio.inserir(
      novaLoja({ nome: 'Primeira', slug: 'primeira' }),
    );
    const segunda = await repositorio.inserir(
      novaLoja({ nome: 'Segunda', slug: 'segunda' }),
    );

    await repositorio.atualizar(segunda.id, { nome: 'Segunda alterada' });
    expect(await repositorio.buscarPorId(primeira.id)).toEqual(primeira);

    expect(
      await repositorio.atualizar(tenantIdDe('ffffffffffffffffffffffff'), {
        nome: 'Ninguém',
      }),
    ).toBeNull();
    expect(await modelo.countDocuments()).toBe(2);
    expect(await modelo.countDocuments({ nome: 'Ninguém' })).toBe(0);
  });

  it('substitui a chave do logo e devolve a loja como estava antes', async () => {
    const criada = await repositorio.inserir(
      novaLoja({ nome: 'Lanche do Zé', slug: 'lanche-do-ze' }),
    );
    const chave = `${criada.id}/logo/a.webp`;

    expect(await repositorio.substituirLogo(criada.id, chave)).toEqual(criada);
    expect(
      await repositorio.substituirLogo(criada.id, `${criada.id}/logo/b.webp`),
    ).toEqual({ ...criada, logoChave: chave });
    expect(await repositorio.substituirLogo(criada.id, null)).toMatchObject({
      logoChave: `${criada.id}/logo/b.webp`,
    });
    expect(await repositorio.buscarPorId(criada.id)).toEqual(criada);
    expect((await modelo.findById(criada.id).lean())?.logoChave).toBeNull();

    const capa = `${criada.id}/capa/a.webp`;
    expect(await repositorio.substituirCapa(criada.id, capa)).toEqual(criada);
    expect(await repositorio.buscarPorId(criada.id)).toMatchObject({
      capaChave: capa,
    });
  });

  it('isolamento (RNF14): substituir o logo com o tenantId de outra loja não altera nada e devolve null', async () => {
    const primeira = await repositorio.inserir(
      novaLoja({ nome: 'Primeira', slug: 'primeira' }),
    );
    const segunda = await repositorio.inserir(
      novaLoja({ nome: 'Segunda', slug: 'segunda' }),
    );

    await repositorio.substituirLogo(segunda.id, `${segunda.id}/logo/a.webp`);
    expect(await repositorio.buscarPorId(primeira.id)).toEqual(primeira);

    expect(
      await repositorio.substituirLogo(
        tenantIdDe('ffffffffffffffffffffffff'),
        'x/logo/a.webp',
      ),
    ).toBeNull();
    expect(await modelo.countDocuments()).toBe(2);
    expect(await modelo.countDocuments({ logoChave: 'x/logo/a.webp' })).toBe(0);
  });

  describe('conexão com o provedor PIX (porta ConexaoPixLoja, RF29)', () => {
    const CONEXAO: ConexaoPix = {
      provedor: 'mercado_pago',
      idConta: '123',
      tokenAcessoCifrado: 'v1.acesso.1',
      tokenRenovacaoCifrado: 'v1.renovacao.1',
      expiraEm: new Date('2027-05-20T00:00:00.000Z'),
      conectadoEm: new Date('2026-11-14T00:00:00.000Z'),
      credenciaisRecusadasEm: null,
    };
    const NOVAS = {
      tokenAcessoCifrado: 'v1.acesso.2',
      tokenRenovacaoCifrado: 'v1.renovacao.2',
      expiraEm: new Date('2027-11-20T00:00:00.000Z'),
    };

    async function duasLojas() {
      const ana = await repositorio.inserir(
        novaLoja({ nome: 'Ana', slug: 'ana' }),
      );
      const beto = await repositorio.inserir(
        novaLoja({ nome: 'Beto', slug: 'beto' }),
      );
      return { ana: ana.id, beto: beto.id };
    }

    it('salva a conexão e a devolve igual; salvar de novo substitui a anterior', async () => {
      const { ana } = await duasLojas();
      expect(await repositorio.obter(ana)).toBeNull();

      await repositorio.salvar(ana, CONEXAO);
      expect(await repositorio.obter(ana)).toEqual(CONEXAO);

      await repositorio.salvar(ana, { ...CONEXAO, idConta: '456' });
      expect(await repositorio.obter(ana)).toEqual({
        ...CONEXAO,
        idConta: '456',
      });
    });

    it('marca as credenciais recusadas só quando há conexão', async () => {
      const { ana, beto } = await duasLojas();
      const instante = new Date('2026-11-21T12:00:00.000Z');
      await repositorio.salvar(ana, CONEXAO);

      await repositorio.marcarCredenciaisRecusadas(ana, instante);
      await repositorio.marcarCredenciaisRecusadas(beto, instante);

      expect(await repositorio.obter(ana)).toEqual({
        ...CONEXAO,
        credenciaisRecusadasEm: instante,
      });
      expect(await repositorio.obter(beto)).toBeNull();
    });

    it('troca as credenciais só se o token de renovação gravado é o esperado', async () => {
      const { ana } = await duasLojas();
      await repositorio.salvar(ana, CONEXAO);

      expect(
        await repositorio.trocarCredenciais(ana, 'v1.outro.9', NOVAS),
      ).toBe(false);
      expect(await repositorio.obter(ana)).toEqual(CONEXAO);

      expect(
        await repositorio.trocarCredenciais(
          ana,
          CONEXAO.tokenRenovacaoCifrado,
          NOVAS,
        ),
      ).toBe(true);
      expect(await repositorio.obter(ana)).toEqual({ ...CONEXAO, ...NOVAS });
      expect(
        await repositorio.trocarCredenciais(
          ana,
          CONEXAO.tokenRenovacaoCifrado,
          NOVAS,
        ),
      ).toBe(false);
    });

    it('isolamento (RNF14): salvar, marcar e trocar com o tenantId de uma loja não mexem na outra', async () => {
      const { ana, beto } = await duasLojas();
      await repositorio.salvar(ana, CONEXAO);

      await repositorio.marcarCredenciaisRecusadas(beto, new Date());
      expect(
        await repositorio.trocarCredenciais(
          beto,
          CONEXAO.tokenRenovacaoCifrado,
          NOVAS,
        ),
      ).toBe(false);
      await repositorio.salvar(beto, { ...CONEXAO, idConta: '999' });

      expect(await repositorio.obter(ana)).toEqual(CONEXAO);
      expect((await repositorio.obter(beto))?.idConta).toBe('999');
      expect(
        await repositorio.obter(tenantIdDe('ffffffffffffffffffffffff')),
      ).toBeNull();
    });

    it('seção 11.15: reservar para o pedido soma 1 em pedidosGravados só com a mesma conta no mesmo provedor (S5-2)', async () => {
      const { ana } = await duasLojas();
      const contagem = async () =>
        (await modelo.findById(ana).lean())?.provedorPix as
          (ConexaoPix & { pedidosGravados?: number }) | null;
      expect(
        await repositorio.reservarParaPedido(ana, 'mercado_pago', '123'),
      ).toBe(false);
      await repositorio.salvar(ana, CONEXAO);
      expect((await contagem())?.pedidosGravados).toBeUndefined();

      expect(
        await repositorio.reservarParaPedido(ana, 'mercado_pago', '123'),
      ).toBe(true);
      expect(
        await repositorio.reservarParaPedido(ana, 'mercado_pago', '123'),
      ).toBe(true);
      expect(
        await repositorio.reservarParaPedido(ana, 'mercado_pago', '456'),
      ).toBe(false);
      expect(await repositorio.reservarParaPedido(ana, 'pagbank', '123')).toBe(
        false,
      );

      expect((await contagem())?.pedidosGravados).toBe(2);
    });

    it('E3-6 (b): remover grava provedorPix null, sem token sobrando, e não mexe em outra loja (RNF14)', async () => {
      const { ana, beto } = await duasLojas();
      await repositorio.salvar(ana, CONEXAO);
      await repositorio.salvar(beto, CONEXAO);
      await repositorio.reservarParaPedido(ana, 'mercado_pago', '123');

      await repositorio.remover(ana);
      await repositorio.remover(ana);

      expect((await modelo.findById(ana).lean())?.provedorPix).toBeNull();
      expect(await repositorio.obter(ana)).toBeNull();
      expect(await repositorio.obter(beto)).toEqual(CONEXAO);
      expect(
        await repositorio.reservarParaPedido(ana, 'mercado_pago', '123'),
      ).toBe(false);
    });

    it('isolamento (RNF14): reservar com o tenantId de outra loja não mexe na conexão dela', async () => {
      const { ana, beto } = await duasLojas();
      await repositorio.salvar(ana, CONEXAO);

      expect(
        await repositorio.reservarParaPedido(beto, 'mercado_pago', '123'),
      ).toBe(false);
      expect(
        (await modelo.findById(ana).lean())?.provedorPix,
      ).not.toHaveProperty('pedidosGravados');
    });
  });
});
