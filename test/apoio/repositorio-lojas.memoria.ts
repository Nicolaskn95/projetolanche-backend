import {
  tenantIdDe,
  type TenantId,
} from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioLojas } from '../../src/modulos/lojas/aplicacao/portas/repositorio-lojas.porta';
import { slugIndisponivel } from '../../src/modulos/lojas/dominio/erros-loja';
import type { Loja, LojaNova } from '../../src/modulos/lojas/dominio/loja';
import { proximoId } from './ids';

/** Repositório de lojas em memória, com o slug único como o índice do MongoDB. */
export class RepositorioLojasMemoria implements RepositorioLojas {
  readonly lojas: Loja[] = [];

  /** Chamado antes de cada gravação; o teste o usa para ver se ela ocorre dentro da transação. */
  aoGravar: () => void = () => undefined;

  inserir(loja: LojaNova): Promise<Loja> {
    this.aoGravar();
    if (this.lojas.some((existente) => existente.slug === loja.slug)) {
      return Promise.reject(slugIndisponivel());
    }
    const criada = { ...loja, id: tenantIdDe(proximoId()) };
    this.lojas.push(criada);
    return Promise.resolve(criada);
  }

  buscarPorId(tenantId: TenantId): Promise<Loja | null> {
    return Promise.resolve(
      this.lojas.find((loja) => loja.id === tenantId) ?? null,
    );
  }
}
