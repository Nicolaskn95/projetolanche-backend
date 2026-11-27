import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { EditarEntregador } from '../../../../../../src/modulos/entregadores/aplicacao/casos-de-uso/editar-entregador.caso-de-uso';
import { RepositorioEntregadoresMemoria } from '../../../../../apoio/repositorio-entregadores.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const JOAO = { nome: 'João', whatsapp: '11987654321' };
const NOVOS = { nome: 'José', whatsapp: '1133334444' };

describe('EditarEntregador (RF28, E4-3 a)', () => {
  let repositorio: RepositorioEntregadoresMemoria;
  let editar: EditarEntregador;

  beforeEach(() => {
    repositorio = new RepositorioEntregadoresMemoria();
    editar = new EditarEntregador(repositorio);
  });

  it('troca nome e whatsapp e mantém o ativo como estava', async () => {
    const ativo = await repositorio.inserir(ANA, JOAO);
    const inativo = await repositorio.inserir(ANA, JOAO);
    await repositorio.alterarAtivo(ANA, inativo.id, false);

    expect(await editar.executar(ANA, ativo.id, NOVOS)).toEqual({
      id: ativo.id,
      ...NOVOS,
      ativo: true,
    });
    expect(await editar.executar(ANA, inativo.id, NOVOS)).toEqual({
      id: inativo.id,
      ...NOVOS,
      ativo: false,
    });
  });

  it('entregador de outra loja ou inexistente: ENTREGADOR_NAO_ENCONTRADO, sem alterar', async () => {
    const deAna = await repositorio.inserir(ANA, JOAO);

    for (const id of [deAna.id, 'ffffffffffffffffffffffff']) {
      const erro: unknown = await editar.executar(BETO, id, NOVOS).then(
        () => undefined,
        (e: unknown) => e,
      );
      expect(erro).toBeInstanceOf(ErroAplicacao);
      expect((erro as ErroAplicacao).codigo).toBe('ENTREGADOR_NAO_ENCONTRADO');
    }
    expect(await repositorio.buscar(ANA, deAna.id)).toEqual(deAna);
  });
});
