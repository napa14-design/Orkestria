# Modelo de Dados

O mesmo modelo lógico vale para o Google Sheets (MVP — cada tabela é uma aba)
e para o Firebase Firestore (Fase 3 — cada tabela é uma coleção, cada registro
um documento). A fonte de verdade no código é [lib/schema.ts](../lib/schema.ts).

## Diagrama de relacionamentos

```
usuarios                    sedes
   │ sede_id ───────────────┐ │
   ▼                         ▼ │
parametros (sede_id|geral)   │ ├──< funcionarios (sede_id)
                             │ ├──< locais (sede_id)
                             │ │      └──< tarefas (local_id, sede_id herdada)
                             │ │             └──< rotinas_planejadas
                             │ │                    (funcionario_id, tarefa_id,
                             │ │                     local_id, sede_id, data)
                             │ │                    └──< execucoes_realizadas
                             └─┘                          (rotina_id)
```

## Tabelas / abas

### usuarios
| Campo | Tipo | Observação |
|---|---|---|
| id | string | UUID |
| nome | string | |
| email | string | chave de login |
| perfil | enum | administrador · coordenador · supervisor · visualizador (até 19/10/2026, "supervisor" era o coordenador de hoje) |
| sede_id | string | sede **principal** (abre por padrão). `geral` = todas as sedes |
| ativo | boolean | |
| criado_em, atualizado_em | ISO 8601 | |
| criado_por_id | string | quem criou a conta (desde 04/11/2026), vinda da sessão; nunca vai para o cliente |
| sedes_extra | string | sedes **adicionais** que o coordenador/supervisor opera: ids separadas por vírgula. Vazio = opera só a principal |
| versao_sessao | number | sobe ao trocar a senha ou gerar código de primeiro acesso; sessão com versão diferente cai na próxima reconferência. Ausente = 0 |

**Escopo de sede do coordenador e do supervisor.** Um coordenador pode cobrir
mais de uma unidade: o escopo efetivo é `sede_id` + `sedes_extra`. Regras:

- Só vale para `perfil = coordenador` ou `supervisor`; nos outros perfis o campo
  é normalizado para vazio (administrador e gerência já alcançam todas as sedes).
- O supervisor não pode ter `sede_id = geral` (o cadastro recusa).
- Com `sede_id = geral`, `sedes_extra` é irrelevante e também é zerado.
- As telas mostram **uma sede por vez** (seletor na Central e filtro na
  Agenda). Isso é deliberado: mantém cada consulta em um único `where` do
  Firestore, sem multiplicar leituras por sede.
- O escopo entra na sessão no **login** (`sessaoDoCadastro`) e é relido do
  cadastro a cada **1 h** de uso (renovação da sessão, `lib/api.ts`): mudar
  `sedes_extra`, perfil ou `ativo` vale em até 1 h.

### funcionarios
| Campo | Tipo | Observação |
|---|---|---|
| id | string | |
| nome, genero, cargo | string | |
| sede_id | string | **obrigatório** |
| turno | enum | manha · tarde · noite · integral |
| entrada, saida | HH:mm | |
| intervalo_min | número | minutos descontados da jornada |
| intervalo_inicio, intervalo_fim | HH:mm | bloqueado na agenda |
| entrada_sabado, saida_sabado | HH:mm | horário próprio de sábado (os dois ou nenhum) |
| intervalos_sabado | CSV "HH:mm-HH:mm;…" | intervalos do sábado, dentro do horário de sábado; vazio = sem pausa (desde 23/10/2026) |
| nome_completo | string | nome completo do RH; o `nome` segue sendo como a equipe chama (vai na agenda). **Obrigatório** desde 13/11/2026 em quem está no quadro |
| matricula | string | matrícula do RH, chave do Chromos (o nome tem homônimos). **Única por empresa** entre fichas não desligadas. **Obrigatória** desde 13/11/2026 |
| empresa | string | empresa que registra a pessoa, na grafia de `normalizarEmpresa` ("APEL MATRIZ"). Desde 13/11/2026 o dono do dado é o Orkestria (daqui vai para o Chromos). **Lista fechada**: só empresa ativa da tabela `empresas` (no cadastro, na edição que a troca, na transferência e na importação). **Obrigatória** |
| data_admissao | string | AAAA-MM-DD, não futura. **Obrigatória** desde 13/11/2026. Desligado e posto vago ficam dispensados dos quatro |
| identidade_alterada_em | ISO 8601 | instante da última troca de matrícula, empresa ou nome completo (inclusive de vazio para preenchido). Só o servidor grava; vai no evento do Quadro como `identidadeAlteradaEm` |
| deixou_asg_em | AAAA-MM-DD | dia em que deixou a função ASG pelo "Transferir › Outra função" (24/11/2026). Só o servidor grava; com ele a ficha não se exclui |
| desligado_em | AAAA-MM-DD | desligamento; a partir deste dia sai da geração e da agenda (pode ser futuro — aviso prévio) |
| motivo_desligamento | string | um de `MOTIVOS_DESLIGAMENTO` (`lib/desligamento.ts`: os 6 do Chromos + 5 daqui). Só o "Transferir" grava "Transferência"; a ficha-posto do "saiu do posto" leva "Saiu do posto". Fichas antigas podem ter "Pedido de demissão", "Demissão sem justa causa" ou "Demissão por justa causa" (continuam valendo no "Abrir vaga") |
| vaga_sgcp | string | código da vaga de substituição aberta no SGCP; vazio = não abriu |
| substituido_por | string | id de quem assumiu o posto; preenchido = não é mais posto vago |
| posto_extinto | boolean | no desligamento o posto deixou de existir (quadro reduzido): a rota foi apagada |
| transferido_para | string | na ficha de origem: sede para onde a pessoa foi transferida (só o "Transferir" grava; a ficha é encerrada com motivo "Transferência") |
| transferido_de | string | na ficha nova, na sede de destino: id da ficha de origem |
| transferido_setor | string | na ficha encerrada: setor fora das sedes para onde a pessoa foi (ex.: cantina), em texto; sem ficha nova (só o "Transferir" grava) |
| ativo | boolean | |
| observacoes | string | |
| criado_por, criado_em, atualizado_por, atualizado_em | auditoria | |

> Jornada líquida não é armazenada — é sempre calculada:
> `jornada_liquida = saida − entrada − intervalo_min`.

> **Sede não muda pela edição** (13/11/2026): troca de sede só pelo "Transferir", que gera
> o evento `transf_`. **Cargo**: a edição nunca o grava (valor diferente é recusado). Deixar de ser ASG é pelo "Transferir › Outra
> função" (24/11/2026): a pessoa fica na sede com a ficha, a agenda e a rota, e sai o `transf_` para
> "setor", que no Chromos vai para a lista do RH (nunca aplicado sozinho). Entrar ou voltar a ASG não
> se faz por aqui. **Saiu do posto** (Desligar com `tipo: "saiu_do_posto"`, data de
> hoje ou passada): a pessoa continua ativa, sem rota; a rota vai para uma ficha-posto nova
> (id `posto_<id da pessoa>_<data>`, gravada com `create`; "Posto de <apelido>", desligada na
> data, sem dados do RH), que o "Assume o posto de" lista como posto vago. **"Assume o posto
> de" só vale para posto vago** (16/11/2026): `desligado_em` preenchido, sem `substituido_por`
> e sem `posto_extinto`.

### empresas
Cadastro fechado de empresas (decisão do dono, 13/11/2026), mantido pelo administrador
(`/api/empresas`). Não se renomeia nem se exclui; desativar tira da lista sem apagar.

| Campo | Tipo | Observação |
|---|---|---|
| id | string | `emp_<nome com _ no lugar do espaço>` (`idDaEmpresa`) |
| nome | string | sempre a saída de `normalizarEmpresa` ("APEL MATRIZ", "IPADE 7"); único |
| ativo | boolean | só as ativas valem para o funcionário |
| criado_por, criado_em, atualizado_por, atualizado_em | auditoria | |

### eventos_quadro
Eventos do ciclo de vida do ASG que o Chromos lê em `GET /api/chromos/eventos-quadro`
(contrato "Orkestria → Cromos (v1)", vault). **Só de inclusão**: atualizar, excluir ou
regravar um id lança erro em qualquer banco (`lib/historico.ts`; no Firestore o lote usa
`create`). Gravado no **mesmo lote** da mudança e montado da ficha gravada. Só cargo ASG
(`ehAsg`). Campos em **camelCase** de propósito — é o formato do contrato. Fora do `historico`.
Na frente do lote: a ficha e o evento vão nas primeiras escritas (o Firestore parte lote acima
de 500). **Retenção de 90 dias** (16/11/2026): sem cron nem segredo novo, o próprio feed
(`GET /api/chromos/eventos-quadro`, que o Chromos lê uma vez por dia), depois de montar uma
resposta 200, apaga o que tem `registradoEm` antes de 00:00 de Fortaleza de hoje − 90 dias — no
máximo uma vez por dia por instância (data guardada em memória), pelo único método que exclui
(`HistoricoDataSource.expurgarEventosQuadroAntigos`), com uma linha no `historico`. Falha no
expurgo só vai ao log; a resposta do feed não muda.

| Campo | Tipo | Observação |
|---|---|---|
| id | string | `adm_<funcionarioId>`, `desl_<funcionarioId>`, `transf_<id da origem>` |
| tipo | enum | admissao · desligamento · transferencia |
| dataEfetiva | AAAA-MM-DD | admissão, desligamento ou dia da transferência |
| registradoEm | ISO 8601 | instante da gravação (UTC) |
| matricula, empresa | string | da ficha gravada |
| nome | string | o nome **completo** |
| admissao | AAAA-MM-DD | só no tipo admissao |
| funcao | string | o cargo |
| identidadeAlteradaEm | ISO 8601 ou "" | `identidade_alterada_em` da ficha |
| sedeDe, sedePara | string | `sedes.codigo`. Admissão: só `sedePara`; desligamento: só `sedeDe`; transferência para setor: `sedePara = "setor"` |
| motivo | string | só no desligamento: um dos 6 do Chromos como está, ou "" (os 5 daqui) |
| autor | string | e-mail da sessão |
| funcionarioId | string | UUID da ficha (na transferência, o da origem) |

### sedes
id · nome_sede · cidade · endereco · **tipo_sede** (educacao_infantil · escola ·
faculdade · administrativo · outros) · **grupo** (texto, ex.: "Sul") · ativo ·
auditoria. `tipo_sede`/`grupo` são opcionais e servem para comparar/agrupar
sedes.

### tipos_local
id · nome · **fator_intensidade** (0,8 leve · 1,0 normal · 1,5 densa) · descricao ·
ativo · auditoria · **epis_padrao** (CSV de ids de EPI do catálogo `requisitos`: tarefa
nova sem EPI marcado nasce com eles; desde 09/11/2026). **Catálogo global** (só administrador escreve; qualquer sessão
lê, porque o cadastro de Locais precisa da lista).

Era lista fixa no código até 24/08/2026 — virou cadastro porque as 18 sedes vão de
educação infantil a clínica e nenhuma lista fechada cobre todas (faltava
*consultório* para 41 locais, enquanto 5 dos 11 tipos oferecidos nunca tinham
sido usados). Os 12 tipos antigos foram semeados **com os ids de sempre**, então
nenhum local precisou de migração.

**Quem cria informa o fator.** `tipo_local` é a chave de onde sai a intensidade
de limpeza; tipo sem fator cairia em 1,0 sem avisar. A resolução está em
`fatorIntensidadeLocal(local, fatorDoTipo?)`, nesta ordem: fator digitado no
local → fator do tipo no catálogo → `FATOR_POR_TIPO_LOCAL` (rede dos 12 antigos)
→ 1,0. Excluir tipo com locais vinculados é bloqueado; o caminho é inativar.

### locais
| Campo | Tipo | Observação |
|---|---|---|
| sede_id | string | **obrigatório — não existe local sem sede** |
| andar | string | Térreo, 1º andar, … |
| nome_local | string | |
| tipo_local | enum | sala · banheiro · corredor · area_comum · area_externa · copa · escada · recepcao · auditorio · almoxarifado · outros |
| metragem | número | m²; 0 gera alerta |
| fator_intensidade | número | intensidade do ambiente — multiplica o tempo das tarefas do local (leve 0,8 · normal 1,0 · densa 1,5). Ausente/≤0 = **padrão do `tipo_local`** (banheiro/copa 1,5 · área externa 0,8 · demais 1,0); preenchido, o valor digitado vence. **Substitui o antigo fator da categoria.** |
| ativo, observacoes, auditoria | | |

### tarefas
| Campo | Tipo | Observação |
|---|---|---|
| nome_tarefa, tipo_tarefa | string | |
| local_id | string | **obrigatório** |
| sede_id | string | **preenchido automaticamente a partir do local** |
| regra_calculo | enum | fixo · por_m2 · por_unidade · manual |
| tipo_servico | enum | natureza do esforço — multiplica o tempo: rotina 1,0 · pesada 1,5 · desincrustante 2,0. Ausente = rotina |
| tempo_base_min | número | total (fixo/manual) · min/m² (por_m2) · min/un (por_unidade) |
| quantidade | número | usada em por_unidade |
| frequencia | enum | diaria · semanal · quinzenal · mensal · sob_demanda |
| prioridade | enum | alta · media · baixa |
| depende_calendario | boolean | quando true, só é exigida em período letivo da sede (ver `periodos_letivos`) |
| critica | boolean | circuito essencial: não pode deixar de ser feita; nunca é cedida numa troca, e a de quem faltou é remanejada sozinha |
| critica_dias | string | CSV (0=dom … 6=sáb) dos dias em que a crítica vale; vazio = todo dia. Fora deles a tarefa é comum. Leia por `criticaNoDia` |
| janela_inicio, janela_fim | HH:mm | janela em que a tarefa pode ser feita: as duas pontas ou nenhuma (a validação recusa uma só ou invertida) |
| qualquer_horario | boolean | "Qualquer horário" escolhido no cadastro (apaga a janela). Ausente = ninguém escolheu: a crítica sem janela só troca de pessoa no mesmo horário no remanejo automático, e a lista mostra "horário a definir" |
| ativo, observacoes, auditoria | | |

### rotinas_planejadas
| Campo | Tipo | Observação |
|---|---|---|
| data | YYYY-MM-DD | |
| funcionario_id, sede_id, tarefa_id, local_id | string | todos obrigatórios |
| inicio_planejado, fim_planejado | HH:mm | fim = início + tempo_visual |
| tempo_previsto_min | número | tempo REAL da regra (usado em produtividade) |
| tempo_visual_min | número | arredondado para blocos (usado só na agenda) |
| blocos_ocupados | número | teto(previsto / bloco) |
| status | enum | planejada · realizada · nao_realizada · remanejada · cancelada · pendente |
| observacao, supervisor_id, criado_em, atualizado_em | | |
| origem_item_id, origem_inicio | string | item da rota padrão que gerou o bloco, e o início que ela mandava (alinhamento da geração) |
| titular_id | string | dono original quando a tarefa foi marcada "Feita por <colega>" no lugar de quem estava ausente; vazio = sem cobertura. Com ele, o supervisor só registra "feita". Só `registrarFeitaPor` e o remanejo automático gravam; o PUT da agenda não edita |
| remanejo_auto | string | JSON (`RemanejoAuto`): a tarefa crítica foi passada sozinha para outra pessoa porque o dono faltou. Guarda de quem saiu, o início e a observação de antes, as cedidas (bloco, registro e status) e o remanejo anterior, se houve. É o que alimenta o aviso e o "Desfazer". Só o servidor grava |
| assumida_de | string | **"Assume a rota de"** (11/12/2026): o bloco era da rota desta pessoa (ausente) e passou para a cedida — sozinho ou à mão (Cobertura, arrasto); se mudou de horário, o de antes fica em `origem_inicio`. Nas cópias do dia (rota padrão, "Repetir o dia") volta para ela (`semCoberturas`). Diferente do `titular_id`: não trava o registro do supervisor. Só o servidor grava |

### execucoes_realizadas (Fase 2)
| Campo | Tipo | Observação |
|---|---|---|
| rotina_id | string | FK para rotina planejada |
| sede_id | string | desnormalizado da rotina — existe só para a consulta composta (sede + data_execucao) não ler o dia de todas as sedes. A fonte da verdade continua sendo a rotina. |
| data_execucao | YYYY-MM-DD | |
| status_realizado | enum | conforme_planejado · com_atraso · parcial · nao_realizada · remanejada · cancelada |
| inicio_real, fim_real | HH:mm | opcionais |
| tempo_real_min | número | |
| justificativa | string | obrigatória quando desvio > parâmetro ou status crítico |
| observacao, supervisor_id, criado_em, atualizado_em | | |

### modelos_rotina (Fase 2)
Cada linha é um item de um modelo (template) de rotina; o modelo é o conjunto
de linhas com o mesmo `nome_modelo` + `sede_id`.

| Campo | Tipo | Observação |
|---|---|---|
| nome_modelo | string | identifica o modelo dentro da sede |
| sede_id | string | |
| funcionario_id, tarefa_id, local_id | string | o que será recriado ao aplicar |
| inicio_planejado | HH:mm | |
| duracao_min | number | duração do item no snapshot (rota padrão); a geração reproduz fielmente sem recalcular |
| padrao | boolean | marca este item como parte da **rota padrão** da sede. A rota padrão é a **união** dos itens marcados assim — a sede pode ter a camada de todo dia + camadas por dia da semana |
| evento | boolean | marca o modelo como **rotina de um tipo de evento** (formatura, feira, prova). **Excludente com `padrao`** — se um evento virasse rota padrão, o "Gerar o dia" montaria a programação do evento todos os dias. |
| dias_semana | string | CSV numérico (0=dom … 6=sáb) dos dias em que **este item** vale. Vazio = todo dia (é o valor de toda rota salva antes deste campo). Excludente com `evento`: evento não tem dia da semana, é aplicado na data dele |
| substitui | boolean | **como a camada entra no dia**: `true` = substitui o dia inteiro nos dias em que vale; ausente = acrescenta. Exige `dias_semana` preenchido, e **duas camadas não podem substituir o mesmo dia** (barrado no serviço) |
| criado_por, criado_em | auditoria | |

**Rota padrão em camadas.** A recorrência mora no **item**, não na tarefa. O
`dias_semana` da *tarefa* se aplica a toda ocorrência dela na rota, então não
consegue expressar "Maria na segunda, João na quarta" nem "mesma tarefa, outro
horário no sábado" — os dois itens sobreviveriam nos dois dias. No item, consegue.
O supervisor salva a rota de todo dia e, depois, uma camada por dia da semana
(marcando os dias); o "Gerar o dia" monta o que vale na data.

**A intenção da camada é declarada, não inferida.** A união silenciosa era ambígua:
duas camadas com a mesma tarefa em horários diferentes podiam significar "mudou de
horário na segunda", "acontece duas vezes na segunda" ou "cadastrei sem perceber", e
o sistema escolhia sempre a terceira leitura — duplicando. Salvar o **dia inteiro**
da segunda como camada era o caminho natural para o erro. Por isso, ao escolher
dias, o formulário exige dizer:

- **acrescenta** — soma à rota de todo dia (serviço extra da segunda);
- **substitui** — só ela monta esses dias (a segunda tem programação própria).

Resolução na projeção: se existe camada `substitui` valendo na data, o dia é montado
**só** por ela (as outras saem com o motivo `substituido_por_camada`); caso
contrário, é a união das camadas que acrescentam.

**Limite conhecido:** marcar uma camada como `substitui` **não remove** blocos de um
dia que já foi gerado — a geração só acrescenta ou alinha, nunca apaga.

**Id do item é estável** (`mi_<camada>_<funcionário>_<tarefa>_<ocorrência>`), e não
aleatório. A única forma de mudar a rota é **re-salvá-la** a partir de um dia
montado; com id aleatório, todo vínculo `origem_item_id` dos blocos já gerados se
perdia a cada salvamento e a geração criava duplicatas. O horário **não** entra na
identidade — é justamente ele que muda. Limite: se a mesma pessoa faz a mesma tarefa
duas vezes na camada e uma é removida, a numeração da outra desloca e o vínculo se
perde.

Aplicar um modelo recria as rotinas passando pelas validações normais —
itens que conflitam na data de destino são pulados e contabilizados.

**Rotinas de evento:** o "tipo de evento" é o próprio `nome_modelo`
("Formatura", "Feira de Ciências") com `evento = true`. O supervisor monta o
primeiro evento na agenda, salva como modelo de evento e, nos seguintes, aplica
**com antecedência** (no dia do evento não há tempo de programar). No dia:
gera-se a rota padrão normalmente e aplica-se o evento por cima — o que
conflitar de horário é pulado e informado.

**Rota padrão + "Gerar o dia":** o modelo marcado como `padrao` é a rota padrão
da sede. Na agenda, um dia vazio oferece **"⚡ Gerar o dia da rota padrão"**, que
reproduz a rota fielmente (tempo exato gravado em `duracao_min`, sem re-encaixar
na grade), de forma **idempotente** (não duplica) e **adaptativa** (pula
ausentes, dias de folga pela escala e tarefas `depende_calendario` fora do
período letivo). Implementado em `gerarDiaDaRotaPadrao` (`services/modelosService.ts`).

### qualificacoes_funcionario
O que cada funcionário possui do catálogo `requisitos` (aptidão/treinamento).
EPI não entra aqui — é exigido pela tarefa, não "possuído" pela pessoa.

| Campo | Tipo | Observação |
|---|---|---|
| funcionario_id | string | |
| requisito_id | string | FK para `requisitos` (tipo aptidao ou treinamento) |
| sede_id | string | herdado do funcionário (filtro por sede) |
| validade | YYYY-MM-DD | vazio = não expira; vencida **bloqueia** a alocação |
| nivel | enum | `apto` · `experiente` · `referencia` (vazio = apto). **Só ordena sugestões** — quem tem a qualificação válida executa, seja qual for o nível. É degrau de HABILITAÇÃO, não avaliação de desempenho. |
| observacao | string | |

Uma tarefa exige requisitos pelo CSV de ids em `tarefas.requisitos`. Quem não
tem (ou está vencido) é **bloqueado** na alocação — no cliente e no servidor.
O `nivel` não participa desse bloqueio: ele alimenta a sugestão "★ Habilitados"
na lista de tarefas, para direcionar quem chamar primeiro (ex.: montagem de
palco num evento).

### servicos_eventuais
Trabalho fora da rota, lançado depois (`types/ServicoEventual.ts`). Com pessoa, conta na
ocupação (ver docs/03 › Serviço eventual na ocupação).

| Campo | Tipo | Observação |
|---|---|---|
| sede_id | string | obrigatório |
| funcionario_id, local_id, categoria_id | string | opcionais ("") |
| data | YYYY-MM-DD | obrigatório |
| tipo | enum | eventual · imprevisto |
| descricao | string | obrigatório |
| inicio, fim | HH:mm | com os dois, vale o horário |
| tempo_min | number | só sem horário |
| observacao, supervisor_id, auditoria | | |
| exigencia | enum | atendimento · organizacao · manutencao (19/11/2026) · cargas · nao_sei — obrigatório ao lançar "Apoio a outro setor" (18/11/2026); "" = não classificado |
| libera_rota | boolean | empréstimo a outra unidade (23/11/2026): a pessoa sai da rota no horário; só com "Apoio a outro setor", pessoa, início e fim |
| sede_destino_id | string | **cessão** (09/12/2026): o empréstimo é para esta sede do sistema, e a pessoa aparece na agenda de lá na janela. Só com `libera_rota`, diferente de `sede_id`; não muda depois de gravado. Consultado por igualdade (índice automático) |
| assume_rota_de | string | **"Assume a rota de"** (11/12/2026): só na cessão, id de uma pessoa da sede de DESTINO. Nos dias em que ela está ausente, os blocos dela que cabem inteiros na janela passam sozinhos para a cedida (ao pedir e ao gerar o dia). Só quem opera o destino grava; não muda depois de gravado |

### ausencias
Faltas, atestados, férias e folgas. Durante a ausência a agenda do funcionário
fica bloqueada (alocação é rejeitada no cliente e no servidor) e as tarefas já
planejadas dele entram no painel de cobertura para remanejamento.

| Campo | Tipo | Observação |
|---|---|---|
| funcionario_id | string | obrigatório |
| sede_id | string | herdada do funcionário |
| tipo | enum | falta · atestado · ferias · folga · banco_horas · outro (`banco_horas` = compensação, desde 23/10/2026; o tipo só rotula — nenhuma conta usa) |
| data_inicio, data_fim | YYYY-MM-DD | período inclusivo |
| observacao, auditoria | | |

### periodos_letivos
Calendário acadêmico por sede. Fora do período (férias/recesso), as tarefas com
`depende_calendario` deixam de ser exigidas na cobertura da agenda. Cadastro de
administrador (catálogo global por sede).

| Campo | Tipo | Observação |
|---|---|---|
| sede_id | string | **obrigatório — o calendário é por sede** |
| nome | string | ex.: "2026.2" |
| data_inicio, data_fim | YYYY-MM-DD | intervalo do período (inclusivo) |
| dias_semana | string | CSV de índices 0..6 (dias com aula); vazio = todos os dias do intervalo |
| ativo, auditoria | | |

### feriados
Dias em que **não há operação**: feriado, recesso, dedetização, evento que fecha a
sede. Cadastro de administrador. Um registro cobre um **intervalo** — recesso de
julho é uma linha, não quinze.

| Campo | Tipo | Observação |
|---|---|---|
| sede_id | string | **vazio = todas as sedes** — o caso comum, já que as 18 são em Fortaleza (feriado nacional/estadual/municipal se cadastra uma vez). Preenchido, fecha só aquela sede |
| nome | string | aparece na recusa da geração: "Independência", "Recesso de julho" |
| data_inicio, data_fim | YYYY-MM-DD | intervalo inclusivo; iguais quando é um dia só |
| ativo, auditoria | | |

**Efeito:** `feriadoDoDia` (em `lib/calculations.ts`) é consultada pela geração do
dia e pela geração sombra — as duas pela mesma função. Data fechada faz o "Gerar o
dia" **recusar**, informando o nome, em vez de gerar zero em silêncio.

Não confundir com `periodos_letivos`: aquele responde *"esta tarefa que depende do
calendário é exigida hoje?"*; este responde *"existe operação hoje?"*.

**Escopo deliberadamente raso:** existe ou não existe operação. Não há "operação
reduzida" porque nada leria esse estado hoje — equipe reduzida se resolve na escala
e nas ausências, que já existem.

### historico
Log de alterações preenchido automaticamente: toda escrita em qualquer tabela
gera um registro com autor (da sessão) e horário. Implementado como decorator
do `DataSource` ([lib/historico.ts](../lib/historico.ts)) — nenhum serviço
precisa logar manualmente.

| Campo | Tipo | Observação |
|---|---|---|
| tabela | string | onde ocorreu a alteração |
| registro_id | string | id do registro alterado |
| acao | enum | criar · atualizar · excluir |
| resumo | string | nome do registro criado ou campos alterados |
| usuario | string | e-mail da sessão ("sistema" quando automático) |
| criado_em | ISO 8601 | |

Não registra as próprias linhas nem as de `cache_resumo` (dado derivado que o
sistema regrava sozinho), `uso_telas` e `eventos_quadro` (já é um registro imutável
com autor e instante).

### cache_resumo
Resumo do Chromos (`/api/chromos/resumo`) já calculado, para não reler o mês
inteiro de todas as sedes a cada pedido (~9,5 mil leituras em outubro/2026).
Uma releitura custa uma leitura. Dado **derivado**: fica fora do histórico.

| Campo | Tipo | Observação |
|---|---|---|
| id | string | `<de>_<ate>`, ex.: `2026-10_2026-10` |
| corpo | string | a resposta, em JSON |
| expira_em | ISO 8601 | mês aberto: 30 min; período já fechado: 1 dia |
| criado_em | ISO 8601 | |

### uso_telas
Coleta temporária (05 a 18/11/2026, datas em `lib/usoTelas.ts`): quais telas foram
abertas, por dia, perfil e sede. **Sem pessoa, sem hora e sem contagem**: é só
"abriu ou não naquele dia". Fora do histórico, sem rota de leitura. Apagar até
19/12/2026 e tirar a coleção e o código depois da análise. Em sede com um
coordenador só, ainda dá para deduzir quem é: não usar para avaliar pessoa.
Ao ler: abrir a Rotina registra `dia` na sede que abriu por padrão, e todo uso de
Semana passa antes pelo Dia. "Abriu" não quer dizer que foi essa a sede ou o modo
que a pessoa queria, e `dia` e a primeira sede da lista saem inflados.

| Campo | Tipo | Observação |
|---|---|---|
| id | string | `<dia>__<perfil>__<sede_id>__<tela>` |
| dia | string | YYYY-MM-DD, no fuso da operação |
| perfil | string | coordenador ou supervisor |
| sede_id | string | |
| tela | string | central, dia, semana, acompanhamento, ficha_pdf |

### parametros
| Campo | Tipo | Observação |
|---|---|---|
| chave | string | ex.: `bloco_agenda_min` |
| valor | string | convertido conforme `tipo` |
| tipo | enum | numero · percentual · min_por_m2 · texto |
| descricao | string | |
| sede_id | string | `geral` ou id da sede (override) |
| editavel_por_supervisor | boolean | |
| ativo, auditoria | | quem alterou e quando |

**Resolução de parâmetros:** padrão do sistema → sobrescrito pelos registros
`geral` → sobrescrito pelos registros da sede.

**Parâmetros iniciais:**

| chave | valor | tipo | escopo |
|---|---|---|---|
| bloco_agenda_min | 30 | numero | geral |
| ocupacao_baixa | 60 | percentual | geral |
| ocupacao_adequada | 85 | percentual | geral |
| ocupacao_alta | 100 | percentual | geral |
| desvio_justificativa_percentual | 30 | percentual | geral |
| min_execucoes_ajuste | 3 | numero | geral |
| desvio_ajuste_percentual | 15 | percentual | geral |

Os três limites de ocupação (`ocupacao_baixa`/`adequada`/`alta`) só são
alteráveis por **administrador**, independentemente da flag
`editavel_por_supervisor`: são a régua que mede a operação do supervisor
(`CHAVES_SO_ADMINISTRADOR` em `lib/permissions.ts`).

## Google Sheets (banco provisório)

Uma planilha com **11 abas** com exatamente os nomes das tabelas acima
(`usuarios`, `funcionarios`, `sedes`, `locais`, `tarefas`,
`rotinas_planejadas`, `execucoes_realizadas`, `parametros`, `modelos_rotina`,
`ausencias`, `historico`). A linha 1 é o
cabeçalho com os nomes das colunas; cada linha seguinte é um registro.
Booleanos são gravados como `TRUE`/`FALSE`; datas/horas como texto.

O endpoint `POST /api/setup` (admin) cria as abas e cabeçalhos automaticamente
— ver [06-setup-google-sheets.md](06-setup-google-sheets.md).

## Coleção de infraestrutura: `medicao_leituras` (01/12/2026)

Não é tabela do `DataSource` (não está no `MapaTabelas`): só o adaptador do Firestore escreve, por
`lib/medidorLeituras.ts`. Um documento por dia (`AAAA-MM-DD`, fuso de Fortaleza) com `acoes` (por
`tela__METODO__rota`: `leituras` e `pedidos`) e `tabelas` (leituras por coleção), somados com
`FieldValue.increment` no máximo uma vez por minuto por instância. Tela, método, rota e id do pedido vêm de
cabeçalhos que o middleware põe (`x-tela` pelo Referer, só da mesma origem; o resto, do próprio pedido),
sem id de registro. Fora de requisição (script) conta como `fora-de-requisicao`. Sem pessoa nem sede. As
Rules negam acesso ao cliente.
