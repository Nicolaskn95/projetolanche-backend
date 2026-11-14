/** Caixa de entrada do Mailpit do docker-compose (ARQUITETURA.md, seção 1.2), lida pela API dele. */
const MAILPIT_API = 'http://localhost:8025/api/v1';

export interface EmailRecebido {
  readonly de: string;
  readonly para: string[];
  readonly assunto: string;
  readonly texto: string;
}

interface ResumoMailpit {
  ID: string;
}

interface MensagemMailpit {
  From: { Address: string };
  To: { Address: string }[];
  Subject: string;
  Text: string;
}

const consultaPara = (para: string) =>
  `query=${encodeURIComponent(`to:"${para}"`)}`;

async function idsPara(para: string): Promise<string[]> {
  const resposta = await fetch(`${MAILPIT_API}/search?${consultaPara(para)}`);
  const corpo = (await resposta.json()) as { messages: ResumoMailpit[] };
  return corpo.messages.map((mensagem) => mensagem.ID);
}

async function lerEmail(id: string): Promise<EmailRecebido> {
  const resposta = await fetch(`${MAILPIT_API}/message/${id}`);
  const mensagem = (await resposta.json()) as MensagemMailpit;
  return {
    de: mensagem.From.Address,
    para: mensagem.To.map((destino) => destino.Address),
    assunto: mensagem.Subject,
    texto: mensagem.Text,
  };
}

/** E-mails recebidos pelo destinatário, do mais novo para o mais antigo. */
export async function emailsPara(para: string): Promise<EmailRecebido[]> {
  return Promise.all((await idsPara(para)).map(lerEmail));
}

/** Apaga só os e-mails do destinatário, para não mexer nos de outros testes. */
export async function apagarEmailsPara(para: string): Promise<void> {
  await fetch(`${MAILPIT_API}/search?${consultaPara(para)}`, {
    method: 'DELETE',
  });
}

/** Espera o e-mail chegar (o envio passa pela fila), até `limiteMs`. */
export async function esperarEmailPara(
  para: string,
  limiteMs = 10_000,
): Promise<EmailRecebido> {
  const fim = Date.now() + limiteMs;
  while (Date.now() < fim) {
    const [maisNovo] = await emailsPara(para);
    if (maisNovo !== undefined) return maisNovo;
    await new Promise((resolver) => setTimeout(resolver, 100));
  }
  throw new Error(`Nenhum e-mail chegou para ${para} em ${limiteMs} ms.`);
}
