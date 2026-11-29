import { CONFIGURACAO_PIX_PADRAO } from '../../../../../src/contratos';
import { ObterConfiguracaoPix } from '../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/obter-configuracao-pix.caso-de-uso';
import { SalvarConfiguracaoPix } from '../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/salvar-configuracao-pix.caso-de-uso';
import { RegistroFalso } from '../../../../apoio/registro.falso';
import { RepositorioConfiguracaoPixMemoria } from '../../../../apoio/repositorio-configuracao-pix.memoria';

describe('definição de PIX da plataforma (seção 11.40, E6-11 (a))', () => {
  let repositorio: RepositorioConfiguracaoPixMemoria;
  let registro: RegistroFalso;
  let obter: ObterConfiguracaoPix;
  let salvar: SalvarConfiguracaoPix;

  beforeEach(() => {
    repositorio = new RepositorioConfiguracaoPixMemoria();
    registro = new RegistroFalso();
    obter = new ObterConfiguracaoPix(repositorio);
    salvar = new SalvarConfiguracaoPix(repositorio, registro);
  });

  it('sem definição gravada, devolve CONFIGURACAO_PIX_PADRAO (comportamento da etapa 3)', async () => {
    expect(await obter.obter()).toEqual(CONFIGURACAO_PIX_PADRAO);
  });

  it('a leitura seguinte à gravação já traz o valor novo, e religar volta ao anterior', async () => {
    await salvar.executar({ ativo: false, provedor: 'mercado_pago' }, 'sa-1');
    expect(await obter.obter()).toEqual({
      ativo: false,
      provedor: 'mercado_pago',
    });

    await salvar.executar({ ativo: true, provedor: 'mercado_pago' }, 'sa-1');
    expect((await obter.obter()).ativo).toBe(true);
  });

  it('devolve o que gravou e repetir os mesmos valores é seguro (RNF10)', async () => {
    const entrada = { ativo: false, provedor: 'mercado_pago' } as const;

    expect(await salvar.executar(entrada, 'sa-1')).toEqual(entrada);
    expect(await salvar.executar(entrada, 'sa-1')).toEqual(entrada);
    expect(repositorio.configuracao).toEqual(entrada);
  });

  it('RNF13: registra a gravação com o sub do Super Admin', async () => {
    await salvar.executar({ ativo: false, provedor: 'mercado_pago' }, 'sa-42');

    expect(registro.infos).toEqual([
      '{"superAdminId":"sa-42","mensagem":"PIX da plataforma: ativo false, provedor mercado_pago."}',
    ]);
  });
});
