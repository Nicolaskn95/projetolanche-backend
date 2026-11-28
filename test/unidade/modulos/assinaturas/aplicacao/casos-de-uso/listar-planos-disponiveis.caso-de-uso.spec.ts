import { ListarPlanosDisponiveis } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/listar-planos-disponiveis.caso-de-uso';
import { RepositorioPlanosMemoria } from '../../../../../apoio/repositorio-planos.memoria';

describe('ListarPlanosDisponiveis (RF32)', () => {
  it('traz só os planos ativos, na ordem de cadastro, sem ativo nem criadoEm', async () => {
    const repositorio = new RepositorioPlanosMemoria();
    const basico = await repositorio.inserir({
      nome: 'Básico',
      valorMensal: 4900,
    });
    const antigo = await repositorio.inserir({
      nome: 'Antigo',
      valorMensal: 1900,
    });
    const pro = await repositorio.inserir({ nome: 'Pro', valorMensal: 9900 });
    await repositorio.alterarAtivo(antigo.id, false);

    expect(await new ListarPlanosDisponiveis(repositorio).executar()).toEqual({
      planos: [
        { id: basico.id, nome: 'Básico', valorMensal: 4900 },
        { id: pro.id, nome: 'Pro', valorMensal: 9900 },
      ],
    });
  });
});
