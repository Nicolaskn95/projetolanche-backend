import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import { ServicoCuponsParaPedido } from '../../../../../src/modulos/cupons/aplicacao/servico-cupons-para-pedido';
import { ValidarCupom } from '../../../../../src/modulos/cupons/aplicacao/casos-de-uso/validar-cupom.caso-de-uso';
import { RelogioFixo } from '../../../../apoio/relogio.fixo';
import { RepositorioCuponsMemoria } from '../../../../apoio/repositorio-cupons.memoria';
import { RepositorioUsosCupomMemoria } from '../../../../apoio/repositorio-usos-cupom.memoria';
import { ResolucaoTenantMemoria } from '../../../../apoio/resolucao-tenant.memoria';

const ENTRADA = { codigo: 'bemvindo', subtotal: 4000, whatsapp: null };

async function erroDe(promessa: Promise<unknown>): Promise<ErroAplicacao> {
  const erro: unknown = await promessa.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return erro as ErroAplicacao;
}

describe('ValidarCupom (RF18, seção 11.28)', () => {
  const lojas = new ResolucaoTenantMemoria();
  const ana = lojas.cadastrar('ana', 'aaaaaaaaaaaaaaaaaaaaaaaa');
  lojas.cadastrar('beto', 'bbbbbbbbbbbbbbbbbbbbbbbb');
  let repositorio: RepositorioCuponsMemoria;
  let usos: RepositorioUsosCupomMemoria;
  let validar: ValidarCupom;

  beforeEach(async () => {
    repositorio = new RepositorioCuponsMemoria();
    usos = new RepositorioUsosCupomMemoria();
    validar = new ValidarCupom(
      lojas,
      new ServicoCuponsParaPedido(repositorio, usos),
      new RelogioFixo(),
    );
    await repositorio.inserir(ana, {
      codigo: 'BEMVINDO',
      desconto: { tipo: 'valor_fixo', valor: 500 },
      validoAte: null,
      subtotalMinimo: 3000,
      limiteUsos: null,
      umUsoPorCliente: false,
    });
  });

  it('cupom válido devolve o código cadastrado e o desconto, sem importar as maiúsculas digitadas', async () => {
    expect(await validar.validar('ana', ENTRADA)).toEqual({
      codigo: 'BEMVINDO',
      desconto: 500,
    });
    expect(
      await validar.validar('ana', { ...ENTRADA, codigo: '  BemVindo ' }),
    ).toEqual({ codigo: 'BEMVINDO', desconto: 500 });
  });

  it('cupom que não vale lança CUPOM_INVALIDO com o motivo na mensagem e no campo codigo', async () => {
    const erro = await erroDe(
      validar.validar('ana', { ...ENTRADA, subtotal: 2250 }),
    );

    expect(erro.codigo).toBe('CUPOM_INVALIDO');
    expect(erro.message).toBe(
      'Este cupom vale para pedidos a partir de R$ 30,00. Faltam R$ 7,50.',
    );
    expect(erro.detalhes).toEqual([
      { campo: 'codigo', mensagem: erro.message },
    ]);
  });

  it('RNF14: o cupom da loja A não existe para a loja B', async () => {
    const erro = await erroDe(validar.validar('beto', ENTRADA));

    expect(erro.codigo).toBe('CUPOM_INVALIDO');
    expect(erro.message).toBe('Cupom não encontrado.');
  });

  it('slug sem loja lança LOJA_NAO_ENCONTRADA', async () => {
    expect((await erroDe(validar.validar('ninguem', ENTRADA))).codigo).toBe(
      'LOJA_NAO_ENCONTRADA',
    );
  });
});
