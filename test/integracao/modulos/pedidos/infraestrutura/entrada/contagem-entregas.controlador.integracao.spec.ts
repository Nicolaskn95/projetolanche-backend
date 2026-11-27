import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import {
  contagemEntregasPeriodoSchema,
  entregadorSchema,
  type ContagemEntregasPeriodo,
} from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { MODELO_ENTREGADORES } from '../../../../../../src/modulos/entregadores/infraestrutura/saida/entregadores.esquema';
import {
  REPOSITORIO_PEDIDOS,
  type RepositorioPedidos,
} from '../../../../../../src/modulos/pedidos/aplicacao/portas/repositorio-pedidos.porta';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import { MODELO_PEDIDOS } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';
import {
  ITEM_DE_TESTE,
  pedidoDeTeste,
} from '../../../../../apoio/pedido-de-teste';

const ROTA = '/api/painel/entregadores/entregas';
const DIA = '?dataInicio=2026-11-20&dataFim=2026-11-20';

describe('GET /api/painel/entregadores/entregas (RF28, E4-4 a, E4-5 a; aplicação inteira, MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let entregadores: ReturnType<typeof clientePainel>;
  let repositorio: RepositorioPedidos;
  let ana: string;
  let beto: string;
  let numero = 0;

  const contagem = async (consulta: string, token = ana) => {
    const resposta = await entregadores.chamar(
      'get',
      `/entregas${consulta}`,
      token,
    );
    expect(resposta.status).toBe(200);
    return contagemEntregasPeriodoSchema.parse(resposta.body);
  };

  async function cadastrar(token: string, nome: string): Promise<string> {
    const resposta = await entregadores.chamar('post', '', token, {
      nome,
      whatsapp: '11987654321',
    });
    return entregadorSchema.parse(resposta.body).id;
  }

  async function gravar(
    token: string,
    entregadorId: string | null,
    campos: Partial<Pedido>,
  ) {
    numero += 1;
    const {
      id: _id,
      criadoEm: _criadoEm,
      ...pedido
    } = pedidoDeTeste({
      numero,
      clienteId: 'cccccccccccccccccccccccc',
      itens: [
        {
          ...ITEM_DE_TESTE,
          produtoId: 'dddddddddddddddddddddddd',
        },
      ],
      tokenAcompanhamento: String(numero).padStart(43, 'T'),
      chaveIdempotencia: `7c9e6679-7425-40de-944b-e07fc1f9${String(numero).padStart(4, '0')}`,
      entregador:
        entregadorId === null
          ? null
          : { entregadorId, nome: 'cópia', whatsapp: '11900000000' },
      ...campos,
    });
    await repositorio.inserir(await tenantDe(token), pedido);
  }

  async function tenantDe(token: string) {
    const resposta = await clientePainel(app, '/api/painel/loja').chamar(
      'get',
      '',
      token,
    );
    return tenantIdDe((resposta.body as { id: string }).id);
  }

  const concluido = (em: string): Partial<Pedido> => ({
    status: 'concluido',
    concluidoEm: new Date(em),
  });

  beforeAll(async () => {
    app = await subirAplicacao();
    entregadores = clientePainel(app, '/api/painel/entregadores');
    repositorio = app.get(REPOSITORIO_PEDIDOS, { strict: false });
  });

  beforeEach(async () => {
    await entregadores.limpar(MODELO_ENTREGADORES);
    await entregadores.limpar(MODELO_PEDIDOS);
    ana = await entregadores.cadastrar('cont-ana');
    beto = await entregadores.cadastrar('cont-beto');
  });

  afterAll(async () => {
    await app.close();
  });

  it('401 sem token e 403 para o Super Admin', async () => {
    erroDa(
      await entregadores.chamar('get', `/entregas${DIA}`),
      401,
      'NAO_AUTENTICADO',
    );
    erroDa(
      await entregadores.chamar('get', `/entregas${DIA}`, tokenSuperAdmin()),
      403,
      'ACESSO_NEGADO',
    );
  });

  it('conta só concluídos com entregador no período, com 0 para os demais e nada de outra loja (RNF14)', async () => {
    const ze = await cadastrar(ana, 'Zé');
    const lu = await cadastrar(ana, 'Lu');
    const deBeto = await cadastrar(beto, 'Outro');
    await entregadores.chamar('patch', `/${lu}/ativo`, ana, { ativo: false });
    await gravar(ana, ze, concluido('2026-11-20T03:00:00.000Z'));
    await gravar(ana, ze, concluido('2026-11-21T02:59:59.999Z'));
    await gravar(ana, ze, concluido('2026-11-20T02:59:59.999Z'));
    await gravar(ana, ze, concluido('2026-11-21T03:00:00.000Z'));
    await gravar(ana, ze, { status: 'saiu_para_entrega' });
    await gravar(ana, ze, { status: 'cancelado' });
    await gravar(ana, null, concluido('2026-11-20T15:00:00.000Z'));
    await gravar(beto, ze, concluido('2026-11-20T15:00:00.000Z'));
    await gravar(beto, deBeto, concluido('2026-11-20T15:00:00.000Z'));

    const resposta: ContagemEntregasPeriodo = await contagem(DIA);

    expect(resposta).toEqual({
      dataInicio: '2026-11-20',
      dataFim: '2026-11-20',
      entregadores: [
        { entregadorId: ze, nome: 'Zé', ativo: true, entregasConcluidas: 2 },
        { entregadorId: lu, nome: 'Lu', ativo: false, entregasConcluidas: 0 },
      ],
    });
    expect((await contagem(DIA, beto)).entregadores).toEqual([
      {
        entregadorId: deBeto,
        nome: 'Outro',
        ativo: true,
        entregasConcluidas: 1,
      },
    ]);
  });

  it('um período de vários dias soma os dias e loja sem entregadores devolve lista vazia', async () => {
    const ze = await cadastrar(ana, 'Zé');
    await gravar(ana, ze, concluido('2026-11-19T15:00:00.000Z'));
    await gravar(ana, ze, concluido('2026-11-21T15:00:00.000Z'));

    const dias = await contagem('?dataInicio=2026-11-19&dataFim=2026-11-21');

    expect(dias.entregadores[0].entregasConcluidas).toBe(2);
    expect((await contagem(DIA, beto)).entregadores).toEqual([]);
  });

  it.each([
    ['dataInicio ausente', '?dataFim=2026-11-20', 'dataInicio'],
    ['dataFim ausente', '?dataInicio=2026-11-20', 'dataFim'],
    [
      'formato errado',
      '?dataInicio=20/11/2026&dataFim=2026-11-20',
      'dataInicio',
    ],
    [
      'data inexistente',
      '?dataInicio=2026-02-30&dataFim=2026-11-20',
      'dataInicio',
    ],
    [
      'dataFim antes de dataInicio',
      '?dataInicio=2026-11-21&dataFim=2026-11-20',
      'dataFim',
    ],
  ])('400 VALIDACAO com %s', async (_caso, consulta, campo) => {
    const erro = erroDa(
      await entregadores.chamar('get', `/entregas${consulta}`, ana),
      400,
      'VALIDACAO',
    );

    expect(erro.detalhes.map((d) => d.campo)).toContain(campo);
  });
});
