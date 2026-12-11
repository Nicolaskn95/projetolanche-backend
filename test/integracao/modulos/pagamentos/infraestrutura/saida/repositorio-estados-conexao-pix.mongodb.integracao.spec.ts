import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import { Types, type Model } from 'mongoose';

import { CriptografiaModule } from '../../../../../../src/compartilhado/criptografia/criptografia.module';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  REPOSITORIO_ESTADOS_CONEXAO_PIX,
  type RepositorioEstadosConexaoPix,
} from '../../../../../../src/modulos/pagamentos/aplicacao/portas/repositorio-estados-conexao-pix.porta';
import {
  MODELO_ESTADOS_CONEXAO_PIX,
  type DocumentoEstadoConexaoPix,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/estados-conexao-pix.esquema';
import { PagamentosModule } from '../../../../../../src/modulos/pagamentos/pagamentos.module';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const AGORA = new Date('2026-11-21T12:00:00.000Z');
const DEPOIS = new Date('2026-11-21T12:10:00.000Z');

describe('RepositorioEstadosConexaoPixMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioEstadosConexaoPix;
  let modelo: Model<DocumentoEstadoConexaoPix>;

  beforeAll(async () => {
    modulo = await compilarComBanco(CriptografiaModule, PagamentosModule);
    repositorio = modulo.get(REPOSITORIO_ESTADOS_CONEXAO_PIX, {
      strict: false,
    });
    modelo = modulo.get(getModelToken(MODELO_ESTADOS_CONEXAO_PIX), {
      strict: false,
    });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_ESTADOS_CONEXAO_PIX);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('RNF08: grava só o SHA-256 do estado, nunca o estado', async () => {
    await repositorio.criar(ANA, 'estado-secreto', 'mercado_pago', DEPOIS);

    const gravado = await modelo.findOne().lean();
    expect(gravado).toMatchObject({
      estadoHash: createHash('sha256').update('estado-secreto').digest('hex'),
      provedor: 'mercado_pago',
      expiraEm: DEPOIS,
    });
    expect(gravado?.tenantId.toString()).toBe(ANA);
    expect(JSON.stringify(gravado)).not.toContain('estado-secreto');
  });

  it('consome o estado da loja uma única vez e o apaga', async () => {
    await repositorio.criar(ANA, 'estado-1', 'mercado_pago', DEPOIS);

    expect(await repositorio.consumir(ANA, 'estado-1', AGORA)).toEqual({
      provedor: 'mercado_pago',
    });
    expect(await repositorio.consumir(ANA, 'estado-1', AGORA)).toBeNull();
    expect(await modelo.countDocuments()).toBe(0);
  });

  it('só um dos usos simultâneos do mesmo estado vale', async () => {
    await repositorio.criar(ANA, 'estado-1', 'mercado_pago', DEPOIS);

    const resultados = await Promise.all(
      [1, 2, 3, 4].map(() => repositorio.consumir(ANA, 'estado-1', AGORA)),
    );

    expect(resultados.filter((r) => r !== null)).toHaveLength(1);
  });

  it('isolamento (RNF14): o estado de uma loja não é consumido com o tenantId de outra, e continua valendo para a dona', async () => {
    await repositorio.criar(ANA, 'estado-1', 'mercado_pago', DEPOIS);

    expect(await repositorio.consumir(BETO, 'estado-1', AGORA)).toBeNull();
    expect(await modelo.countDocuments()).toBe(1);
    expect(await repositorio.consumir(ANA, 'estado-1', AGORA)).toEqual({
      provedor: 'mercado_pago',
    });
  });

  it('estado vencido (expiraEm igual ou anterior ao instante) ou inventado não vale, e o vencido não é apagado por quem tenta', async () => {
    await repositorio.criar(ANA, 'estado-1', 'mercado_pago', DEPOIS);

    expect(await repositorio.consumir(ANA, 'estado-1', DEPOIS)).toBeNull();
    expect(await repositorio.consumir(ANA, 'inventado', AGORA)).toBeNull();
    expect(await modelo.countDocuments()).toBe(1);
  });

  it('o banco apaga os vencidos sozinho (índice TTL) e não aceita o mesmo estado duas vezes na loja', async () => {
    const indices = await modelo.collection.indexes();

    expect(indices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: { expiraEm: 1 },
          expireAfterSeconds: 0,
        }),
        expect.objectContaining({
          key: { tenantId: 1, estadoHash: 1 },
          unique: true,
        }),
      ]),
    );
  });

  it('S5-1: grava o provedor da configuração e o devolve ao consumir', async () => {
    await repositorio.criar(ANA, 'estado-pb', 'pagbank', DEPOIS);

    expect(await modelo.findOne().lean()).toMatchObject({
      provedor: 'pagbank',
    });
    expect(await repositorio.consumir(ANA, 'estado-pb', AGORA)).toEqual({
      provedor: 'pagbank',
    });
  });

  it('S5-1: estado gravado antes de haver mais de um provedor vem sem provedor', async () => {
    await modelo.collection.insertOne({
      tenantId: new Types.ObjectId(ANA),
      estadoHash: createHash('sha256').update('estado-antigo').digest('hex'),
      expiraEm: DEPOIS,
    });

    expect(await repositorio.consumir(ANA, 'estado-antigo', AGORA)).toEqual({
      provedor: undefined,
    });
  });
});
