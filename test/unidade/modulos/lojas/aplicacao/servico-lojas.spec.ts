import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoLojas } from '../../../../../src/modulos/lojas/aplicacao/servico-lojas';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import { RepositorioLojasMemoria } from '../../../../apoio/repositorio-lojas.memoria';

describe('ServicoLojas (porta oferecida aos outros módulos)', () => {
  let repositorio: RepositorioLojasMemoria;
  let servico: ServicoLojas;

  beforeEach(() => {
    repositorio = new RepositorioLojasMemoria();
    servico = new ServicoLojas(repositorio);
  });

  it('cria a loja com os padrões da loja nova e devolve id, nome, slug e quando foi criada', async () => {
    const resumo = await servico.criar({ nome: 'Lanche do Zé', slug: 'ze' });

    expect(resumo).toEqual({
      id: repositorio.lojas[0].id,
      nome: 'Lanche do Zé',
      slug: 'ze',
      criadoEm: repositorio.criadaEm,
    });
    expect(repositorio.lojas[0]).toMatchObject({
      situacao: 'teste',
      corPrincipal: '#C2410C',
    });
  });

  it('repassa SLUG_INDISPONIVEL quando o slug já é de outra loja', async () => {
    await servico.criar({ nome: 'Primeira', slug: 'ze' });

    const erro: unknown = await servico
      .criar({ nome: 'Segunda', slug: 'ze' })
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect(erro).toMatchObject({
      codigo: 'SLUG_INDISPONIVEL',
      detalhes: [{ campo: 'slug' }],
    });
  });

  it('lê nome e slug só da loja do tenantId pedido', async () => {
    const primeira = await servico.criar({
      nome: 'Primeira',
      slug: 'primeira',
    });
    const segunda = await servico.criar({ nome: 'Segunda', slug: 'segunda' });

    expect(await servico.obterResumo(primeira.id)).toEqual({
      id: primeira.id,
      nome: 'Primeira',
      slug: 'primeira',
    });
    expect(await servico.obterResumo(segunda.id)).toMatchObject({
      id: segunda.id,
    });
  });

  it('devolve null para um tenantId sem loja', async () => {
    expect(
      await servico.obterResumo(tenantIdDe('ffffffffffffffffffffffff')),
    ).toBeNull();
  });
});
