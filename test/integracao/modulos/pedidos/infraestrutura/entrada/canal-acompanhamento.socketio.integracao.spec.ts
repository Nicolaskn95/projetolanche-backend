import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { Socket } from 'socket.io-client';
import type { App } from 'supertest/types';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import {
  REPOSITORIO_PEDIDOS,
  type RepositorioPedidos,
} from '../../../../../../src/modulos/pedidos/aplicacao/portas/repositorio-pedidos.porta';
import { MODELO_PEDIDOS } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { clientePainel } from '../../../../../apoio/painel-http-teste';
import {
  ITEM_DE_TESTE,
  pedidoDeTeste,
} from '../../../../../apoio/pedido-de-teste';
import {
  conectado,
  conectar,
  escutar,
  recusadoCom,
} from '../../../../../apoio/tempo-real-teste';

const TOKEN = 'Ab_-'.repeat(10) + 'can';
const ANA = 'lanche-can-ana';
const BETO = 'lanche-can-beto';

describe('Canal /acompanhamento do tempo real (aplicação inteira, MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let base: string;
  const abertos: Socket[] = [];

  const abrir = (auth?: object) => {
    const socket = conectar(base, '/acompanhamento', auth);
    abertos.push(socket);
    return socket;
  };

  beforeAll(async () => {
    app = await subirAplicacao();
    base = await escutar(app);
    const painel = clientePainel(app);
    await painel.limpar(MODELO_PEDIDOS);
    await painel.cadastrar('can-ana');
    await painel.cadastrar('can-beto');
    const loja = await app
      .get<Model<DocumentoLoja>>(getModelToken(MODELO_LOJAS), { strict: false })
      .findOne({ slug: ANA })
      .orFail();
    const {
      id: _id,
      criadoEm: _criadoEm,
      ...pedido
    } = pedidoDeTeste({
      clienteId: 'cccccccccccccccccccccccc',
      itens: [{ ...ITEM_DE_TESTE, produtoId: 'dddddddddddddddddddddddd' }],
      tokenAcompanhamento: TOKEN,
    });
    await app
      .get<RepositorioPedidos>(REPOSITORIO_PEDIDOS, { strict: false })
      .inserir(tenantIdDe(loja._id.toHexString()), pedido);
  });

  afterEach(() => {
    abertos.splice(0).forEach((socket) => socket.close());
  });

  afterAll(async () => {
    await app.close();
  });

  it('RF17: o token do pedido da loja do slug conecta', async () => {
    const socket = await conectado(
      abrir({ slug: ANA, tokenAcompanhamento: TOKEN }),
    );

    expect(socket.connected).toBe(true);
  });

  it('sem auth: VALIDACAO, com os dois campos', async () => {
    const corpo = await recusadoCom(abrir(), 'VALIDACAO');

    expect(corpo.detalhes.map((d) => d.campo).sort()).toEqual([
      'slug',
      'tokenAcompanhamento',
    ]);
  });

  it('RF17: token inexistente, PEDIDO_NAO_ENCONTRADO', async () => {
    await recusadoCom(
      abrir({ slug: ANA, tokenAcompanhamento: 'Zz'.repeat(21) + 'Z' }),
      'PEDIDO_NAO_ENCONTRADO',
    );
  });

  it('RNF14: token de outra loja, PEDIDO_NAO_ENCONTRADO', async () => {
    await recusadoCom(
      abrir({ slug: BETO, tokenAcompanhamento: TOKEN }),
      'PEDIDO_NAO_ENCONTRADO',
    );
  });

  it('slug sem loja: LOJA_NAO_ENCONTRADA', async () => {
    await recusadoCom(
      abrir({ slug: 'lanche-can-sem-loja', tokenAcompanhamento: TOKEN }),
      'LOJA_NAO_ENCONTRADA',
    );
  });
});
