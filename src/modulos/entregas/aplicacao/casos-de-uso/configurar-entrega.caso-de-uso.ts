import type {
  ConfiguracaoEntrega,
  FaixaDistancia,
  ModoEntrega,
} from '../../../../contratos';
import { naoAutenticado } from '../../../../compartilhado/autenticacao/erros-acesso';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type {
  ConfiguracaoEntregaGravada,
  ConfiguracaoEntregaLoja,
} from '../../../lojas/aplicacao/portas/configuracao-entrega-loja.porta';
import {
  faltasParaAtivarRaio,
  modoRaioIncompleto,
  raioDe,
} from '../../dominio/entrega-raio';

/**
 * Token ainda válido de loja que não existe mais: NAO_AUTENTICADO, para o front-end ir para o
 * login (como em `ConfigurarLoja`).
 */
function daSessao<T>(valor: T | null): T {
  if (valor === null) throw naoAutenticado();
  return valor;
}

function configuracaoDe(
  gravada: ConfiguracaoEntregaGravada,
): ConfiguracaoEntrega {
  return {
    modoEntrega: gravada.modoEntrega,
    pontoLoja: gravada.pontoLoja,
    faixas: [...gravada.faixas],
    raioMetros: raioDe(gravada.faixas),
  };
}

/**
 * Modo de entrega, faixas de distância e raio da loja da sessão (RF11; p2, p7, p11, p14, p17). As
 * faixas valem em qualquer modo; trocar o modo nunca apaga a configuração do outro (p14).
 */
export class ConfigurarEntrega {
  constructor(private readonly lojas: ConfiguracaoEntregaLoja) {}

  async obter(tenantId: TenantId): Promise<ConfiguracaoEntrega> {
    return configuracaoDe(daSessao(await this.lojas.obter(tenantId)));
  }

  async salvarFaixas(
    tenantId: TenantId,
    faixas: readonly FaixaDistancia[],
  ): Promise<ConfiguracaoEntrega> {
    return configuracaoDe(
      daSessao(await this.lojas.gravarFaixas(tenantId, faixas)),
    );
  }

  /** Para `raio`, sem o ponto da loja ou sem faixa: MODO_RAIO_INCOMPLETO, sem gravar nada. */
  async definirModo(
    tenantId: TenantId,
    modoEntrega: ModoEntrega,
  ): Promise<ConfiguracaoEntrega> {
    if (modoEntrega === 'raio') {
      const faltas = faltasParaAtivarRaio(
        daSessao(await this.lojas.obter(tenantId)),
      );
      if (faltas.length > 0) throw modoRaioIncompleto(faltas);
    }
    return configuracaoDe(
      daSessao(await this.lojas.gravarModo(tenantId, modoEntrega)),
    );
  }
}
