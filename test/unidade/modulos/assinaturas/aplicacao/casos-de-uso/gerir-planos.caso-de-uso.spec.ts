import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { GerirPlanos } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/gerir-planos.caso-de-uso';
import { RepositorioPlanosMemoria } from '../../../../../apoio/repositorio-planos.memoria';

const INEXISTENTE = 'ffffffffffffffffffffffff';

async function erroDe(promessa: Promise<unknown>): Promise<ErroAplicacao> {
  const erro: unknown = await promessa.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return erro as ErroAplicacao;
}

describe('GerirPlanos (planos do SaaS, RF31)', () => {
  let gerir: GerirPlanos;

  beforeEach(() => {
    gerir = new GerirPlanos(new RepositorioPlanosMemoria());
  });

  it('RF31: o plano nasce ativo e entra na lista na ordem de cadastro', async () => {
    const basico = await gerir.criar({ nome: 'Básico', valorMensal: 4900 });
    const pro = await gerir.criar({ nome: 'Pro', valorMensal: 9900 });

    expect(basico).toMatchObject({
      nome: 'Básico',
      valorMensal: 4900,
      ativo: true,
    });
    expect((await gerir.listar()).planos).toEqual([basico, pro]);
  });

  it('aceita nomes repetidos', async () => {
    await gerir.criar({ nome: 'Básico', valorMensal: 4900 });
    await gerir.criar({ nome: 'Básico', valorMensal: 5900 });

    expect((await gerir.listar()).planos).toHaveLength(2);
  });

  it('aceite do RF31: o valor editado aparece na lista seguinte, sem mudar o ativo', async () => {
    const plano = await gerir.criar({ nome: 'Básico', valorMensal: 4900 });
    await gerir.alterarAtivo(plano.id, false);

    const editado = await gerir.editar(plano.id, {
      nome: 'Essencial',
      valorMensal: 5500,
    });

    expect(editado).toMatchObject({
      nome: 'Essencial',
      valorMensal: 5500,
      ativo: false,
    });
    expect((await gerir.listar()).planos).toEqual([editado]);
  });

  it('ativar e desativar repetidos devolvem o plano com o mesmo valor', async () => {
    const plano = await gerir.criar({ nome: 'Básico', valorMensal: 4900 });

    expect((await gerir.alterarAtivo(plano.id, false)).ativo).toBe(false);
    expect((await gerir.alterarAtivo(plano.id, false)).ativo).toBe(false);
    expect((await gerir.alterarAtivo(plano.id, true)).ativo).toBe(true);
    expect((await gerir.alterarAtivo(plano.id, true)).ativo).toBe(true);
  });

  it('plano inexistente: PLANO_NAO_ENCONTRADO ao editar e ao ativar', async () => {
    const dados = { nome: 'Básico', valorMensal: 4900 };

    expect((await erroDe(gerir.editar(INEXISTENTE, dados))).codigo).toBe(
      'PLANO_NAO_ENCONTRADO',
    );
    expect((await erroDe(gerir.alterarAtivo(INEXISTENTE, true))).codigo).toBe(
      'PLANO_NAO_ENCONTRADO',
    );
  });
});
