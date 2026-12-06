import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import * as contratos from '../../../../src/contratos';
import {
  respostaErroSchema,
  type DefinicaoRota,
  type SituacaoLoja,
} from '../../../../src/contratos';
import { MODELO_LOJAS } from '../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { subirAplicacao } from '../../../apoio/aplicacao-teste';
import { clientePainel, INEXISTENTE } from '../../../apoio/painel-http-teste';

const ehRota = (valor: unknown): valor is DefinicaoRota =>
  typeof valor === 'object' &&
  valor !== null &&
  'caminho' in valor &&
  'erros' in valor;
const rotas = Object.entries(contratos as Record<string, unknown>)
  .filter((entrada): entrada is [string, DefinicaoRota] => ehRota(entrada[1]))
  .map(([nome, definicao]) => ({ nome, definicao }));
/** Rotas da rc.3 já no contrato e ainda sem controlador: cada fatia a tira daqui (B72 para as faixas). */
const aindaSemControlador = ['rotaAtualizarFaixasAceite'];
const fechadas = rotas.filter(
  ({ nome, definicao }) =>
    definicao.erros.includes('PAINEL_SOMENTE_LEITURA') &&
    !aindaSemControlador.includes(nome),
);
const abertasComLojaBloqueada = [
  'rotaIniciarAssinatura',
  'rotaAvancarStatusPedido',
  'rotaRecusarPedido',
  'rotaCancelarPedidoLoja',
];

const caminhoDe = ({ caminho }: DefinicaoRota) =>
  caminho.replace(/:[A-Za-z]+/g, INEXISTENTE);

describe('painel somente leitura (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let lojas: Model<{ situacao: string; bloqueadaPeloSuperAdmin?: boolean }>;
  let token: string;

  const chamar = (definicao: DefinicaoRota, tokenUsado?: string) => {
    let requisicao = request(app.getHttpServer())[
      definicao.metodo.toLowerCase() as 'get'
    ](caminhoDe(definicao));
    if (tokenUsado !== undefined) {
      requisicao = requisicao.set('Authorization', `Bearer ${tokenUsado}`);
    }
    return requisicao.send({});
  };

  async function situar(
    situacao: SituacaoLoja,
    bloqueadaPeloSuperAdmin = false,
  ): Promise<void> {
    await lojas.updateMany({}, { situacao, bloqueadaPeloSuperAdmin });
  }

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/painel');
    lojas = app.get(getModelToken(MODELO_LOJAS), { strict: false });
  });

  beforeEach(async () => {
    await painel.limpar();
    token = await painel.cadastrar('ana');
  });

  afterAll(async () => {
    await app.close();
  });

  it('a lista do contrato tem as 42 rotas da E6-3 (b) e nenhuma das que continuam abertas', () => {
    const nomes = fechadas.map(({ nome }) => nome);

    expect(nomes).toHaveLength(42);
    expect(nomes).not.toEqual(expect.arrayContaining(abertasComLojaBloqueada));
    expect(
      rotas.filter(({ nome }) => abertasComLojaBloqueada.includes(nome)),
    ).toHaveLength(abertasComLojaBloqueada.length);
  });

  describe.each([
    ['bloqueada por falta de pagamento', false],
    ['bloqueada pelo Super Admin', true],
  ])('com a loja %s', (_nome, peloSuperAdmin) => {
    it.each(fechadas.map(({ nome, definicao }) => [nome, definicao] as const))(
      '%s responde PAINEL_SOMENTE_LEITURA sem mudar o banco',
      async (_nomeRota, definicao) => {
        await situar('bloqueada', peloSuperAdmin);
        const antes = await lojas.find().lean();

        const resposta = await chamar(definicao, token);

        expect(resposta.status).toBe(403);
        expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
          'PAINEL_SOMENTE_LEITURA',
        );
        expect(await lojas.find().lean()).toEqual(antes);
      },
    );

    it.each(
      rotas
        .filter(({ nome }) => abertasComLojaBloqueada.includes(nome))
        .map(({ nome, definicao }) => [nome, definicao] as const),
    )('%s não é fechada pela guarda', async (_nomeRota, definicao) => {
      await situar('bloqueada', peloSuperAdmin);

      const resposta = await chamar(definicao, token);

      expect(resposta.body).not.toMatchObject({
        codigo: 'PAINEL_SOMENTE_LEITURA',
      });
    });
  });

  describe.each(['teste', 'ativa', 'inadimplente'] as const)(
    'com a loja %s',
    (situacao) => {
      // Só as rotas que, com o corpo vazio, não chegam a serviço externo (Mercado Pago, WhatsApp).
      const locais = fechadas.filter(
        ({ definicao }) =>
          !/\/(whatsapp|provedor-pix)\b/.test(definicao.caminho),
      );

      it.each(locais.map(({ nome, definicao }) => [nome, definicao] as const))(
        '%s responde como antes',
        async (_nomeRota, definicao) => {
          await situar(situacao);

          const resposta = await chamar(definicao, token);

          expect(resposta.body).not.toMatchObject({
            codigo: 'PAINEL_SOMENTE_LEITURA',
          });
        },
      );
    },
  );

  it('mudando a situação para ativa, a requisição seguinte passa sem novo login', async () => {
    const definicao = fechadas[0].definicao;
    await situar('bloqueada');
    expect((await chamar(definicao, token)).status).toBe(403);

    await situar('ativa');

    expect((await chamar(definicao, token)).status).not.toBe(403);
  });
});
