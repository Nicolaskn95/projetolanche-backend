import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { createHash } from 'node:crypto';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  cardapioPublicoSchema,
  conexaoProvedorPixSchema,
  inicioConexaoProvedorPixSchema,
  respostaErroSchema,
  sessaoLojistaSchema,
  type ConexaoProvedorPix,
} from '../../../../../../src/contratos';
import {
  lerConfiguracao,
  type Configuracao,
} from '../../../../../../src/compartilhado/configuracao/configuracao';
import {
  CIFRADOR,
  type Cifrador,
} from '../../../../../../src/compartilhado/criptografia/cifrador.porta';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { MODELO_SESSOES } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import { MODELO_USUARIOS } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import { MODELO_LOJAS } from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { ServicoCredenciaisPix } from '../../../../../../src/modulos/pagamentos/aplicacao/servico-credenciais-pix';
import {
  MODELO_ESTADOS_CONEXAO_PIX,
  type DocumentoEstadoConexaoPix,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/estados-conexao-pix.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { assinarTokenDeTeste } from '../../../../../apoio/sessao-ativa-de-teste';
import { subirMercadoPagoSimulado } from '../../../../../apoio/mercado-pago-simulado';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

type Simulado = Awaited<ReturnType<typeof subirMercadoPagoSimulado>>;
interface Lojista {
  token: string;
  lojaId: string;
  slug: string;
}

const DIA_S = 24 * 3600;
const TOKENS_CONEXAO = {
  access_token: 'APP_USR-acesso-1',
  refresh_token: 'TG-renovacao-1',
  expires_in: 3600,
  user_id: 998877,
};
const TOKENS_RENOVADOS = {
  access_token: 'APP_USR-acesso-2',
  refresh_token: 'TG-renovacao-2',
  expires_in: 180 * DIA_S,
};
const ESTADO_INVENTADO = 'A'.repeat(43);

describe('rotas de conexão do provedor PIX (aplicação inteira, MongoDB de teste e Mercado Pago simulado)', () => {
  let app: INestApplication<App>;
  let simulado: Simulado;
  let relogio: RelogioFixo;
  let configuracao: Configuracao;
  let ana: Lojista;
  let beto: Lojista;

  async function cadastrar(prefixo: string): Promise<Lojista> {
    const resposta = await request(app.getHttpServer())
      .post('/api/autenticacao/cadastro')
      .send({
        nome: `Dono ${prefixo}`,
        email: `${prefixo}@exemplo.com`,
        senha: 'Senha-forte-123',
        nomeLoja: `Lanche ${prefixo}`,
        slug: `lanche-pix-${prefixo}`,
      })
      .expect(201);
    const sessao = sessaoLojistaSchema.parse(resposta.body);
    return {
      token: sessao.tokenAcesso,
      lojaId: sessao.loja.id,
      slug: `lanche-pix-${prefixo}`,
    };
  }

  const painel = (metodo: 'get' | 'post', caminho: string, token?: string) => {
    const requisicao = request(app.getHttpServer())[metodo](
      `/api/painel/provedor-pix${caminho}`,
    );
    return token === undefined
      ? requisicao
      : requisicao.set('Authorization', `Bearer ${token}`);
  };
  const obter = (lojista: Lojista) => painel('get', '', lojista.token);
  const iniciar = (lojista: Lojista) =>
    painel('post', '/conexao/inicio', lojista.token);
  const concluir = (lojista: Lojista, corpo: object) =>
    painel('post', '/conexao', lojista.token).send(corpo);

  async function comecar(lojista: Lojista): Promise<string> {
    const resposta = await iniciar(lojista).expect(200);
    const { urlAutorizacao } = inicioConexaoProvedorPixSchema.parse(
      resposta.body,
    );
    return new URL(urlAutorizacao).searchParams.get('state')!;
  }

  function conexaoDe(resposta: request.Response): ConexaoProvedorPix {
    expect(resposta.status).toBe(200);
    return conexaoProvedorPixSchema.parse(resposta.body);
  }

  function erroDa(resposta: request.Response, status: number, codigo: string) {
    expect(resposta.status).toBe(status);
    expect(respostaErroSchema.parse(resposta.body).codigo).toBe(codigo);
  }

  const modelo = <T>(nome: string) =>
    app.get<Model<T>>(getModelToken(nome), { strict: false });
  const documentoDaLoja = (lojista: Lojista) =>
    modelo<{ provedorPix: Record<string, unknown> | null }>(MODELO_LOJAS)
      .findById(lojista.lojaId)
      .lean();
  const pixDisponivelNoCardapio = async (lojista: Lojista) => {
    const resposta = await request(app.getHttpServer())
      .get(`/api/publico/lojas/${lojista.slug}/cardapio`)
      .expect(200);
    return cardapioPublicoSchema.parse(resposta.body).loja.pixDisponivel;
  };
  const chamadasAoProvedor = () =>
    simulado.recebidas.filter((chamada) => chamada.caminho === '/oauth/token');

  beforeAll(async () => {
    simulado = await subirMercadoPagoSimulado();
    relogio = new RelogioFixo();
    const base = lerConfiguracao(process.env);
    configuracao = {
      ...base,
      mercadoPago: { ...base.mercadoPago, urlApi: simulado.url },
    };
    app = await subirAplicacao(configuracao, relogio);
  });

  beforeEach(async () => {
    for (const nome of [
      MODELO_LOJAS,
      MODELO_USUARIOS,
      MODELO_SESSOES,
      MODELO_ESTADOS_CONEXAO_PIX,
    ]) {
      const modeloDaColecao = modelo<unknown>(nome);
      await modeloDaColecao.init();
      await modeloDaColecao.deleteMany({});
    }
    simulado.limpar();
    simulado.responder('POST', '/oauth/token', {
      status: 200,
      corpo: TOKENS_CONEXAO,
    });
    ana = await cadastrar('ana');
    beto = await cadastrar('beto');
  });

  afterAll(async () => {
    await app.close();
    await simulado.fechar();
  });

  describe('GET /api/painel/provedor-pix', () => {
    it('loja que nunca conectou: desconectado, e o cardápio público não oferece PIX', async () => {
      expect(conexaoDe(await obter(ana))).toEqual({
        situacao: 'desconectado',
        provedor: null,
        conectadoEm: null,
      });
      expect(await pixDisponivelNoCardapio(ana)).toBe(false);
    });
  });

  describe('fluxo completo: iniciar e concluir (RF29, E3-2)', () => {
    it('inicia com a URL de autorização do provedor, o estado e a URL de retorno do painel, e grava só o hash do estado (RNF08)', async () => {
      const resposta = await iniciar(ana).expect(200);

      const { urlAutorizacao } = inicioConexaoProvedorPixSchema.parse(
        resposta.body,
      );
      const url = new URL(urlAutorizacao);
      expect(`${url.origin}${url.pathname}`).toBe(
        configuracao.mercadoPago.urlAutorizacao,
      );
      expect(url.searchParams.get('client_id')).toBe(
        configuracao.mercadoPago.idCliente,
      );
      expect(url.searchParams.get('redirect_uri')).toBe(
        `${configuracao.urlFrontend}/painel/pagamentos/retorno`,
      );
      const estado = url.searchParams.get('state')!;
      expect(estado).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const gravados = await modelo<DocumentoEstadoConexaoPix>(
        MODELO_ESTADOS_CONEXAO_PIX,
      )
        .find()
        .lean();
      expect(gravados).toHaveLength(1);
      expect(gravados[0]).toMatchObject({
        estadoHash: createHash('sha256').update(estado).digest('hex'),
        expiraEm: new Date(relogio.agora().getTime() + 10 * 60_000),
      });
      expect(gravados[0].tenantId.toString()).toBe(ana.lojaId);
    });

    it('conclui: a loja fica conectada com o provedor e conectadoEm, o PIX aparece no cardápio e o código vai ao provedor com a URL de retorno', async () => {
      const estado = await comecar(ana);

      const conexao = conexaoDe(
        await concluir(ana, { codigo: 'codigo-1', estado }),
      );

      expect(conexao).toEqual({
        situacao: 'conectado',
        provedor: 'mercado_pago',
        conectadoEm: relogio.agora().toISOString(),
      });
      expect(conexaoDe(await obter(ana))).toEqual(conexao);
      expect(await pixDisponivelNoCardapio(ana)).toBe(true);
      expect(chamadasAoProvedor()[0].corpo).toMatchObject({
        grant_type: 'authorization_code',
        code: 'codigo-1',
        redirect_uri: `${configuracao.urlFrontend}/painel/pagamentos/retorno`,
      });
    });

    it('RNF08: o documento da loja não tem os tokens em texto puro, e os cifrados decifram para os do provedor', async () => {
      const estado = await comecar(ana);
      await concluir(ana, { codigo: 'codigo-1', estado }).expect(200);

      const { provedorPix } = (await documentoDaLoja(ana))!;
      const texto = JSON.stringify(provedorPix);
      expect(texto).not.toContain('APP_USR-acesso-1');
      expect(texto).not.toContain('TG-renovacao-1');
      const cifrador = app.get<Cifrador>(CIFRADOR, { strict: false });
      expect(cifrador.decifrar(provedorPix!.tokenAcessoCifrado as string)).toBe(
        'APP_USR-acesso-1',
      );
      expect(
        cifrador.decifrar(provedorPix!.tokenRenovacaoCifrado as string),
      ).toBe('TG-renovacao-1');
      expect(provedorPix).toMatchObject({
        provedor: 'mercado_pago',
        idConta: '998877',
        credenciaisRecusadasEm: null,
      });
    });

    it('RNF08 (tenant da sessão): estado da loja A concluído pela loja B responde ESTADO_CONEXAO_INVALIDO e não muda nenhuma das duas', async () => {
      const estado = await comecar(ana);

      erroDa(
        await concluir(beto, { codigo: 'codigo-1', estado }),
        422,
        'ESTADO_CONEXAO_INVALIDO',
      );

      expect(conexaoDe(await obter(ana)).situacao).toBe('desconectado');
      expect(conexaoDe(await obter(beto)).situacao).toBe('desconectado');
      expect(chamadasAoProvedor()).toHaveLength(0);
      expect(
        conexaoDe(await concluir(ana, { codigo: 'c', estado })).situacao,
      ).toBe('conectado');
    });

    it('estado vencido (10 minutos), já usado ou inventado: ESTADO_CONEXAO_INVALIDO, sem chamar o provedor', async () => {
      const vencido = await comecar(ana);
      relogio.avancar(10 * 60_000);
      const usado = await comecar(ana);
      await concluir(ana, { codigo: 'c', estado: usado }).expect(200);
      simulado.limpar();

      for (const estado of [vencido, usado, ESTADO_INVENTADO]) {
        erroDa(
          await concluir(ana, { codigo: 'c', estado }),
          422,
          'ESTADO_CONEXAO_INVALIDO',
        );
      }
      expect(chamadasAoProvedor()).toHaveLength(0);
    });

    it('CONEXAO_PIX_RECUSADA: a loja não muda e o estado não serve de novo', async () => {
      simulado.responder('POST', '/oauth/token', {
        status: 400,
        corpo: { error: 'invalid_grant' },
      });
      const estado = await comecar(ana);

      erroDa(
        await concluir(ana, { codigo: 'ruim', estado }),
        422,
        'CONEXAO_PIX_RECUSADA',
      );

      expect(conexaoDe(await obter(ana)).situacao).toBe('desconectado');
      expect((await documentoDaLoja(ana))!.provedorPix).toBeNull();
      erroDa(
        await concluir(ana, { codigo: 'ruim', estado }),
        422,
        'ESTADO_CONEXAO_INVALIDO',
      );
    });

    it('PROVEDOR_PIX_INDISPONIVEL: a loja não muda e o estado não serve de novo', async () => {
      simulado.responder('POST', '/oauth/token', { status: 503 });
      const estado = await comecar(ana);

      erroDa(
        await concluir(ana, { codigo: 'c', estado }),
        503,
        'PROVEDOR_PIX_INDISPONIVEL',
      );

      expect(conexaoDe(await obter(ana)).situacao).toBe('desconectado');
      erroDa(
        await concluir(ana, { codigo: 'c', estado }),
        422,
        'ESTADO_CONEXAO_INVALIDO',
      );
    });

    it('reconexão: concluir de novo substitui a conexão e limpa credenciaisRecusadasEm', async () => {
      await concluir(ana, { codigo: 'c', estado: await comecar(ana) }).expect(
        200,
      );
      await modelo(MODELO_LOJAS).updateOne(
        { _id: ana.lojaId },
        { $set: { 'provedorPix.credenciaisRecusadasEm': new Date() } },
      );
      expect(conexaoDe(await obter(ana)).situacao).toBe('reconectar');
      expect(await pixDisponivelNoCardapio(ana)).toBe(false);
      simulado.responder('POST', '/oauth/token', {
        status: 200,
        corpo: { ...TOKENS_CONEXAO, user_id: 112233 },
      });

      await concluir(ana, { codigo: 'c2', estado: await comecar(ana) }).expect(
        200,
      );

      expect(conexaoDe(await obter(ana)).situacao).toBe('conectado');
      expect((await documentoDaLoja(ana))!.provedorPix).toMatchObject({
        idConta: '112233',
        credenciaisRecusadasEm: null,
      });
    });

    it('isolamento (RNF14): conectar a loja A não conecta a loja B', async () => {
      await concluir(ana, { codigo: 'c', estado: await comecar(ana) }).expect(
        200,
      );

      expect(conexaoDe(await obter(beto)).situacao).toBe('desconectado');
      expect(await pixDisponivelNoCardapio(beto)).toBe(false);
      expect((await documentoDaLoja(beto))!.provedorPix).toBeNull();
    });

    it('VALIDACAO: corpo sem código ou com estado fora do formato', async () => {
      erroDa(
        await concluir(ana, { estado: ESTADO_INVENTADO }),
        400,
        'VALIDACAO',
      );
      erroDa(
        await concluir(ana, { codigo: 'c', estado: 'curto' }),
        400,
        'VALIDACAO',
      );
    });
  });

  describe('credenciais válidas (seção 11.15), com o MongoDB e o provedor simulado', () => {
    let servico: ServicoCredenciaisPix;

    beforeEach(async () => {
      servico = app.get(ServicoCredenciaisPix, { strict: false });
      await concluir(ana, { codigo: 'c', estado: await comecar(ana) }).expect(
        200,
      );
      simulado.responder('POST', '/oauth/token', {
        status: 200,
        corpo: TOKENS_RENOVADOS,
      });
      simulado.recebidas.length = 0;
    });

    const renovacoes = () =>
      chamadasAoProvedor().filter(
        (chamada) =>
          (chamada.corpo as { grant_type: string }).grant_type ===
          'refresh_token',
      );

    it('vencendo em menos de 24 horas: renova uma vez com o token de renovação e grava as novas cifradas', async () => {
      const resultado = await servico.obter(tenantIdDe(ana.lojaId));

      expect(resultado).toMatchObject({
        tipo: 'validas',
        credenciais: {
          idConta: '998877',
          tokenAcesso: 'APP_USR-acesso-2',
          tokenRenovacao: 'TG-renovacao-2',
        },
      });
      expect(renovacoes()).toHaveLength(1);
      expect(renovacoes()[0].corpo).toMatchObject({
        refresh_token: 'TG-renovacao-1',
      });
      const { provedorPix } = (await documentoDaLoja(ana))!;
      expect(JSON.stringify(provedorPix)).not.toContain('acesso-2');
      await servico.obter(tenantIdDe(ana.lojaId));
      expect(renovacoes()).toHaveLength(1);
    });

    it('duas renovações ao mesmo tempo terminam com uma só gravação e as duas chamadas recebem credenciais válidas', async () => {
      const [primeira, segunda] = await Promise.all([
        servico.obter(tenantIdDe(ana.lojaId)),
        servico.obter(tenantIdDe(ana.lojaId)),
      ]);

      expect(primeira).toMatchObject({
        tipo: 'validas',
        credenciais: { tokenAcesso: 'APP_USR-acesso-2' },
      });
      expect(segunda).toEqual(primeira);
      const cifrador = app.get<Cifrador>(CIFRADOR, { strict: false });
      const { provedorPix } = (await documentoDaLoja(ana))!;
      expect(cifrador.decifrar(provedorPix!.tokenAcessoCifrado as string)).toBe(
        'APP_USR-acesso-2',
      );
    });

    it('renovação recusada: grava credenciaisRecusadasEm, a situação vira reconectar e o PIX sai do cardápio', async () => {
      simulado.responder('POST', '/oauth/token', {
        status: 400,
        corpo: { error: 'invalid_grant' },
      });

      expect(await servico.obter(tenantIdDe(ana.lojaId))).toEqual({
        tipo: 'credenciais_recusadas',
      });

      expect(conexaoDe(await obter(ana)).situacao).toBe('reconectar');
      expect(await pixDisponivelNoCardapio(ana)).toBe(false);
    });

    it('provedor fora do ar na renovação: indisponivel, e a conexão segue conectada', async () => {
      simulado.responder('POST', '/oauth/token', { status: 503 });

      expect(await servico.obter(tenantIdDe(ana.lojaId))).toEqual({
        tipo: 'indisponivel',
      });
      expect(conexaoDe(await obter(ana)).situacao).toBe('conectado');
    });

    it('loja sem conexão: sem_conexao, sem falar com o provedor', async () => {
      expect(await servico.obter(tenantIdDe(beto.lojaId))).toEqual({
        tipo: 'sem_conexao',
      });
      expect(chamadasAoProvedor()).toHaveLength(0);
    });
  });

  describe('acesso', () => {
    const rotas = [
      ['get', ''],
      ['post', '/conexao/inicio'],
      ['post', '/conexao'],
    ] as const;

    it.each(rotas)(
      '%s %s: 401 NAO_AUTENTICADO sem token de acesso',
      async (metodo, caminho) => {
        erroDa(await painel(metodo, caminho), 401, 'NAO_AUTENTICADO');
      },
    );

    it.each(rotas)(
      '%s %s: 403 ACESSO_NEGADO para o Super Admin',
      async (metodo, caminho) => {
        const token = assinarTokenDeTeste(
          { sub: 'aaaaaaaaaaaaaaaaaaaaaaaa', papel: 'super_admin' },
          {
            segredo: configuracao.jwtSegredo,
            iat: Math.floor(relogio.agora().getTime() / 1000),
          },
        );

        erroDa(await painel(metodo, caminho, token), 403, 'ACESSO_NEGADO');
      },
    );
  });
});
