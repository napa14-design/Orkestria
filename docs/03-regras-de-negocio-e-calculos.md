# Regras de Negócio e Cálculos

Implementação de referência: [lib/calculations.ts](../lib/calculations.ts) e
[lib/validations.ts](../lib/validations.ts) — funções puras usadas igualmente
no cliente (feedback imediato) e no servidor (validação definitiva).

## 1. Regras essenciais

1. Não permitir cadastrar **local sem sede**.
2. Não permitir cadastrar **tarefa sem local**.
3. Toda tarefa **herda a sede do local** (nunca informada manualmente).
4. Todo funcionário precisa estar vinculado a uma sede.
5. Toda rotina planejada precisa ter funcionário, tarefa, local, sede, data e horário.
6. Não permitir tarefa durante o intervalo (bloqueio; autorização manual fica para Fase 2).
7. Não permitir sobreposição de tarefas para o mesmo funcionário.
8. Alertar quando a ocupação ultrapassar 100% (alerta, não bloqueio — o supervisor decide).
9. Alertar quando a ocupação ficar abaixo do limite de subutilização.
10. Solicitar justificativa quando o tempo real desviar além do parâmetro.
11. Registrar quem criou/alterou os principais dados (auditoria).
12. Parâmetros podem ser globais (`geral`) ou específicos por sede.
13. Coordenadores editam parâmetros apenas quando `editavel_por_supervisor = true`
    (o nome da coluna é de antes de 19/10/2026, quando o perfil se chamava
    "supervisor"); o supervisor de hoje não edita parâmetro nenhum.
14. Ociosidade inicial é **prevista** (baseada no planejamento), não realizada.
15. A comparação com o realizado serve para melhorar a base teórica de tempos.
16. **Troca por prioridade (19/10/2026).** Quando alguém falta e ninguém tem o
    horário livre, a Central propõe que quem está numa tarefa de prioridade
    **menor** assuma a da falta. A cedida vira "remanejada", com o motivo
    escrito sozinho. Cede baixa antes de média; nunca por igual; crítica, bloco
    já realizado e bloco que já começou nunca. Prioridade efetiva
    (`nivelPrioridade`): crítica > alta/baixa escrita na tarefa > tipo do local
    (`PRIORIDADE_POR_TIPO_LOCAL`) > média — "média" vale como "não informado".
17. **Remanejada não ocupa o horário** (`ocupaHorario`), como a cancelada: sai
    da ocupação, do conflito, da ficha, do duplicar/modelo, e volta a ser
    cobrada em "Ficou de fora hoje". Trazê-la de volta (pela Agenda ou pelo
    realizado) confere conflito de novo. As checagens de "já existe, não
    recria" da geração/importação continuam contando a remanejada.

## 2. Fórmulas

```
jornada_liquida_min        = horario_saida − horario_entrada − intervalo_min
tempo_previsto_min         = base_da_regra × fator_intensidade_local × fator_tipo_servico
                               base_da_regra:
                                 fixo/manual  → tempo_base_min
                                 por_m2       → tempo_base_min × metragem_do_local (1 m² ≈ 1 min)
                                 por_unidade  → tempo_base_min × quantidade
                               fator_intensidade_local: leve 0,8 · normal 1,0 · densa 1,5 (cadastrado no Local)
                                 → em branco no cadastro, sai do TIPO do local (banheiro/copa 1,5 ·
                                   área externa 0,8 · demais 1,0) — "o local guia o nível de limpeza"
                                   (ata 17/07); o valor digitado sempre vence
                                 → só incide em por_m2/por_unidade (limpeza dimensionada pela área);
                                   tarefas de tempo fixo/manual (café, recolhimento) NÃO recebem intensidade
                               fator_tipo_servico:      rotina 1,0 · pesada 1,5 · desincrustante 2,0 (na Tarefa)
                                 → incide em todas as regras (ex.: vidros desincrustantes num tempo fixo)
                                 → também aparece à parte como **serviço pesado** (`servicoPesadoPorPessoa`):
                                   horas de tarefa pesada/desincrustante da rota + carga em atividade adicional,
                                   no Dashboard e no painel da agenda. Valor fora dos três = rotina; a importação
                                   avisa e grava rotina (19/11/2026).
blocos                     = teto(tempo_previsto_min / bloco_agenda_min)
tempo_visual_min           = blocos × bloco_agenda_min
tempo_planejado_min        = Σ tempo_previsto_min das rotinas do dia (exceto canceladas)
ociosidade_prevista_min    = jornada_liquida_min − tempo_planejado_min
ocupacao_prevista_%        = tempo_planejado_min / jornada_liquida_min × 100
tempo_realizado_min        = Σ tempo_real_min informados
ociosidade_realizada_min   = jornada_liquida_min − tempo_realizado_min
desvio_min                 = tempo_realizado_min − tempo_previsto_min
desvio_%                   = desvio_min / tempo_previsto_min × 100
produtividade_m2_hora      = total_m2 / horas (planejada e realizada)
```

**No período** (Dashboard, Panorama, semana da agenda, resumo do Chromos — `ocupacaoPorPessoa`):
ocupação = Σ planejado ÷ Σ jornada líquida **de cada dia contado** (o sábado com horário próprio
entra com o dele, não com a jornada padrão), e a ociosidade usa a mesma capacidade. Entra quem
está ativo hoje **ou** teve tarefa no período (`pessoasDoPeriodo`): quem saiu continua nos meses
em que trabalhou (18/11/2026, Consulta 7).

### Exemplo de bloco vs. tempo real

Tarefa de 80 min com bloco de 15 min → `teto(80/15) = 6 blocos` → ocupa 90 min
na agenda. O sistema **guarda os dois valores**: `tempo_previsto_min = 80`
(usado em produtividade/ocupação) e `tempo_visual_min = 90` (usado só no
desenho da agenda). O **desenho** da grade usa `bloco_agenda_min` (padrão
**15 min** — granularidade fina, alinhada à rota real das sedes; era 30).

O **encaixe do arrasto** não usa mais o parâmetro (`lib/encaixe.ts`): soltar
perto do fim de uma tarefa, do fim de uma pausa ou da entrada da pessoa **imanta
naquela borda** (tolerância de 6 min); longe de tudo, cai num passo **derivado
do próprio dia** — o mais grosso entre 30/20/15/10/5 que ainda reproduz todos os
inícios já planejados naquela agenda, limitado pelo `bloco_agenda_min` da sede.
Uma sede que planeja de 5 em 5 recebe passo de 5 sem configurar nada; uma que só
planeja na hora cheia continua em 30.

### Exemplo por m² (com os dois fatores)

| Tarefa | Local | m² | Intensidade | Serviço | Tempo previsto |
|---|---|---|---|---|---|
| Limpeza concorrente | Recepção Aldeota | 80 | 1,0 | rotina 1,0 | 80 min |
| Limpeza concorrente | Recepção DT | 45 | 1,0 | rotina 1,0 | 45 min |
| Higienização | Banheiro | 25 (por unidade) | 1,5 | pesada 1,5 | 20 × 1,5 × 1,5 = 45 min |
| Limpeza de área externa | Área externa | 200 | 0,8 | rotina 1,0 | 0,4 × 200 × 0,8 = 64 min |

Mesma tarefa, locais diferentes → tempos diferentes. Os dois fatores
(ambiente e serviço) são independentes e se multiplicam.

> Esta é a 1ª fase do modelo de tempo decidido na ata de 16/06/2026:
> **m² × tipo de ambiente × tipo de serviço**. Os multiplicadores são
> constantes calibráveis em `lib/calculations.ts`.

## 3. Classificação de ocupação (parametrizável)

| Faixa | Classificação | Cor |
|---|---|---|
| 0–60% | Subutilizado | cinza |
| 61–85% | Adequado | verde |
| 86–100% | Alta ocupação | amarelo |
| > 100% | Sobrecarga | vermelho |

Os limites vêm dos parâmetros `ocupacao_baixa`, `ocupacao_adequada` e
`ocupacao_alta` (globais ou por sede).

### Serviço eventual na ocupação

Conta no Dia, na Semana, no Painel, no Panorama e no resumo do Chromos, pela mesma
função (`eventuaisForaDasTarefas`).

| Situação | O que conta |
|---|---|
| Com início e fim válidos | O horário, não o tempo digitado |
| Sem início ou sem fim | O tempo digitado (obrigatório: sem nenhum dos dois, não grava) |
| Horário que já tinha tarefa | Não soma de novo no total — **salvo a atividade adicional** (abaixo) |
| **Atividade adicional** ("Apoio a outro setor") | Soma **sempre**, mesmo sobre tarefa, qualquer que seja o status dela. Só sai da demanda o que foi cancelado ou remanejado. Apoio pedagógico e capacitação seguem "sobre tarefa não soma" (hipótese: nesses é comum substituir a tarefa sem cancelar) |
| Sem pessoa | Não é ocupação de ninguém |
| Dia em que a pessoa estava ausente | Não conta, em tela nenhuma |
| Dia só com eventual, escala manda trabalhar | Entra na média, com a jornada do dia |
| Dia só com eventual, folga ou feriado | Soma as horas, sem somar jornada; a tela mostra só as horas |
| Categoria de apoio | No indicador de Apoio entra o tempo inteiro, mesmo sobre tarefa (limitado a 100%) |

Teto: 1.440 minutos por lançamento e por pessoa e dia, também no que já está gravado.

### Atividade adicional e déficit estimado (18/11/2026, Consulta 6)

O trabalho fora da rota a que a pessoa foi puxada (montar ou desmontar um evento do
colégio) é lançado **uma vez por pessoa**, pelo botão "+ Atividade adicional" do
Acompanhamento ou da agenda. O lançamento grava um serviço eventual de "Apoio a outro setor"
com o **tipo** do que ela fez (`exigencia`), que é obrigatório ao lançar:

| Tipo | Descrição |
|---|---|
| Atendimento e acompanhamento | Recepcionar, orientar ou acompanhar, sem mover mobiliário ou carga |
| Organização e decoração | Separar, posicionar ou montar materiais e peças pequenas |
| Manutenção e serviços diversos | Pintura, pequenos reparos, apoio à manutenção, sem mover carga (19/11/2026) |
| Movimentação de mobiliário e cargas | Levantar, carregar, empurrar ou puxar à mão mesas, cadeiras, grades, palco, jardineiras |
| Não sei informar | Melhor que adivinhar |

O tipo **descreve** a ocorrência e nunca multiplica o tempo: mudar só o tipo deixa o
déficit igual. Ocorrência mista vale pela maior exigência. Lançamento antigo sem tipo
aparece como "não classificado".

**Déficit estimado** (Painel), em horas-pessoa: Σ por pessoa e dia de
máx(0, demanda − jornada líquida do dia), em que demanda = tarefas que ocupam horário +
eventuais pela regra acima (`deficitEstimado`). Em folga ou feriado sem rota a jornada é 0 (com rota, vale a jornada normal). O que se
atribui à atividade adicional é só a diferença para a mesma conta sem ela. Ao lado vem o
perfil por pessoa ("6h em 4 ocorrências · dessas, 4h com movimentação de cargas") e a
cobertura ("registrada em X dos Y dias com rotina"). Dia sem registro não quer dizer dia sem apoio.

### Empréstimo a outra unidade (23/11/2026)

Lançado em **Remanejo entre sedes › Emprestar uma pessoa** (24/11/2026; antes, na atividade
adicional) por coordenador (nas sedes dele) ou administrador. Guarda-se como serviço eventual de
"Apoio a outro setor" com `libera_rota`: a pessoa sai da rota no horário (início e fim; o padrão é
a entrada e saída dela). Com **"Até"**, vira um lançamento por dia de trabalho da pessoa (pula folga
e feriado), até 31 dias. Não é ausência: não entra em Ausências.

- Os blocos dela que caem na janela ficam **sem dono** (`blocosNoEmprestimo`): as **críticas
  passam sozinhas** para outra pessoa, pelas regras da falta, ao lançar e ao gerar o dia; as
  demais a **Central** propõe ("Há tarefas de quem está emprestado(a)").
- Nesse dia a pessoa emprestada **não recebe** tarefa de ninguém (`emprestadosNoDia`), nem fora
  da janela: a janela não aparece como horário ocupado para a redistribuição.
- As horas contam como **apoio** (a atividade adicional soma sempre). Enquanto uma tarefa da
  janela não sai dela, conta junto, como sobrecarga.
- **Realizado:** o "Fechamento do dia" pula as tarefas do horário (contam com as de quem faltou),
  o "Feita por…" as aceita, e ninguém registra "feita" no nome de quem estava emprestado
  (`EMPRESTIMO_NO_HORARIO`). O supervisor recebe só o sim/não do empréstimo (`libera_rota`), para
  o Acompanhamento dele oferecer o "Feita por…".
- A marca do remanejo guarda `motivo: "emprestimo"`: o aviso diz "emprestado(a)" e apagar uma falta
  da mesma pessoa não devolve o que saiu pelo empréstimo.
- Editar ou apagar o lançamento depois **não desfaz** o que já foi remanejado; o "Repetir o dia"
  copia para o horário sem remanejar (a Central aponta).

#### Cessão a outra sede (09/12/2026)

O empréstimo para uma **sede do sistema** (`sede_destino_id`) é uma **cessão**: além de sair da rota
da origem, a pessoa **entra na agenda do destino** na janela e recebe tarefa lá. Pedido da coordenação
da UniBenfica (metade da equipe de férias). Decisão do dono: quem opera o destino **pede e já fica**
com a pessoa, sem aprovação; a origem é **avisada** e pode **tomar de volta**.

- **Pedir:** Remanejo entre sedes › "Pedir de outra sede" (coordenador ou administrador do destino).
  A lista da outra sede traz só nome e horário (`/api/cessoes/candidatos`); a das sedes vem da rede
  inteira, só id e nome (`/api/cessoes/sedes`). O lançamento é montado no servidor, campo a campo, e
  fica gravado na sede de **origem**. Só de hoje em diante, e o servidor confere cada dia: a pessoa
  trabalha (escala e feriado), não está ausente e a janela cabe na jornada dela — sem dizer o motivo e,
  em vários dias, sem dizer qual (o horário é conferido antes da ausência, para a recusa não virar
  consulta de faltas). Pela origem, cessão também só de hoje em diante; e a de hoje, pelos dois lados,
  só a partir da hora de agora (a janela começando antes tirava da origem a manhã já trabalhada lá). O
  administrador apaga a passada lançada por engano.
- **Agenda do destino:** a pessoa aparece no dia como uma cópia mínima do cadastro, com a **jornada =
  janela** e só as pausas que caem nela (`copiaDaCedida`), mais o aviso "está cedido(a) a esta sede" com
  **Devolver**. Tarefa só com o bloco **inteiro** dentro da janela (`FORA_DA_CESSAO`, que o "autorizar"
  não solta). Os blocos dela na origem que caem na janela não chocam com os do destino.
- **Agenda da origem:** aviso "está cedido(a) para X" com **Tomar de volta**. Os dois botões encerram
  só aquele dia; a cessão de hoje que já começou é **cortada na hora de agora** (o que ela fez lá fica),
  e a que já terminou não muda. Dia passado não se devolve. O "Excluir" direto do lançamento segue a
  mesma regra (corta a de hoje, recusa a que terminou), e cessão já começada não se edita: apagar a
  manhã liberava "feita" falso na origem.
- **Depois de tomada de volta:** o bloco que ficou no destino — inclusive o depois do corte, quando ela
  foi tomada de volta no meio da janela — aparece na coluna "Não está mais cedido(a)" e entra na
  **Cobertura de ausência**; no Acompanhamento, ganha "Feita por…". O que ela fez dentro da janela não
  vai para a Cobertura. Ninguém fecha esse bloco como feito no nome dela
  (`FORA_DA_CESSAO`, inclusive no "Fechar o dia"); o "Feita por…" aceita.
- **Realizado no destino:** dentro da janela, o feito dela vale (o `EMPRESTIMO_NO_HORARIO` não se aplica
  à sede que recebeu), e o "Feita por…" aceita a cedida como colega.
- **Não leva a pessoa adiante:** "Repetir o dia" não copia quem é de outra sede, e "aplicar modelo" só a
  põe na data em que houver cessão.
- **Vale enquanto ela é da sede que cedeu e está no quadro:** cessão de quem foi transferido(a) ou
  desligado(a) depois não autoriza nada. As mensagens para a outra sede não dizem o tipo de ausência nem o
  desligamento ("não está disponível", "Escolha a pessoa.").
- **Limites conhecidos:** a visão da semana não mostra as cedidas; "Trocar tarefas" é só entre a equipe
  da sede; o que foi remanejado na origem não volta sozinho; o administrador segue podendo remanejar entre
  sedes sem cessão, como antes.
- **Ficha impressa (11/12/2026):** a cedida sai na ficha do **destino**, só com os blocos que a cessão
  cobre (sem cessão — devolvida, tomada de volta, ausente, transferida ou desligada — não sai), e só com o
  nome. Na **origem**, os blocos de quem está emprestado(a) que caem na janela saem da ficha dela: são de
  quem cobrir. Só os empréstimos gravados pela própria sede contam.

#### "Assume a rota de" (11/12/2026)

No pedido de cessão, quem opera o destino pode dizer **de quem é a rota** que a pessoa assume
(`assume_rota_de`). Pedido da coordenação da UniBenfica: com a colega de férias, ela repassava a rota
inteira um bloco por vez, todo dia.

- **Quando aparece:** só no "Pedir de outra sede", e só se alguém da sede tem ausência no período pedido;
  com uma só, ela já vem escolhida (dá para escolher "Ninguém"). Sem ausência no período, o campo nem existe.
- **O que faz:** nos dias em que a titular está **ausente**, a rota dela passa para a cedida
  (`passarRotaAosCedidos`), com a observação "Rota de X (cessão)": primeiro o que cabe **inteiro** na janela,
  no mesmo horário; depois, na ordem da rota, o resto vai para o **primeiro horário livre** da cedida na janela
  (**encaixe**, 11/12/2026 — as cedidas do colégio trabalham de manhã e à tarde e fazem a rota de quem é da
  tarde e da noite), desviando das tarefas e das pausas dela e, no dia de hoje, só de agora em diante. Roda ao
  pedir (nos dias que já têm agenda) e ao **gerar o dia** do destino, **antes** do remanejo automático das
  críticas. A cópia do dia devolve a tarefa à titular **no horário dela** (`origem_inicio`).
- **Na Cobertura de ausência**, a cedida que não trabalha no horário da tarefa é oferecida "às HH:MM, no
  horário dela" (o mesmo encaixe), e o "Mover" leva a tarefa para lá — o servidor valida como no arrasto.
- **O que não faz:** não mexe em bloco feito, já começado, cancelado/remanejado, marcado pelo remanejo
  automático ou que já mudou de dono; nem em dia passado; o que não cabe em nenhum horário livre da janela
  fica na Cobertura. Passa pela mesma validação do arrasto e, com
  **qualquer alerta** (choque, pausa da cedida, requisito, gênero, sobrecarga), o bloco fica com a ausente,
  na Cobertura — a régua do remanejo automático.
- **Quem pode:** só quem opera o destino grava (a origem recebe 403 antes de qualquer leitura). A titular
  tem de ser do destino e estar no quadro até o último dia pedido. Não muda pela edição, e a cessão com
  rota não muda de dia nem de horário (exclua e peça de novo). A origem não vê de quem é a rota.
- **Limites:** ausência lançada depois de o dia ser gerado não dispara nada (passe pela Cobertura ou gere
  o dia de novo); se a titular voltar antes, os blocos já passados continuam com a cedida.

### Remanejos do dia (24/11/2026)

Botão na agenda e no Acompanhamento (administrador, coordenador e gerência; o supervisor não): para
quem está fora no dia (ausente, ou emprestado na janela), o que foi feito de cada tarefa. Só leitura,
deduzido do que já está gravado (`lib/remanejosDoDia.ts`).

- **Passou** para outra pessoa, e como: automático (marca do remanejo) ou trocada à mão (arrasto, "Trocar
  tarefas", Central ou "Feita por"). **Sem cobertura registrada**: segue
  aberta no nome de quem está fora, ou no de quem cobria e **também está fora**. **Cancelada ou adiada**
  vence "passou".
- No empréstimo vale o horário que a tarefa tinha para a dona (primeiro remanejo da cadeia, senão o
  horário da rota), mesmo que a troca a tenha levado para outro horário.
- Limites: bloco montado à mão não tem dono anterior; se a rota mudou depois, vale o dono de hoje do item;
  se a própria dona mudou o horário antes de passar a tarefa, no empréstimo vale o horário da rota.
- Não devolve o tipo nem a observação da ausência, nem o destino do empréstimo; quem cobre de outra sede
  aparece como "Pessoa de outra sede".

## 4. Validações da agenda

| Código | Nível | Situação |
|---|---|---|
| SEM_JORNADA | erro | funcionário sem entrada/saída cadastrada |
| FORA_DO_EXPEDIENTE | erro | bloco **inicia** antes da entrada ou às/após a saída (pode terminar após a saída — decisão da ata) |
| INTERVALO | erro | bloco sobrepõe o intervalo |
| SOBREPOSICAO | erro | conflita com outra tarefa do mesmo funcionário |
| SEM_TEMPO_PREVISTO | erro | tarefa com tempo calculado ≤ 0 |
| LOCAL_SEM_METRAGEM | alerta | regra por m² com metragem zerada |
| SOBRECARGA | alerta | ocupação resultante > `ocupacao_alta` |
| LOCAL_SEM_SEDE / TAREFA_SEM_LOCAL / FUNCIONARIO_SEM_SEDE | erro | violação da hierarquia nos cadastros |
| JUSTIFICATIVA_OBRIGATORIA | erro | desvio > `desvio_justificativa_percentual` ou status crítico sem justificativa (Fase 2) |

**Erro bloqueia a gravação; alerta grava e avisa.**

## 5. Justificativas (Fase 2)

Exigem justificativa: tempo real ±30% do previsto (parametrizável), tarefa não
realizada, remanejada ou cancelada. A regra já está implementada em
[services/execucoesService.ts](../services/execucoesService.ts).

## 6. Tarefa de espera (relógio × pessoa)

`tarefas.espera = true` marca a tarefa que ocupa o **relógio** mas não a pessoa
— o caso real é o café: *"coloca a água e sai para fazer as atividades"*. Ela
não gera `SOBREPOSICAO`, nos dois sentidos (nem a nova sobre uma existente, nem
o contrário).

**O tempo cadastrado deve ser o da pessoa, não do equipamento.** A ocupação soma
o tempo da rotina; cadastrar uma hora de cafeteira infla a ocupação de quem, na
prática, gastou cinco minutos.

## 7. Rotação entre pessoas ("se for seu dia")

Escala rotativa — a copa que é da Cristina na segunda e do David na terça — se
expressa **sem recurso novo**, com o que já existe:

1. Uma tarefa por pessoa (ex.: "Copa da infra — Cristina"), com
   **frequência `semanal`** e `dias_semana` só do dia dela.
2. A alternativa do "não sendo seu dia" é outra tarefa semanal, com os dias
   complementares.
3. Na rota padrão, cada uma atribuída à sua pessoa.

`dias_semana` só é respeitado quando `frequencia = "semanal"` — em tarefa diária
ele é ignorado (ver `modelosService`: geração e aplicação de modelo).

**Limite:** isto expressa escala **semanal fixa**, não fila rotativa que anda
("quem fez na semana passada não faz nesta"). Fila exigiria o dia no *item da
rota padrão*, não na tarefa — e uma resposta para como o coordenador informaria
isso, já que a rota padrão nasce de um único dia montado. Não fazer por
enquanto: sem demanda observada, é desenho no chute.
