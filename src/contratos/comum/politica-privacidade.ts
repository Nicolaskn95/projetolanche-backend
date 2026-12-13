/**
 * Etapa 7 - Política de privacidade no checkout (RNF09: "O checkout deve exibir a política de privacidade";
 * resposta E7-4 (a), seção 12.12).
 *
 * Um texto único da plataforma, fornecido pelo dono, exibido na página `/<slug>/privacidade` com o nome e o
 * telefone da loja como controladora (dados de `cardapioPublico.loja`, sem rota nova). O checkout leva o link
 * "Política de privacidade" ao lado do aviso de mensagens (E4-6 (b)), sem caixa de aceite; o corpo de
 * `rotaCriarPedido` não muda.
 *
 * `TEXTO_POLITICA_PRIVACIDADE`: texto aprovado pelo dono em 30/11 e, com a entrega por raio e o PagBank (R6-7, R5-7),
 * em 12/12. Notas para revisão jurídica em `docs/politica-privacidade-rascunho.md` e
 * `docs/politica-privacidade-raio-e-pagbank.md`. Sem telefone da loja (E7-10 (a)), a linha com `MARCADOR_TELEFONE_LOJA` não aparece.
 *
 * Regras completas: ARQUITETURA.md, seção 11.46 (arquitetura/contratos-etapa-7.md).
 */

/** Segundo trecho do caminho da página: `/<slug>/privacidade`. Não muda `AREAS_DA_PLATAFORMA`. */
export const CAMINHO_POLITICA_PRIVACIDADE = 'privacidade';

/** Texto do link no checkout. */
export const ROTULO_LINK_POLITICA_PRIVACIDADE = 'Política de privacidade';

/**
 * Marcadores que o texto do dono usa onde indicar a loja controladora. A troca pelos dados da loja é feita
 * por função pura do front-end (`utilitarios/`), não aqui (os contratos não declaram funções).
 */
export const MARCADOR_NOME_LOJA = '{{nomeLoja}}';
export const MARCADOR_TELEFONE_LOJA = '{{telefoneLoja}}';

/**
 * Texto da política (Markdown simples: títulos `##`/`###`, listas, negrito e uma tabela). Os marcadores acima são
 * trocados pelos dados da loja; a linha inteira com `MARCADOR_TELEFONE_LOJA` sai quando a loja não tem telefone.
 */
export const TEXTO_POLITICA_PRIVACIDADE = `## Política de privacidade

Esta política explica como os seus dados são tratados quando você faz um pedido na loja **{{nomeLoja}}** por este cardápio digital. Ela segue a Lei Geral de Proteção de Dados (Lei nº 13.709/2018, a LGPD).

### 1. Quem trata os seus dados

- **A loja {{nomeLoja}}** é a **controladora**: é ela quem recebe o seu pedido e decide como usar os seus dados.
- **A plataforma de cardápio digital** é a **operadora**: guarda e processa os dados em nome da loja, só para o pedido funcionar.

Telefone da loja: {{telefoneLoja}}

### 2. Quais dados são tratados

**Dados que você informa no pedido:**
- nome;
- WhatsApp;
- endereço de entrega, quando o pedido é para entrega;
- observações dos itens, como "sem cebola";
- ponto de entrega no mapa, nas lojas que calculam a entrega pela distância: é o local do endereço que você digitou ou, se ele não for achado com precisão, o que você marcar no mapa. Fica guardado junto com o endereço;
- localização do seu aparelho, só se você tocar em "Usar minha localização" e autorizar no navegador: serve só para preencher o seu endereço. Não acompanhamos nem guardamos a localização do aparelho;
- CPF, só quando você paga com PIX e o serviço de pagamento da loja exige (hoje, o PagBank): ele vai para esse serviço gerar o PIX e não fica guardado neste sistema.

**Dados gerados pelo uso:**
- histórico dos seus pedidos nesta loja: itens, valores, forma de pagamento, status e datas;
- código do pedido, que vai no link de acompanhamento;
- endereço IP do seu aparelho, guardado por pouco tempo;
- CEP digitado, consultado num serviço público de CEP.

**Dados que não tratamos:**
- dados de cartão: o pagamento em cartão é feito na entrega, na maquininha da loja;
- no PIX pelo Mercado Pago, os seus dados pessoais não são enviados ao serviço de pagamento;
- voz ou documentos, exceto o CPF no caso acima.

### 3. Para que os dados são usados

| Finalidade | Dados usados |
| --- | --- |
| Preparar e entregar o pedido | nome, WhatsApp, endereço, ponto de entrega, observações, itens |
| Enviar mensagens sobre o pedido pelo WhatsApp (recebido, confirmado, em preparo, saiu para entrega, concluído, recusado ou cancelado) | nome, WhatsApp, código do pedido |
| Mostrar à loja o seu histórico de pedidos | histórico de pedidos |
| Aplicar as regras dos cupons, como "um uso por cliente" | WhatsApp |
| Preencher o endereço a partir do CEP | CEP |
| Localizar o endereço no mapa, medir a distância até a loja e calcular a taxa de entrega | endereço, ponto de entrega e, se você autorizar, localização do aparelho |
| Mostrar o mapa na tela | endereço IP e região do mapa que você está vendo |
| Gerar o PIX quando o serviço de pagamento exige | nome e CPF |
| Proteger o sistema contra excesso de acessos | endereço IP |

Não vendemos os seus dados, não os usamos para propaganda e não fazemos perfil de consumo.

### 4. Bases legais

- **Execução do contrato** (art. 7º, V): preparar, entregar e acompanhar o pedido que você fez, inclusive as mensagens sobre ele.
- **Legítimo interesse** (art. 7º, IX): proteger o sistema contra excesso de acessos e manter o histórico de pedidos da loja.
- **Cumprimento de obrigação legal** (art. 7º, II): guardar os registros que a lei exigir.

### 5. Armazenamento no seu aparelho

Este site **não usa cookies de propaganda nem de análise**. Para você não precisar digitar tudo de novo, o seu nome, o WhatsApp, os endereços com o ponto de entrega e o carrinho ficam guardados **no navegador do seu aparelho**, separados por loja. Você pode apagá-los limpando os dados do site nas configurações do navegador.

### 6. Com quem os dados são compartilhados

- **Hospedagem e banco de dados:** os serviços contratados pela plataforma guardam os dados.
- **WhatsApp:** as mensagens de status do pedido saem por ele.
- **Serviço público de CEP:** recebe só o CEP digitado.
- **Serviço de mapas (Geoapify):** nas lojas que calculam a entrega pela distância, recebe o endereço, o ponto de entrega e, se você autorizar, a localização do aparelho. Ao mostrar o mapa, recebe também o endereço IP do seu aparelho. Não enviamos a ele o seu nome nem o seu WhatsApp.
- **Entregador da loja:** recebe pelo WhatsApp o seu nome, o telefone, o endereço, o valor a cobrar e, quando houver, o link do ponto de entrega no mapa.
- **Serviço de pagamento da loja (PagBank), no PIX:** recebe o seu nome e o CPF para gerar a cobrança na conta da loja.
- **Autoridades e Poder Judiciário:** quando a lei ou uma ordem judicial exigir.

Os serviços de hospedagem ficam nos **Estados Unidos**, então os dados são transferidos para fora do Brasil. O serviço de mapas é de uma empresa da **União Europeia**, que informa manter os servidores lá.

### 7. Seus direitos

Pela LGPD (art. 18), você pode pedir:
- confirmação de que os seus dados são tratados;
- acesso aos seus dados;
- correção de dados incompletos ou errados;
- anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desacordo com a lei;
- portabilidade dos dados;
- eliminação dos seus dados;
- informação sobre com quem os dados são compartilhados;
- oposição a um tratamento.

**Como pedir:** fale com a loja **{{nomeLoja}}**, pelo telefone acima ou por qualquer canal dela. A loja faz a exclusão pelo painel.

**O que a exclusão faz:**
- **apaga:** nome, WhatsApp, endereços, pontos de entrega, observações e o motivo de cancelamento dos seus pedidos;
- **mantém:** os pedidos, **sem dado que identifique você**, para a loja fechar as contas (itens, valores e datas);
- **pedido em andamento:** a exclusão é feita depois que ele terminar.

### 8. Por quanto tempo os dados ficam guardados

- **Dados que identificam você:** até a exclusão.
- **Endereço IP:** só pelo tempo do controle de acessos, alguns minutos.
- **Consulta de CEP:** até 30 dias, sem ligação com você.
- **Consultas ao serviço de mapas:** neste sistema, até 24 horas, sem o seu nome nem o seu WhatsApp. O serviço de mapas informa que guarda as consultas bem-sucedidas por até 24 horas.
- **Cópias de segurança:** guardam os dados por até **7 dias** e depois são apagadas sozinhas. Se uma cópia precisar ser usada nesse período, a exclusão é refeita.
- **Pedidos anonimizados:** ficam guardados sem dado pessoal.

### 9. Segurança

- Toda a comunicação é feita por conexão segura (HTTPS).
- Os dados de cada loja ficam separados dos de outras lojas.
- Os registros de erro do sistema não guardam dados pessoais.
- O acesso ao painel da loja exige login.

### 10. Mudanças nesta política

Esta política pode mudar. A versão em vigor é sempre a desta página, com a data da última atualização.

### 11. Contato

Para dúvidas ou pedidos sobre os seus dados, fale com a loja **{{nomeLoja}}**.

### Glossário

- **Controladora:** quem decide como os dados pessoais são usados. Aqui, a loja.
- **Operadora:** quem trata os dados em nome da controladora. Aqui, a plataforma.
- **Titular:** a pessoa a quem os dados se referem. Aqui, você.
- **Anonimização:** retirar dos dados o que permite identificar a pessoa.
`;
