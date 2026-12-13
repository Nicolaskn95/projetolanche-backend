import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import { Types, type Model } from 'mongoose';

import {
  REPOSITORIO_LOJAS,
  type RepositorioLojas,
} from '../../../../../../src/modulos/lojas/aplicacao/portas/repositorio-lojas.porta';
import {
  CONEXAO_WHATSAPP_LOJA,
  type ConexaoWhatsappLoja,
} from '../../../../../../src/modulos/lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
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

const T0 = new Date('2026-11-22T10:00:00.000Z');
const T1 = new Date('2026-11-22T10:05:00.000Z');
const NOVA = {
  situacao: 'conectado',
  numero: '5511987654321',
  conectadoEm: T1,
  caiuEm: null,
} as const;

describe('ConexaoWhatsappLojaMongodb (MongoDB de teste; RF30, RNF14)', () => {
  let modulo: TestingModule;
  let conexao: ConexaoWhatsappLoja;
  let lojas: RepositorioLojas;
  let modelo: Model<DocumentoLoja>;

  const criar = (slug: string) =>
    lojas.inserir(novaLoja({ nome: slug, slug })).then((loja) => loja.id);

  beforeAll(async () => {
    modulo = await compilarComBanco(LojasModule);
    conexao = modulo.get(CONEXAO_WHATSAPP_LOJA, { strict: false });
    lojas = modulo.get(REPOSITORIO_LOJAS, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_LOJAS), { strict: false });
    await modelo.init();
  });
  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_LOJAS);
  });
  afterAll(async () => {
    await modulo.close();
  });

  it('loja nova: desconectado, com os campos novos nulos', async () => {
    const ana = await criar('ana');
    const obtida = await conexao.obter(ana);

    expect(obtida).toMatchObject({
      instancia: null,
      situacao: 'desconectado',
      numero: null,
      conectadoEm: null,
      caiuEm: null,
    });
    expect(obtida?.atualizadoEm).toBeInstanceOf(Date);
  });

  it('loja existente sem os campos novos responde igual, sem migração', async () => {
    const ana = await criar('ana');
    await modelo.collection.updateOne(
      { _id: new Types.ObjectId(ana) },
      {
        $set: {
          whatsapp: { instancia: null, situacao: 'desconectado', numero: null },
        },
      },
    );

    expect(await conexao.obter(ana)).toMatchObject({
      situacao: 'desconectado',
      conectadoEm: null,
      caiuEm: null,
      atualizadoEm: null,
    });
  });

  it('loja antiga sem o campo whatsapp no documento responde igual e aceita gravação', async () => {
    const ana = await criar('ana');
    await modelo.collection.updateOne(
      { _id: new Types.ObjectId(ana) },
      { $unset: { whatsapp: '' } },
    );

    expect(await conexao.obter(ana)).toEqual({
      instancia: null,
      situacao: 'desconectado',
      numero: null,
      conectadoEm: null,
      caiuEm: null,
      atualizadoEm: null,
    });
    expect((await lojas.buscarPorId(ana))?.whatsappConectado).toBe(false);
    expect(await conexao.gravarSituacao(ana, null, NOVA, T0)).toBe(true);
    expect((await conexao.obter(ana))?.situacao).toBe('conectado');
    expect((await lojas.buscarPorId(ana))?.whatsappConectado).toBe(true);
  });

  it('loja inexistente: null', async () => {
    const ana = await criar('ana');
    await modelo.deleteMany({});

    expect(await conexao.obter(ana)).toBeNull();
  });

  it('o hash gravado acha só a loja dele, e um novo hash invalida o anterior', async () => {
    const ana = await criar('ana');
    const beto = await criar('beto');
    await conexao.gravarInstancia(ana, `loja-${ana}`);
    await conexao.gravarToken(ana, 'hash-ana');
    await conexao.gravarToken(beto, 'hash-beto');

    expect(await conexao.buscarPorTokenWebhook('hash-ana')).toEqual({
      tenantId: ana,
      instancia: `loja-${ana}`,
    });
    expect(await conexao.buscarPorTokenWebhook('hash-beto')).toEqual({
      tenantId: beto,
      instancia: null,
    });
    await conexao.gravarToken(ana, 'hash-ana-2');
    expect(await conexao.buscarPorTokenWebhook('hash-ana')).toBeNull();
    expect(await conexao.buscarPorTokenWebhook('hash-desconhecido')).toBeNull();
  });

  it('lojas sem token convivem; o mesmo hash em duas lojas é recusado pelo índice único parcial', async () => {
    const ana = await criar('ana');
    const beto = await criar('beto');
    await criar('caio');

    await conexao.gravarToken(ana, 'repetido');

    await expect(conexao.gravarToken(beto, 'repetido')).rejects.toThrow();
  });

  it('gravar a instância ou o token de uma loja não toca em outra (RNF14)', async () => {
    const ana = await criar('ana');
    const beto = await criar('beto');
    const inicialAna = (await conexao.obter(ana))!;

    await conexao.gravarInstancia(ana, 'loja-ana');
    await conexao.gravarToken(ana, 'hash-ana');
    await conexao.gravarSituacao(ana, inicialAna.atualizadoEm, NOVA, T0);

    const obtidaBeto = await conexao.obter(beto);
    expect(obtidaBeto).toMatchObject({
      instancia: null,
      situacao: 'desconectado',
      numero: null,
      conectadoEm: null,
      caiuEm: null,
    });
    expect(obtidaBeto?.atualizadoEm).toBeInstanceOf(Date);
    expect(await conexao.buscarPorTokenWebhook('hash-ana')).toMatchObject({
      tenantId: ana,
    });
  });

  it('gravarSituacao é condicional ao atualizadoEm lido', async () => {
    const ana = await criar('ana');
    const inicial = (await conexao.obter(ana))!;

    expect(await conexao.gravarSituacao(ana, null, NOVA, T0)).toBe(false);
    expect(
      await conexao.gravarSituacao(ana, inicial.atualizadoEm, NOVA, T0),
    ).toBe(true);
    expect(await conexao.obter(ana)).toEqual({
      instancia: null,
      ...NOVA,
      atualizadoEm: T0,
    });

    const outra = { ...NOVA, situacao: 'desconectado' as const };
    expect(
      await conexao.gravarSituacao(ana, inicial.atualizadoEm, outra, T1),
    ).toBe(false);
    expect(await conexao.gravarSituacao(ana, T0, outra, T1)).toBe(true);
    expect((await conexao.obter(ana))?.situacao).toBe('desconectado');
  });

  it('gravarSituacao com o tenantId de outra loja não altera esta (RNF14)', async () => {
    const ana = await criar('ana');
    const beto = await criar('beto');
    const inicialBeto = (await conexao.obter(beto))!;

    await conexao.gravarSituacao(beto, inicialBeto.atualizadoEm, NOVA, T0);

    expect((await conexao.obter(ana))?.situacao).toBe('desconectado');
  });

  it('a varredura devolve só as lojas conectado ou conectando', async () => {
    const ana = await criar('ana');
    const beto = await criar('beto');
    await criar('caio');
    const inicialAna = (await conexao.obter(ana))!;
    const inicialBeto = (await conexao.obter(beto))!;
    await conexao.gravarSituacao(ana, inicialAna.atualizadoEm, NOVA, T0);
    await conexao.gravarSituacao(
      beto,
      inicialBeto.atualizadoEm,
      { ...NOVA, situacao: 'conectando' },
      T0,
    );

    expect([...(await conexao.listarParaVarredura())].sort()).toEqual(
      [ana, beto].sort(),
    );
  });
});
