import type { RepositorioPlanos } from '../../src/modulos/assinaturas/aplicacao/portas/repositorio-planos.porta';
import type {
  DadosPlano,
  Plano,
} from '../../src/modulos/assinaturas/dominio/plano';
import { proximoId } from './ids';

/** Repositório de planos em memória: lista na ordem de cadastro, como o repositório do MongoDB. */
export class RepositorioPlanosMemoria implements RepositorioPlanos {
  planos: Plano[] = [];

  listar(): Promise<Plano[]> {
    return Promise.resolve([...this.planos]);
  }

  obterPorId(planoId: string): Promise<Plano | null> {
    return Promise.resolve(this.planos.find((p) => p.id === planoId) ?? null);
  }

  inserir(dados: DadosPlano): Promise<Plano> {
    const plano = {
      id: proximoId(),
      ...dados,
      ativo: true,
      criadoEm: new Date(
        Date.UTC(2026, 0, 1, 0, 0, this.planos.length),
      ).toISOString(),
    };
    this.planos.push(plano);
    return Promise.resolve(plano);
  }

  atualizar(planoId: string, dados: DadosPlano): Promise<Plano | null> {
    return Promise.resolve(this.trocar(planoId, dados));
  }

  alterarAtivo(planoId: string, ativo: boolean): Promise<Plano | null> {
    return Promise.resolve(this.trocar(planoId, { ativo }));
  }

  private trocar(planoId: string, campos: Partial<Plano>): Plano | null {
    const atual = this.planos.find((p) => p.id === planoId);
    if (atual === undefined) return null;
    const novo = { ...atual, ...campos };
    this.planos = this.planos.map((p) => (p === atual ? novo : p));
    return novo;
  }
}
