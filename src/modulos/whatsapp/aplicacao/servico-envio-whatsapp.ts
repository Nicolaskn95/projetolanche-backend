import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { ConexaoWhatsappLoja } from '../../lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
import { numeroParaEnvio } from '../dominio/numero-whatsapp';
import { DIGITANDO_MS, type Sorteio } from '../dominio/ritmo-envio';
import type {
  EnvioWhatsapp,
  ResultadoEnvioWhatsapp,
} from './portas/envio-whatsapp.porta';
import type { NumerosSemWhatsapp } from './portas/numeros-sem-whatsapp.porta';
import {
  EnvioSemConfirmacao,
  Indisponivel,
  InstanciaDesconectada,
  InstanciaInexistente,
  NumeroInvalido,
  type ProvedorWhatsapp,
} from './portas/provedor-whatsapp.porta';

/**
 * Envia o texto pela instância da loja (RF07). Loja fora de `conectado` não chama o provedor
 * (RF30), nem número que ele já disse não ter WhatsApp; os erros esperados do provedor viram resultado tipado (RNF04).
 */
export class ServicoEnvioWhatsapp implements EnvioWhatsapp {
  constructor(
    private readonly lojas: ConexaoWhatsappLoja,
    private readonly provedor: ProvedorWhatsapp,
    private readonly semWhatsapp: NumerosSemWhatsapp,
    private readonly sortear: Sorteio,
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
    if (await this.semWhatsapp.contem(numero)) return 'numero_invalido';
    try {
      await this.provedor.enviarTexto(
        loja.instancia,
        numero,
        texto,
        this.sortear(DIGITANDO_MS),
      );
      return 'enviada';
    } catch (erro) {
      if (erro instanceof NumeroInvalido) {
        await this.semWhatsapp.registrar(numero);
      }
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
  if (erro instanceof EnvioSemConfirmacao) return 'sem_confirmacao';
  if (erro instanceof Indisponivel) return 'indisponivel';
  throw erro;
}
