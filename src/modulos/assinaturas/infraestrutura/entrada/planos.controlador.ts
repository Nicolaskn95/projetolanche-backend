import { Controller } from '@nestjs/common';

import {
  rotaAlterarAtivoPlano,
  rotaCriarPlano,
  rotaEditarPlano,
  rotaListarPlanos,
  type AlterarAtivoPlanoEntrada,
  type ListaPlanos,
  type ParametrosPlano,
  type Plano,
  type SalvarPlanoEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { GerirPlanos } from '../../aplicacao/casos-de-uso/gerir-planos.caso-de-uso';

/** Rotas dos planos do Super Admin (RF31). Os planos são da plataforma: não há `tenantId`. */
@Controller()
export class PlanosControlador {
  constructor(private readonly gerir: GerirPlanos) {}

  @Rota(rotaListarPlanos)
  listar(): Promise<ListaPlanos> {
    return this.gerir.listar();
  }

  @Rota(rotaCriarPlano)
  criar(
    @Entrada(rotaCriarPlano, 'corpo') entrada: SalvarPlanoEntrada,
  ): Promise<Plano> {
    return this.gerir.criar(entrada);
  }

  @Rota(rotaEditarPlano)
  editar(
    @Entrada(rotaEditarPlano, 'parametros') { planoId }: ParametrosPlano,
    @Entrada(rotaEditarPlano, 'corpo') dados: SalvarPlanoEntrada,
  ): Promise<Plano> {
    return this.gerir.editar(planoId, dados);
  }

  @Rota(rotaAlterarAtivoPlano)
  alterarAtivo(
    @Entrada(rotaAlterarAtivoPlano, 'parametros') { planoId }: ParametrosPlano,
    @Entrada(rotaAlterarAtivoPlano, 'corpo')
    { ativo }: AlterarAtivoPlanoEntrada,
  ): Promise<Plano> {
    return this.gerir.alterarAtivo(planoId, ativo);
  }
}
