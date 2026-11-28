import {
  LOJAS_POR_PAGINA,
  VarrerAssinaturas,
} from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/varrer-assinaturas.caso-de-uso';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { RepositorioAssinaturasMemoria } from '../../../../../apoio/repositorio-assinaturas.memoria';
import { SituacaoLojaMemoria } from '../../../../../apoio/situacao-loja.memoria';

const CRIADA = new Date('2026-11-01T12:00:00.000Z');
const idDe = (n: number) => n.toString(16).padStart(24, '0');

describe('VarrerAssinaturas (RF32, seção 11.37)', () => {
  let lojas: SituacaoLojaMemoria;
  let assinaturas: RepositorioAssinaturasMemoria;
  let erros: string[];
  let varrer: VarrerAssinaturas;

  beforeEach(() => {
    lojas = new SituacaoLojaMemoria();
    assinaturas = new RepositorioAssinaturasMemoria();
    erros = [];
    varrer = new VarrerAssinaturas(lojas, assinaturas, {
      error: (mensagem) => erros.push(mensagem),
    });
  });

  it('cria a assinatura em teste das lojas que não têm e, rodada de novo, não cria nada', async () => {
    lojas.incluir(idDe(1), CRIADA);
    lojas.incluir(idDe(2), new Date('2026-11-03T00:00:00.000Z'));

    expect(await varrer.executar()).toBe(2);
    expect(assinaturas.assinaturas.map((a) => a.fimTeste)).toEqual([
      new Date('2026-11-08T12:00:00.000Z'),
      new Date('2026-11-10T00:00:00.000Z'),
    ]);
    expect(await varrer.executar()).toBe(0);
    expect(assinaturas.assinaturas).toHaveLength(2);
  });

  it('não mexe na assinatura que já existe', async () => {
    const ana = lojas.incluir(idDe(1), CRIADA);
    await assinaturas.criarEmTeste(ana, new Date('2026-10-01T00:00:00.000Z'));

    expect(await varrer.executar()).toBe(0);
    expect(assinaturas.assinaturas[0].fimTeste).toEqual(
      new Date('2026-10-08T00:00:00.000Z'),
    );
  });

  it('lê as lojas em páginas e confere todas', async () => {
    const total = LOJAS_POR_PAGINA * 2 + 1;
    for (let n = 1; n <= total; n += 1) lojas.incluir(idDe(n), CRIADA);

    expect(await varrer.executar()).toBe(total);
  });

  it('uma página cheia e a seguinte vazia termina sem repetir', async () => {
    for (let n = 1; n <= LOJAS_POR_PAGINA; n += 1)
      lojas.incluir(idDe(n), CRIADA);

    expect(await varrer.executar()).toBe(LOJAS_POR_PAGINA);
  });

  it('o erro de uma loja vai para o log com o tenantId e não impede as outras', async () => {
    lojas.incluir(idDe(1), CRIADA);
    lojas.incluir(idDe(2), CRIADA);
    const original = assinaturas.criarEmTeste.bind(assinaturas);
    assinaturas.criarEmTeste = (tenantId, criadoEm) =>
      tenantId === tenantIdDe(idDe(1))
        ? Promise.reject(new Error('banco fora'))
        : original(tenantId, criadoEm);

    expect(await varrer.executar()).toBe(1);
    expect(assinaturas.assinaturas.map((a) => a.tenantId)).toEqual([idDe(2)]);
    expect(erros).toEqual([
      `Falha ao criar a assinatura da loja ${idDe(1)}: banco fora`,
    ]);
  });
});
