import { ServicoLojas } from '../../../../../src/modulos/lojas/aplicacao/servico-lojas';
import { MontagemEmailAutenticacao } from '../../../../../src/modulos/autenticacao/aplicacao/montagem-email-autenticacao';
import {
  autenticacaoEmMemoria,
  URL_FRONTEND_TESTE,
} from '../../../../apoio/autenticacao-em-memoria';
import { RelogioFixo } from '../../../../apoio/relogio.fixo';

/** 15:30 de São Paulo de 10/12/2026 e, 3 dias depois, o bloqueio. */
const VENCIMENTO = '2026-12-10T18:30:00.000Z';
const BLOQUEIO = '2026-12-13T18:30:00.000Z';
const ANTES_DO_BLOQUEIO = new Date('2026-12-11T03:00:00.000Z');

const CONSEQUENCIA =
  'Sem o pagamento confirmado até lá, a loja será bloqueada: o cardápio continua visível, mas a loja não recebe pedidos e o painel fica somente leitura até o pagamento.';

describe('MontagemEmailAutenticacao (fila envio-email, seção 11.37)', () => {
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;
  let relogio: RelogioFixo;
  let montagem: MontagemEmailAutenticacao;
  let tenantId: string;

  const aviso = (tipo: string) => ({
    tenantId,
    tipo,
    vencimentoEm: VENCIMENTO,
    bloqueioEm: BLOQUEIO,
  });

  beforeEach(async () => {
    mundo = autenticacaoEmMemoria();
    relogio = new RelogioFixo(ANTES_DO_BLOQUEIO);
    montagem = new MontagemEmailAutenticacao(
      mundo.usuarios,
      new ServicoLojas(mundo.lojas),
      relogio,
      URL_FRONTEND_TESTE,
    );
    ({ tenantId } = await mundo.contasLojista.criarSemSenha({
      nome: 'Bia Souza',
      email: 'bia@example.com',
      nomeLoja: 'Lanche da Bia',
      slug: 'lanche-da-bia',
    }));
  });

  it('os outros jobs levam a mensagem pronta', async () => {
    const mensagem = { para: 'a@example.com', assunto: 'x', texto: 'y' };

    expect(
      await montagem.montar('redefinicao-senha', { tenantId: null, mensagem }),
    ).toBe(mensagem);
  });

  it('teste_vencido: para o lojista da loja, com o fim do teste e a data do bloqueio', async () => {
    expect(
      await montagem.montar('aviso-assinatura', aviso('teste_vencido')),
    ).toEqual({
      para: 'bia@example.com',
      assunto: 'Seu teste grátis terminou',
      texto: `O teste grátis da loja Lanche da Bia terminou em 10/12/2026 às 15:30. Assine um plano em ${URL_FRONTEND_TESTE}/painel/assinatura até 13/12/2026 às 15:30. ${CONSEQUENCIA}`,
    });
  });

  it('mensalidade_nao_paga: o vencimento da mensalidade e a data do bloqueio', async () => {
    expect(
      await montagem.montar('aviso-assinatura', aviso('mensalidade_nao_paga')),
    ).toEqual({
      para: 'bia@example.com',
      assunto: 'Mensalidade em aberto',
      texto: `A mensalidade da loja Lanche da Bia de 10/12/2026 às 15:30 não foi paga. Regularize em ${URL_FRONTEND_TESTE}/painel/assinatura até 13/12/2026 às 15:30. ${CONSEQUENCIA}`,
    });
  });

  it('montado no instante do bloqueio ou depois: a loja está bloqueada desde a data', async () => {
    relogio = new RelogioFixo(new Date(BLOQUEIO));
    montagem = new MontagemEmailAutenticacao(
      mundo.usuarios,
      new ServicoLojas(mundo.lojas),
      relogio,
      URL_FRONTEND_TESTE,
    );

    const mensagem = await montagem.montar(
      'aviso-assinatura',
      aviso('mensalidade_nao_paga'),
    );

    expect(mensagem?.texto).toMatch(
      / A loja está bloqueada desde 13\/12\/2026 às 15:30: o cardápio continua visível, mas a loja não recebe pedidos e o painel fica somente leitura até o pagamento\.$/,
    );
  });

  it('loja que não existe: nenhuma mensagem', async () => {
    tenantId = 'cccccccccccccccccccccccc';

    expect(
      await montagem.montar('aviso-assinatura', aviso('teste_vencido')),
    ).toBeNull();
  });

  it('loja sem lojista: nenhuma mensagem', async () => {
    mundo.usuarios.usuarios = [];

    expect(
      await montagem.montar('aviso-assinatura', aviso('teste_vencido')),
    ).toBeNull();
  });

  it('lojista sem a loja: nenhuma mensagem', async () => {
    mundo.lojas.lojas = [];

    expect(
      await montagem.montar('aviso-assinatura', aviso('teste_vencido')),
    ).toBeNull();
  });
});
