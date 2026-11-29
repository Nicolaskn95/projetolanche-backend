import type {
  LojaParaAdministracao,
  LojasParaAdministracao,
} from '../../src/modulos/lojas/aplicacao/portas/lojas-para-administracao.porta';
import type { SituacaoLoja } from '../../src/modulos/lojas/dominio/loja';
import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { PosicaoCursor } from '../../src/compartilhado/paginacao/cursor';
import { paginaEmMemoria } from './pagina-em-memoria';

/** Lojas em memória para a porta `LojasParaAdministracao`, na ordem da consulta do MongoDB. */
export class LojasParaAdministracaoMemoria implements LojasParaAdministracao {
  lojas: LojaParaAdministracao[] = [];

  /** Quantas vezes `listarPagina` foi chamado. */
  consultas = 0;

  listarPagina(
    depoisDe: PosicaoCursor | null,
    limite: number,
  ): Promise<readonly LojaParaAdministracao[]> {
    this.consultas += 1;
    const comId = this.lojas.map((loja) => ({ ...loja, id: loja.tenantId }));
    return Promise.resolve(
      paginaEmMemoria(comId, (l) => l.criadoEm, depoisDe, limite).map(
        ({ id: _id, ...loja }) => loja,
      ),
    );
  }

  obter(tenantId: TenantId): Promise<LojaParaAdministracao | null> {
    return Promise.resolve(
      this.lojas.find((loja) => loja.tenantId === tenantId) ?? null,
    );
  }

  contarPorSituacao(): Promise<Record<SituacaoLoja, number>> {
    const contagem = { teste: 0, ativa: 0, inadimplente: 0, bloqueada: 0 };
    for (const { situacao } of this.lojas) contagem[situacao] += 1;
    return Promise.resolve(contagem);
  }

  listarIdsPorSituacao(situacao: SituacaoLoja): Promise<readonly TenantId[]> {
    return Promise.resolve(
      this.lojas.filter((l) => l.situacao === situacao).map((l) => l.tenantId),
    );
  }
}
