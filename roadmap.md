# Tarefas atuais

- [x] Cartão Bradesco final 8412: boleto N11864, R$ 3.568,68 pago em 15/12/2026, corrigido como pagamento do empréstimo pelo cartão, não prestação Commander. Crédito corrigido pelo usuário para R$ 10.000,00 (valor e valor recebido atualizados no mesmo lançamento), já recebido em 15/11/2026 (30 dias antes, data estimada autorizada), em EMPRÉSTIMOS RECEBIDOS, sem venda ou linha bancária inventada. Referência emprestimo-bradesco-8412-N11864 impede repetição. Diferença documental R$ 0,02 preservada sem inventar tarifa.

- [x] Bradesco (18/12): respostas dos pagamentos 1 a 40 aplicadas — 30 despesas novas pagas (R$ 18.747,88), 6 ligadas a contas existentes (R$ 2.285,87; abastecimento de 16/11 passou para a placa do Sentra SSJ7H36) e 3 pagamentos de cartão (Banco CSF x2 e Nubank 14/12, R$ 2.665,76) ignorados até a fatura chegar. Item 26 (Mercado Pago) lançado como empréstimo, entendendo que o primeiro "28" da resposta era 26.
- [x] Bradesco: item 8 (17/11, Auto Posto Cinco Estrelas, R$ 80,30) confirmado como HUNTER e ligado à conta já paga, sem nova despesa ou alteração de valores/classificação. Prestação de imóvel de R$ 1.660,00 confirmada como pessoal; mantém Retiradas dos sócios → Despesas pessoais.

- [x] Bradesco: 14 rendimentos da aplicação automática lançados como contas a receber já baixadas nas datas do extrato, em RECEITAS FINANCEIRAS → RENDIMENTOS DE APLICAÇÕES, e ligados às 14 chaves originais. Total de R$ 0,26 conferido; sem criar vendas ou movimentações de aplicação/resgate.
- [x] Bradesco: recebimentos 41 e 55 registrados como vendas avulsas pagas, com contas a receber baixadas e ligadas ao extrato, conforme autorização. Venda nº 316: Equipe M A S Segurança, R$ 800,00 em 26/10/2026 (N1023A). Venda nº 315: Alexandre Silva da Cunha, R$ 230,00 em 09/12/2026 (N114C8). Total R$ 1.030,00 conferido; sem serviços novos na agenda ou contas a pagar.
- [x] Bradesco: recebimentos 42 a 54 lançados como vendas avulsas pagas conforme autorização de 18/12; 13 vendas nº 317 a 329, R$ 31.056,29, com contas a receber baixadas nas datas do extrato e ligadas às chaves originais. Valores e baixas conferidos; sem novos serviços ou contas a pagar. Aportes, transferências e rendimentos anteriores preservados.

- [x] Detalhados os seis boletos pagos no Bradesco (R$ 24.105,13). Itens 5 e 6 lançados e ligados com autorização: 11/12 R$ 2.236,66 como plano de saúde em Retiradas dos sócios → Despesas pessoais; 15/12 R$ 3.568,68 inicialmente como prestação do Commander; posteriormente corrigido pelo usuário para pagamento de empréstimo pelo cartão Bradesco 8412 em Empréstimos e financiamentos → Empréstimos. Itens 1 e 4 lançados como Retiradas dos sócios → Despesas pessoais (26/10 R$ 1.774,65 e 01/12 R$ 808,61). Itens 2 e 3 apenas ligados às contas já pagas (11/11 R$ 13.485,20 GOLPE e 16/11 R$ 2.231,33 PLANO DE SAÚDE), sem alteração das contas. Os seis boletos estão concluídos e conferidos, R$ 24.105,13.

- [x] Permitir edição e exclusão confirmada dos tipos cadastrados, preservando serviços existentes.
- [x] Permitir edição e exclusão também de Transfer e Diária, conforme escolha do usuário.

- [x] Acrescentar cadastro de contratações em Cadastros → Tipos, compartilhado com cliente e fornecedor.
- [x] Conferir cadastro e reutilização nas listas, sem alterar dados reais; 36 testes passaram e a revisão não apontou correções.

- [x] Criar cadastro permanente de tipos de contratação, disponível à equipe liberada.
- [x] Adicionar Cadastrar tipo nos campos de cliente e fornecedor, compartilhando as opções.
- [x] Testar cadastro, reutilização e erros nos dois campos e conferir a revisão.
- [x] Isolar as opções em cache por conta e removê-las ao trocar de usuário, conforme a revisão.
- [x] Criar link do motorista (dados do atendimento + hora e km inicial/final) enviado pelo WhatsApp.
- [x] Gravar o que o motorista informa direto na agenda e recarregar a agenda sozinha.
- [x] Conferir o fluxo completo na tela e remover o serviço e o usuário de teste.

- [x] Importar extrato OFX (conta e cartão) em Vendas, com conferência por linha, baixa pelo valor e sugestão de centro.
- [x] Conferir a importação na tela e apagar os dados de teste.
- [x] Ler fatura de cartão em PDF (modelo Carrefour, conferido com DEZEMBRO.pdf).
- [x] Fatura de cartão paga em parte ou parcelada: abatimento, saldo/parcelas em aberto e baixa nas faturas seguintes.
- [x] Pagamento de fatura no extrato da conta corrente vem como Ignorar.
- [x] Reconhecer contas já lançadas e pagas e transferências entre contas da empresa; conferido com o OFX do C6 Bank.
- [x] PIX do C6 com nome: campo "Extrato em PDF com os nomes" completa o OFX (conferido com os PDFs de agosto e de 01/09 a 17/12/2026: 299 linhas com nome).
- [x] PDF do C6 de 180 dias (20/06 a 17/12/2026): 734 lançamentos iguais aos do OFX, nenhum PIX sem nome.
- [x] Proposta das 304 linhas do C6 (17/12/2026): lançadas com aprovação as de confiança alta/média, Itaú (Commander e cartão Latam, com seguro descontado), Senado/PayGo, Agenciatur R$ 2.640 (2 diárias ligadas + R$ 240 de extra) e ligados às contas de O.S. já pagas os 2 PIX de Andre Machado (contas de Millena Marques) e os 9 PIX de fornecedores (27 contas, R$ 15.677,50); Rubens R$ 413 marcado como ignorar a pedido do usuário. Linha que quita várias contas é gravada em extrato_lancamentos com uma linha por conta, chave "<chave>|boleto:conta-<id>". PJBank (3 PIX) ignorado e as 15 linhas com conta parecida encerradas como já lançadas a pedido do usuário (13 saídas ignoradas sem despesa nova; Shift R$ 1.110 ligado e Shift R$ 550 baixado em 16/07/2026). Entradas de clientes resolvidas com aprovação: 9 ligadas a contas existentes (Shift R$ 25.915,92 baixada com R$ 200 de desconto; Konrad com R$ 250 a mais lançados à parte), 18 contas a receber novas já pagas (Posco e avulsos, sem centro de receita como as demais vendas) e Whellerson R$ 8.000 ignorado. Das 38 saídas "a confirmar": 26 lançadas (valores pequenos, motocicleta e Huegno como despesa pessoal; Jean Carlos R$ 400 como manutenção de veículos), PIX para Marilene Faustino ligados a 8 contas do fornecedor Ronaldo, PIX para Evandro Rocha Diniz ligado à Max Tour Goiânia e Santander R$ 808,61 ignorado (fatura do cartão a enviar). As 8 últimas saídas (R$ 10.292,00) foram lançadas e baixadas a pedido do usuário SEM centro de custo; todas as 304 linhas estão resolvidas. Falta o usuário informar o centro de custo dessas 8 (Waldir, Elias, Cardozo Business, Nicassia x2, Rafael Alves Teixeira, Machado Soluções, Getúlio). Confirmado e corrigido em 17/12: data da Max Tour (05/08), vencimento da Shift R$ 550 (15/07/2026), placa REE3E39 nos estacionamentos da Suzane, Senado/taxa de cartão; Shift R$ 25.915,92 fica com valor cheio e desconto anotado. As 8 despesas sem centro e Waldenio R$ 100 foram para FORCECEDORES → VEÍCULOS; Marcos Moura (CanTour) para Jurídico. Extrato do C6 concluído; aguardando fatura Santander e extratos/faturas dos outros bancos.
- [x] Bradesco: aplicar as respostas de 18/12 em 53 linhas — 16 despesas pagas (R$ 55.770,62), venda de veículo Fama (R$ 70.000), Life Shield desconsiderado e 33 transferências entre contas; subgrupos Passagens e Consórcio criados.
- [x] Bradesco (18/12): lançadas as 138 linhas prontas e conferidas as 19 já existentes — 101 despesas novas pagas (R$ 34.353,60), 5 aportes de Rafael (R$ 20.600,00) e 78 registros ligados a contas que já existiam (tarifas diárias, O.S. de fornecedores, mensalidades), sem duplicar; removida a passagem de R$ 60 de 18/11 lançada em dobro. SEFAZ: R$ 584,21 e R$ 94,61 (Commander SSO0J04, lançamentos manuais reclassificados) e R$ 4.104,18 (Corolla REE3E39, novo).
- [x] Bradesco: seguros do Corolla REE3E39 e Commander SSO0J04 lançados em outubro, novembro e dezembro (R$ 916,02 por mês). Outubro e novembro foram descontados integralmente do Latam; em dezembro foram abatidos os R$ 348,23 disponíveis, a despesa pessoal ficou zerada e a diferença de R$ 567,79 permaneceu somente nos seguros.
- [x] Bradesco: última pendência de confirmação (item 8, HUNTER) resolvida. Recebimentos 41 a 55, rendimentos, seis boletos pagos e boletos recebidos concluídos; demais pagamentos confirmados já resolvidos. Faturas de cartões continuam aguardando envio, sem duplicar pagamentos já reconhecidos.
- [ ] Receber exemplos dos demais bancos/cartões para conferir OFX e PDF reais (aguarda arquivos do usuário).
- [x] Crédito de boleto que junta várias faturas: dividido por boleto com o relatório de boletos pagos do C6 (conferido com 40 boletos de 01/08 a 17/12/2026).
- [x] Relatório de boletos em CSV (20/06 a 31/07/2026): 40 boletos, R$ 104.018,00, fecham com os 18 créditos restantes; campo aceita PDF e CSV, vários arquivos.
- [ ] Baixa parcial de conta a receber pelo extrato (ainda não feito).
