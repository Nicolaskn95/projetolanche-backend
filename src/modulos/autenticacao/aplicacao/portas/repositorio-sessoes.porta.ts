import type { SessaoNova } from '../../dominio/sessao';

export interface RepositorioSessoes {
  criar(sessao: SessaoNova): Promise<void>;
}

export const REPOSITORIO_SESSOES = Symbol('REPOSITORIO_SESSOES');
