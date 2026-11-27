import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { ConexaoWhatsappLoja } from '../../lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
import { numeroParaEnvio } from '../dominio/numero-whatsapp';
import type {
  EnvioWhatsapp,
  ResultadoEnvioWhatsapp,
} from './portas/envio-whatsapp.porta';
import {
  Indisponivel,
  InstanciaDesconectada,
  InstanciaInexistente,
  NumeroInvalido,
  type ProvedorWhatsapp,
} from './portas/provedor-whatsapp.porta';

/**
 * Envia o texto pela instância da loja (RF07). Loja fora de `conectado` não chama o provedor
 * (RF30); os erros esperados do provedor viram resultado tipado (RNF04).
 */
export class ServicoEnvioWhatsapp implements EnvioWhatsapp {
  constructor(
    private readonly lojas: ConexaoWhatsappLoja,
    private readonly provedor: ProvedorWhatsapp,
  ) {}

  async enviar(
    tenantId: TenantId,
    telefone: string,
    texto: string,
  ): Promise<ResultadoEnvioWhatsapp> {
    const loja = await this.lojas.obter(tenantId);
    if (loja?.situacao !== 'conectado' || loja.instancia === null) {
      return 'sem_conexao';
    }
    const numero = numeroParaEnvio(telefone);
    if (numero === null) return 'numero_invalido';
    try {
      await this.provedor.enviarTexto(loja.instancia, numero, texto);
      return 'enviada';
    } catch (erro) {
      return resultadoDoErro(erro);
    }
  }
}

function resultadoDoErro(erro: unknown): ResultadoEnvioWhatsapp {
  if (erro instanceof NumeroInvalido) return 'numero_invalido';
  if (
    erro instanceof InstanciaDesconectada ||
    erro instanceof InstanciaInexistente
  ) {
    return 'sem_conexao';
  }
  if (erro instanceof Indisponivel) return 'indisponivel';
  throw erro;
}
