import { getModelToken } from '@nestjs/mongoose';
import type { INestApplication } from '@nestjs/common';
import type { Model } from 'mongoose';
import type { App } from 'supertest/types';

import {
  listaLojasAdminSchema,
  TAMANHO_PAGINA_LOJAS_ADMIN,
  type ListaLojasAdmin,
} from '../../../../../../src/contratos';
import { MODELO_ASSINATURAS } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/assinaturas.esquema';
import { MODELO_PLANOS } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/planos.esquema';
import { novaLoja } from '../../../../../../src/modulos/lojas/dominio/loja';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';

describe('GET /api/admin/lojas (aplicação inteira, contra o MongoDB de teste; RF14, RF15)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let admin: string;
  let lojas: Model<DocumentoLoja>;

  async function listar(cursor?: string): Promise<ListaLojasAdmin> {
    const resposta = await painel.chamar(
      'get',
      cursor === undefined ? '' : `?cursor=${cursor}`,
      admin,
    );
    expect(resposta.status).toBe(200);
    return listaLojasAdminSchema.parse(resposta.body);
  }

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/admin/lojas');
    admin = tokenSuperAdmin();
    lojas = app.get(getModelToken(MODELO_LOJAS), { strict: false });
  });
  beforeEach(async () => {
    await painel.limpar(MODELO_ASSINATURAS, MODELO_PLANOS);
  });
  afterAll(async () => {
    await app.close();
  });

  it('401 NAO_AUTENTICADO sem token e 403 ACESSO_NEGADO com token de lojista', async () => {
    erroDa(await painel.chamar('get', ''), 401, 'NAO_AUTENTICADO');
    const lojista = await painel.cadastrar('ana');
    erroDa(await painel.chamar('get', '', lojista), 403, 'ACESSO_NEGADO');
  });

  it('lista a loja cadastrada com o lojista e a assinatura em teste', async () => {
    await painel.cadastrar('ana');

    const { lojas: lista, proximoCursor } = await listar();

    expect(proximoCursor).toBeNull();
    expect(lista).toEqual([
      expect.objectContaining({
        nome: 'Lanche ana',
        slug: 'lanche-ana',
        situacao: 'teste',
        bloqueadaPeloSuperAdmin: false,
        lojista: { nome: 'Dono ana', email: 'ana@exemplo.com' },
        assinatura: {
          situacao: 'sem_assinatura',
          fimTeste: expect.any(String) as string,
          plano: null,
          proximaCobrancaEm: null,
        },
      }),
    ]);
  });

  it('loja sem assinatura gravada aparece em teste e passa a ter a assinatura gravada', async () => {
    await painel.cadastrar('ana');
    const assinaturas = app.get<Model<unknown>>(
      getModelToken(MODELO_ASSINATURAS),
      { strict: false },
    );
    await assinaturas.deleteMany({});

    const { lojas: lista } = await listar();

    expect(lista[0].assinatura.situacao).toBe('sem_assinatura');
    expect(await assinaturas.countDocuments()).toBe(1);
  });

  it('mais de 50 lojas, com criadoEm iguais, são percorridas sem repetir nem pular', async () => {
    const instante = new Date('2026-11-01T12:00:00.000Z');
    const total = TAMANHO_PAGINA_LOJAS_ADMIN + 20;
    await lojas.collection.insertMany(
      Array.from({ length: total }, (_, n) => ({
        ...novaLoja({ nome: `Loja ${n}`, slug: `loja-${n}` }),
        criadoEm: instante,
        atualizadoEm: instante,
      })),
    );

    const primeira = await listar();
    const segunda = await listar(primeira.proximoCursor ?? '');

    expect(primeira.lojas).toHaveLength(TAMANHO_PAGINA_LOJAS_ADMIN);
    expect(segunda.lojas).toHaveLength(20);
    expect(segunda.proximoCursor).toBeNull();
    const ids = [...primeira.lojas, ...segunda.lojas].map((l) => l.id);
    expect(new Set(ids).size).toBe(total);
  });

  it('cursor ilegível responde VALIDACAO no campo cursor', async () => {
    const resposta = await painel.chamar('get', '?cursor=adulterado', admin);

    const erro = erroDa(resposta, 400, 'VALIDACAO');
    expect(erro.detalhes).toEqual([
      { campo: 'cursor', mensagem: 'Página inválida.' },
    ]);
  });
});
