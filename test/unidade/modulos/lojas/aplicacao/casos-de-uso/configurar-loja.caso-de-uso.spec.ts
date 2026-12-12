import {
  lojaPainelSchema,
  type AtualizarDadosLojaEntrada,
  type HorariosSemana,
} from '../../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ConfigurarLoja } from '../../../../../../src/modulos/lojas/aplicacao/casos-de-uso/configurar-loja.caso-de-uso';
import {
  novaLoja,
  type Loja,
} from '../../../../../../src/modulos/lojas/dominio/loja';
import { gravacaoImagensEmMemoria } from '../../../../../apoio/gravacao-imagens.memoria';
import { RepositorioLojasMemoria } from '../../../../../apoio/repositorio-lojas.memoria';

const DADOS: AtualizarDadosLojaEntrada = {
  nome: 'Lanche da Ana Renovado',
  telefone: '11987654321',
  endereco: {
    cep: '01310100',
    logradouro: 'Avenida Paulista',
    numero: '1000',
    complemento: null,
    bairro: 'Bela Vista',
    cidade: 'São Paulo',
    uf: 'SP',
  },
};

const INEXISTENTE = tenantIdDe('ffffffffffffffffffffffff');
/** Token válido de loja que não existe mais: o front-end renova e vai para o login (seção 5.2). */
const NAO_AUTENTICADO = {
  codigo: 'NAO_AUTENTICADO',
  message: 'Entre de novo para continuar.',
};

function horarios(sexta: HorariosSemana['sexta']): HorariosSemana {
  return { ...novaLoja({ nome: 'x', slug: 'x' }).horarios, sexta };
}

describe('ConfigurarLoja (painel da loja, RF23 e RF12)', () => {
  let repositorio: RepositorioLojasMemoria;
  let configurar: ConfigurarLoja;
  let ana: Loja;
  let outra: Loja;

  beforeEach(async () => {
    repositorio = new RepositorioLojasMemoria();
    configurar = new ConfigurarLoja(
      repositorio,
      gravacaoImagensEmMemoria().gravacao,
    );
    ana = await repositorio.inserir(
      novaLoja({ nome: 'Lanche da Ana', slug: 'lanche-da-ana' }),
    );
    outra = await repositorio.inserir(
      novaLoja({ nome: 'Outra Loja', slug: 'outra-loja' }),
    );
  });

  describe('obter', () => {
    it('devolve a loja da sessão no formato do painel; a loja nova vem sem logo, telefone, endereço, pausa, pedido mínimo nem tempos', async () => {
      const loja = await configurar.obter(ana.id);

      expect(lojaPainelSchema.parse(loja)).toEqual(loja);
      expect(loja).toEqual({
        id: ana.id,
        nome: 'Lanche da Ana',
        slug: 'lanche-da-ana',
        logoUrl: null,
        corPrincipal: '#C2410C',
        padraoFundo: 'nenhum',
        estiloCabecalho: 'toldo',
        capaUrl: null,
        telefone: null,
        endereco: null,
        horarios: ana.horarios,
        pausada: false,
        pedidoMinimo: 0,
        tempoEstimadoEntregaMinutos: null,
        tempoEstimadoRetiradaMinutos: null,
        prazoAceiteMinutos: 15,
        faixasAceite: { percentualAmarelo: 20, percentualVermelho: 40 },
        modoEntrega: 'bairro',
        pontoLoja: null,
      });
    });

    it('devolve a URL pública do logo, montada a partir da chave gravada', async () => {
      await repositorio.substituirLogo(ana.id, `${ana.id}/logo/abc.webp`);

      expect((await configurar.obter(ana.id)).logoUrl).toBe(
        `http://imagens.teste/projetolanche/${ana.id}/logo/abc.webp`,
      );
      expect((await configurar.obter(outra.id)).logoUrl).toBeNull();
    });

    it('responde NAO_AUTENTICADO quando a loja da sessão não existe mais', async () => {
      await expect(configurar.obter(INEXISTENTE)).rejects.toMatchObject(
        NAO_AUTENTICADO,
      );
    });
  });

  describe('atualizar com os dados da loja', () => {
    it('substitui nome, telefone e endereço e mantém o slug e o resto', async () => {
      const loja = await configurar.atualizarDados(ana.id, DADOS);

      expect(loja).toEqual({
        ...(await configurar.obter(ana.id)),
        nome: 'Lanche da Ana Renovado',
        telefone: '11987654321',
        endereco: DADOS.endereco,
      });
      expect(loja.slug).toBe('lanche-da-ana');
      expect(repositorio.lojas[0]).toMatchObject({
        nome: 'Lanche da Ana Renovado',
        situacao: 'teste',
        corPrincipal: '#C2410C',
      });
    });

    it('não toca na loja de outro tenant', async () => {
      await configurar.atualizarDados(ana.id, DADOS);

      expect(await configurar.obter(outra.id)).toMatchObject({
        nome: 'Outra Loja',
        telefone: null,
        endereco: null,
      });
    });

    it('responde NAO_AUTENTICADO quando a loja da sessão não existe mais', async () => {
      await expect(
        configurar.atualizarDados(INEXISTENTE, DADOS),
      ).rejects.toMatchObject(NAO_AUTENTICADO);
    });
  });

  describe('atualizarDados e o Ponto da loja (RF11, p11, p12, S6-3)', () => {
    const PONTO = { latitude: -23.5614, longitude: -46.6559 };
    const OUTRO_PONTO = { latitude: -23.57, longitude: -46.66 };
    const OUTRO_ENDERECO = { ...DADOS.endereco, numero: '2000' };

    async function pontoDe(tenantId: TenantId) {
      return (await configurar.obter(tenantId)).pontoLoja;
    }

    it('com ponto, grava o endereço e o ponto juntos, em qualquer modo', async () => {
      await configurar.atualizarDados(ana.id, { ...DADOS, pontoLoja: PONTO });
      expect(await pontoDe(ana.id)).toEqual(PONTO);
      repositorio.lojas[0] = { ...repositorio.lojas[0], modoEntrega: 'raio' };

      const loja = await configurar.atualizarDados(ana.id, {
        ...DADOS,
        endereco: OUTRO_ENDERECO,
        pontoLoja: OUTRO_PONTO,
      });

      expect(loja.endereco).toEqual(OUTRO_ENDERECO);
      expect(loja.pontoLoja).toEqual(OUTRO_PONTO);
    });

    it('sem ponto e endereço igual, mantém o ponto (o complemento não conta)', async () => {
      await configurar.atualizarDados(ana.id, { ...DADOS, pontoLoja: PONTO });

      const loja = await configurar.atualizarDados(ana.id, {
        ...DADOS,
        nome: 'Outro nome',
        endereco: { ...DADOS.endereco, complemento: 'Sala 3' },
        pontoLoja: null,
      });

      expect(loja.nome).toBe('Outro nome');
      expect(loja.endereco?.complemento).toBe('Sala 3');
      expect(loja.pontoLoja).toEqual(PONTO);
    });

    it('sem ponto e endereço mudado no modo raio: PONTO_LOJA_OBRIGATORIO, nada gravado', async () => {
      await configurar.atualizarDados(ana.id, { ...DADOS, pontoLoja: PONTO });
      repositorio.lojas[0] = { ...repositorio.lojas[0], modoEntrega: 'raio' };
      const antes = await configurar.obter(ana.id);

      const erro: unknown = await configurar
        .atualizarDados(ana.id, {
          ...DADOS,
          nome: 'Novo',
          endereco: OUTRO_ENDERECO,
        })
        .catch((e: unknown) => e);

      expect(erro).toMatchObject({
        codigo: 'PONTO_LOJA_OBRIGATORIO',
        detalhes: [{ campo: 'pontoLoja' }],
      });
      expect(await configurar.obter(ana.id)).toEqual(antes);
    });

    it('sem ponto e endereço mudado no modo bairro: grava o endereço e apaga o ponto', async () => {
      await configurar.atualizarDados(ana.id, { ...DADOS, pontoLoja: PONTO });

      const loja = await configurar.atualizarDados(ana.id, {
        ...DADOS,
        endereco: OUTRO_ENDERECO,
      });

      expect(loja.endereco).toEqual(OUTRO_ENDERECO);
      expect(loja.pontoLoja).toBeNull();
    });

    it('primeiro endereço no modo bairro, sem ponto: grava com ponto nulo', async () => {
      const loja = await configurar.atualizarDados(ana.id, DADOS);
      expect(loja.endereco).toEqual(DADOS.endereco);
      expect(loja.pontoLoja).toBeNull();
    });

    it('não toca o ponto da loja de outro tenant (RNF01)', async () => {
      await configurar.atualizarDados(outra.id, { ...DADOS, pontoLoja: PONTO });
      await configurar.atualizarDados(ana.id, {
        ...DADOS,
        endereco: OUTRO_ENDERECO,
      });
      expect(await pontoDe(outra.id)).toEqual(PONTO);
    });
  });

  describe('atualizarHorarios', () => {
    it('substitui a semana inteira', async () => {
      const semana = horarios([
        { abertura: '11:00', fechamento: '14:00' },
        { abertura: '18:00', fechamento: '02:00' },
      ]);

      const loja = await configurar.atualizarHorarios(ana.id, {
        horarios: semana,
      });

      expect(loja.horarios).toEqual(semana);
      expect((await configurar.obter(ana.id)).horarios).toEqual(semana);
      expect((await configurar.obter(outra.id)).horarios).toEqual(
        outra.horarios,
      );
    });

    it('recusa faixas sobrepostas com HORARIOS_SOBREPOSTOS e não grava nada', async () => {
      const erro: unknown = await configurar
        .atualizarHorarios(ana.id, {
          horarios: horarios([
            { abertura: '11:00', fechamento: '15:00' },
            { abertura: '14:00', fechamento: '18:00' },
          ]),
        })
        .catch((e: unknown) => e);

      expect(erro).toBeInstanceOf(ErroAplicacao);
      expect(erro).toMatchObject({
        codigo: 'HORARIOS_SOBREPOSTOS',
        detalhes: [
          { campo: 'horarios.sexta.0' },
          { campo: 'horarios.sexta.1' },
        ],
      });
      expect((await configurar.obter(ana.id)).horarios).toEqual(ana.horarios);
    });

    it('responde NAO_AUTENTICADO quando a loja da sessão não existe mais', async () => {
      await expect(
        configurar.atualizarHorarios(INEXISTENTE, { horarios: ana.horarios }),
      ).rejects.toMatchObject(NAO_AUTENTICADO);
    });
  });

  describe('atualizar com a cor principal', () => {
    it('troca só a cor principal', async () => {
      const loja = await configurar.atualizar(ana.id, {
        corPrincipal: '#1D4ED8',
      });

      expect(loja).toEqual({
        ...(await configurar.obter(ana.id)),
        corPrincipal: '#1D4ED8',
      });
      expect(loja.nome).toBe('Lanche da Ana');
      expect((await configurar.obter(outra.id)).corPrincipal).toBe('#C2410C');
    });

    it('responde NAO_AUTENTICADO quando a loja da sessão não existe mais', async () => {
      await expect(
        configurar.atualizar(INEXISTENTE, { corPrincipal: '#1D4ED8' }),
      ).rejects.toMatchObject(NAO_AUTENTICADO);
    });
  });

  describe('atualizar com o estilo do cabeçalho (RF36)', () => {
    it('troca só o estilo, sem tocar nas outras lojas', async () => {
      const loja = await configurar.atualizar(ana.id, {
        estiloCabecalho: 'compacto',
      });

      expect(loja).toEqual({
        ...(await configurar.obter(ana.id)),
        estiloCabecalho: 'compacto',
      });
      expect(loja.padraoFundo).toBe('nenhum');
      expect((await configurar.obter(outra.id)).estiloCabecalho).toBe('toldo');
    });
  });

  describe('atualizar com o padrão de fundo (RF35)', () => {
    it('troca só o padrão de fundo, sem tocar nas outras lojas', async () => {
      const loja = await configurar.atualizar(ana.id, {
        padraoFundo: 'bolinhas',
      });

      expect(loja).toEqual({
        ...(await configurar.obter(ana.id)),
        padraoFundo: 'bolinhas',
      });
      expect(loja.corPrincipal).toBe('#C2410C');
      expect((await configurar.obter(outra.id)).padraoFundo).toBe('nenhum');
    });
  });

  describe('atualizar com a pausa (RF24)', () => {
    it('pausa e retoma, devolvendo a loja inteira com o estado novo', async () => {
      const pausada = await configurar.atualizar(ana.id, { pausada: true });

      expect(pausada).toEqual({
        ...(await configurar.obter(ana.id)),
        pausada: true,
      });
      expect(pausada.pausada).toBe(true);
      expect((await configurar.obter(outra.id)).pausada).toBe(false);

      const retomada = await configurar.atualizar(ana.id, { pausada: false });

      expect(retomada).toEqual({ ...pausada, pausada: false });
    });

    it('responde NAO_AUTENTICADO quando a loja da sessão não existe mais', async () => {
      await expect(
        configurar.atualizar(INEXISTENTE, { pausada: true }),
      ).rejects.toMatchObject(NAO_AUTENTICADO);
    });
  });

  describe('atualizar com as regras de pedido (RF25)', () => {
    const REGRAS = {
      pedidoMinimo: 2500,
      tempoEstimadoEntregaMinutos: 45,
      tempoEstimadoRetiradaMinutos: 20,
    };

    it('substitui o pedido mínimo e os dois tempos e mantém o resto da loja', async () => {
      await configurar.atualizarDados(ana.id, DADOS);
      const antes = await configurar.obter(ana.id);

      const loja = await configurar.atualizar(ana.id, REGRAS);

      expect(loja).toEqual({ ...antes, ...REGRAS });
      expect(await configurar.obter(ana.id)).toEqual(loja);
      expect(await configurar.obter(outra.id)).toMatchObject({
        pedidoMinimo: 0,
        tempoEstimadoEntregaMinutos: null,
        tempoEstimadoRetiradaMinutos: null,
      });
    });

    it('aceita voltar os tempos para não informado e o mínimo para zero', async () => {
      await configurar.atualizar(ana.id, REGRAS);

      const loja = await configurar.atualizar(ana.id, {
        pedidoMinimo: 0,
        tempoEstimadoEntregaMinutos: null,
        tempoEstimadoRetiradaMinutos: null,
      });

      expect(loja).toMatchObject({
        pedidoMinimo: 0,
        tempoEstimadoEntregaMinutos: null,
        tempoEstimadoRetiradaMinutos: null,
      });
    });

    it('responde NAO_AUTENTICADO quando a loja da sessão não existe mais', async () => {
      await expect(
        configurar.atualizar(INEXISTENTE, REGRAS),
      ).rejects.toMatchObject(NAO_AUTENTICADO);
    });
  });

  describe('atualizar o prazo de aceite (RF37)', () => {
    it('substitui o prazo da loja da sessão e mantém o resto, sem tocar em outra loja', async () => {
      const antes = await configurar.obter(ana.id);

      const loja = await configurar.atualizar(ana.id, {
        prazoAceiteMinutos: 30,
      });

      expect(loja).toEqual({ ...antes, prazoAceiteMinutos: 30 });
      expect((await configurar.obter(outra.id)).prazoAceiteMinutos).toBe(15);
    });

    it('responde NAO_AUTENTICADO quando a loja da sessão não existe mais', async () => {
      await expect(
        configurar.atualizar(INEXISTENTE, { prazoAceiteMinutos: 30 }),
      ).rejects.toMatchObject(NAO_AUTENTICADO);
    });
  });
  describe('atualizar as faixas da coluna Novo (item 14)', () => {
    it('substitui as faixas da loja da sessão e mantém o resto, sem tocar em outra loja', async () => {
      const antes = await configurar.obter(ana.id);
      const faixasAceite = { percentualAmarelo: 0, percentualVermelho: 99 };

      const loja = await configurar.atualizar(ana.id, { faixasAceite });

      expect(loja).toEqual({ ...antes, faixasAceite });
      expect((await configurar.obter(outra.id)).faixasAceite).toEqual({
        percentualAmarelo: 20,
        percentualVermelho: 40,
      });
    });

    it('responde NAO_AUTENTICADO quando a loja da sessão não existe mais', async () => {
      await expect(
        configurar.atualizar(INEXISTENTE, {
          faixasAceite: { percentualAmarelo: 10, percentualVermelho: 50 },
        }),
      ).rejects.toMatchObject(NAO_AUTENTICADO);
    });
  });
});
