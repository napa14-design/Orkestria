# 📓 Diário de mudanças — Orkestria

> **Convenção:** toda mudança no sistema gera uma nova entrada **no topo** deste
> arquivo (a entrada mais recente é sempre a primeira). Cada entrada tem data,
> título, o que mudou e os arquivos principais tocados. Quem for trabalhar no
> projeto (pessoa ou IA) deve ler a primeira entrada para saber o estado atual.

---

## 2026-12-17 — CESIU: rota semanal (uma rota padrão por dia da semana), sem sábado (correção de dado, sem mudança de código)

Planilha nova da coordenação, com a rota de cada pessoa **diferente em cada dia, de segunda a sexta**, e uma pessoa
nova no lugar de outra da equipe. Decisões do dono: a pessoa que sai deixa a rota (o cadastro dela é tratado pela
tela); a nova entra **provisória**; o sábado sai; as listas sem horário de cada dia entram depois da saída, como na
rota antiga da CESIU.

- **Caminho:** cada dia da semana importado numa data de trabalho vazia (01 a 05/03/2027) pelo `aplicarImportacao` e
  marcado como padrão daquele dia pelo `usarDiaComoPadrao` ("Rota padrão · seg" … "· sex"); as camadas antigas que
  sobraram (o "todo dia", 159 itens, e o sábado, 21) apagadas; os blocos de trabalho apagados. Ensaio no banco de
  memória com os nomes reais da sede antes, mesmo resultado.
- **Resultado:** 717 itens de rota (143, 145, 142, 145 e 142 por dia); 9 locais e 47 tarefas novos (107 e 170 no
  total), todas com grupo de atividade; projeção sem gravar: segunda 143 blocos, terça 145, sábado 0.
- **Planilha → cadastro:** vale o horário; LANCHE/INTERVALO viram pausa na ficha (o lanche da tarde que muda de horário
  conforme o dia ficou fora: aparece como tempo livre); "Lanche" escrito num banheiro virou limpeza de WC; nomes que já
  existiam com outra grafia foram para o local/tarefa do cadastro; a lista sem horário depois da saída entra em
  sequência a partir da saída, com a duração do mesmo setor na semana (ou 10 min). Escala seg–sex.
- **Pessoa nova provisória:** não está no Quadro da Infra e não tem dado do RH. Entrou só no Orkestria, com os campos
  do RH vazios e uma observação na ficha, **sem** o aviso de admissão ao Chromos (a CESIU é sede em que o aviso é
  aplicado sozinho; uma matrícula inventada iria parar lá). Quando o RH chegar: completar a ficha e enviar a admissão.
- Nada de bloco antigo para limpar: a CESIU não tinha dia gerado de 17/12 em diante.

---

## 2026-12-16 — Resumo do Chromos: o mês corrente fica 6 h no cache (era 30 min)

A medição mostrou o resumo do Chromos (`/api/chromos/resumo`) como o maior gasto, e crescendo: cada geração relê o mês
inteiro de todas as sedes, então o custo sobe até o dia 31 (3,9 mil leituras por chamada em 02/12; 31,6 mil em 15/12, 4
chamadas = metade das leituras do dia). O Chromos chama de 1 a 4 vezes por dia, espaçado, e com 30 min de cache quase
toda chamada relia tudo. Decisão do dono: o resumo pode mostrar até 6 h de atraso (`CACHE_BANCO_MS`,
`services/resumoExecutivoService.ts`). Período fechado continua guardado por um dia.

- `testes/cache-resumo.test.ts`: 5h50 ainda vale, 6h01 venceu. O teste agora usa um período só dele — o cache em memória
  vale para o arquivo inteiro, e o período de outro teste voltava da memória sem gravar no banco (com 30 min passava
  despercebido).
- Se ainda pesar no fim do mês: guardar os dias já fechados e recalcular só o de hoje.

---

## 2026-12-15 — Leituras: pôr tarefa na agenda lê só os blocos da pessoa; o medidor não perde mais a contagem

Diagnóstico do contador de leituras (`medicao_leituras`, 02 a 15/12): ~1,33 mi leituras do sistema (piso — ver abaixo),
56% na Agenda. O maior consumo era **pôr uma tarefa na agenda** (`POST /api/rotinas`): 750 a 1.450 leituras por card
solto, 24% de tudo (em 07/12, 152 cards custaram 220 mil leituras).

- **Causa:** a validação do bloco novo lia o dia **da rede inteira** (`getRotinasByData(data)` sem sede, ~17 sedes) e
  depois filtrava os blocos da pessoa. Agora lê só os dela, de qualquer sede (`getRotinasDaPessoaNoDia`, duas
  igualdades, sem índice composto — conferido no Firestore real). Mesma validação: o choque com bloco dela em outra
  sede (cessão) continua sendo visto. Teste em `testes/leituras.test.ts`, vermelho com o código antigo.
- **Medidor:** a descarga da contagem era solta (`void`) e congelava com a função depois da resposta; acordava minutos
  depois com `DEADLINE_EXCEEDED` e a soma se perdia — os números da medição são um piso. Agora vai em `after()` (a Vercel
  segura a função até gravar); fora de um pedido (script, teste) segue o jeito antigo.
- Fica para depois, com os números novos: lançar ausência (~1.440 leituras), o "Repetir o dia" (também lê o dia da rede).

---

## 2026-12-14 — Tela de erro no lugar da página branca

Um "Mover" da Cobertura na UniBenfica terminou em página branca, sem gravar e sem nenhum pedido chegar ao servidor (sem
log na Vercel) — erro de JavaScript na página, que o Next mostra como página branca ("Application error") quando não
há `error.tsx`. Não deu para achar a causa sem a mensagem.

- `components/TelaDeErro.tsx`, usado por `app/(app)/error.tsx` (erro numa tela: o menu continua) e `app/error.tsx`
  (erro no layout das telas): "Algo deu errado nesta tela", o texto do erro, a tela e a hora, "Detalhes técnicos" (as
  primeiras linhas da pilha), "Tentar de novo" (refaz a tela sem recarregar) e "Recarregar a página". Pede print ao
  administrador se repetir. Só o texto do erro — nada do cadastro.
- Conferido com uma página temporária que quebra de propósito (apagada antes do commit).
- Os avisos `[medidor] não gravou a contagem de leituras ... DEADLINE_EXCEEDED` nos logs não têm relação: a gravação
  da contagem é "por fora" e a função congela depois de responder; ela acorda minutos depois com o prazo estourado.
  Só a contagem se perde.

---

## 2026-12-14 — Cobertura de ausência: linhas em duas linhas fixas

Pedido do dono, com print da tela da UniBenfica (44 tarefas na Cobertura): numa linha só, o nome longo da tarefa
empurrava a caixa "remanejar para" para fora da tela, e cada linha quebrava num lugar diferente. Agora cada tarefa tem
hora e nome em cima e, embaixo, a caixa (larga o bastante para ler "às HH:MM, no horário dela", até 520 px) com o
"Mover" ao lado — igual em todas. Só layout, `components/agenda/CoberturaPanel.tsx`; a caixa ganhou rótulo para leitor
de tela.

---

## 2026-12-11 — Cessão: encaixe no horário da cedida

A coordenação da UniBenfica tem as cedidas do colégio das 07 às 17 cobrindo gente que trabalha das 13 às 22h30. O
"Assume a rota de" só passava o que cabia na janela, e a Cobertura movia no horário original — dava "fora do
expediente" e ela não conseguia remanejar.

- **Encaixe** (`primeiroEncaixe`, `lib/emprestimo.ts`, pura): o primeiro horário livre da cedida na janela da cessão,
  desviando das tarefas e das pausas dela (e, hoje, só de agora em diante).
- **"Assume a rota de"**: depois do que cabe no mesmo horário, o resto da rota da ausente vai, na ordem, para os
  horários livres da cedida. O horário de antes fica em `origem_inicio`, e a cópia do dia (`semCoberturas`) devolve
  a tarefa à titular nele.
- **Cobertura de ausência**: `avaliarCandidatos` oferece a cedida "às HH:MM, no horário dela", validada nesse
  horário; o "Mover" leva a tarefa para lá. O servidor revalida tudo no `updateRotina`.
- **Passada à mão também guarda de quem era** (achado do auditor): o `updateRotina` marca `assumida_de` (e o
  horário de antes em `origem_inicio`) quando o bloco sai de alguém ausente para a cedida — Cobertura, arrasto ou
  automático. Sem isso, salvar um dia das férias como rota padrão tirava a tarefa da titular. Hoje, o encaixe
  começa no próximo múltiplo de 5 min.
- **Dado**: 6 cessões retroativas das duas cedidas do colégio para a UniBenfica (09 a 11/12, 07–17), gravadas pelo
  administrador — a coordenação só pede de hoje em diante.
- Testes: E1–E5 em `testes/assumeRota.test.ts`; R1, P5, G1, G2, G7 e G8 atualizados (a tarefa fora da janela agora é
  encaixada, não fica na Cobertura). Arquivos: `lib/emprestimo.ts`, `lib/redistribuicao.ts`, `lib/calculations.ts`,
  `services/cessaoService.ts`, `services/rotinasService.ts`, `components/agenda/CoberturaPanel.tsx`, `docs/03`.

---

## 2026-12-11 — Cessão: "Assume a rota de" e a ficha da cedida

Pedido da coordenação da UniBenfica (equipe pela metade nas férias, com gente emprestada do colégio): ela repassava
a rota da colega de férias bloco por bloco, todo dia, e a pessoa emprestada não saía na ficha impressa para assinar.

- **"Assume a rota de"** (campo `assume_rota_de` na cessão): no "Pedir de outra sede", quando alguém da sede tem
  ausência no período, a coordenação diz de quem é a rota que a cedida assume (com uma ausente só, já vem escolhida).
  Nos dias em que a titular está ausente, cada bloco dela que cabe inteiro na janela passa para a cedida
  (`passarRotaAosCedidos`), ao pedir e ao **gerar o dia**, antes do remanejo das críticas. Mesma validação do arrasto;
  com qualquer alerta, fica com a ausente, na Cobertura. O bloco guarda de quem era (`assumida_de`, novo em
  `rotinas_planejadas`) e ganha a observação "Rota de X (cessão)".
- **Composição com a rota padrão** (achados do auditor): `semCoberturas` devolve o bloco assumido à titular — salvar
  um dia das férias como rota padrão, ou repetir o dia, copia a rota DELA. E o alinhamento da geração (`projecaoDia`)
  não realinha mais bloco cujo dono difere do item da rota (vale para todo arrasto): realinhar levava o bloco da
  cedida para fora da janela.
- **Ficha impressa**: a cedida sai na ficha do destino, só com os blocos que a cessão cobre e só com o nome; na
  origem, os blocos da janela do empréstimo saem da ficha de quem foi emprestado(a).
- **Segurança**: só quem opera o destino grava (a origem leva 403 antes de qualquer leitura); titular conferida no
  último dia antes de gravar o primeiro; id com formato conferido; a cessão com rota não muda dia nem horário pela
  edição; a origem não recebe o campo no GET; `updateRotina` ganhou `seAindaFor` (não toma bloco que já mudou de dono).
- **Limites**: ausência lançada depois de o dia gerado não dispara nada (gere de novo ou use a Cobertura); a
  titular que volta antes não recebe de volta o que já passou; a crítica que o remanejo automático já deu a um colega
  antes do pedido fica com ele.
- Testes: `testes/assumeRota.test.ts` (31) e `testes/fichaCessao.test.ts` (9). Arquivos: `services/cessaoService.ts`,
  `services/fichaPdf.ts`, `services/modelosService.ts`, `services/rotinasService.ts`,
  `services/servicosEventuaisService.ts`, `app/api/servicos-eventuais/route.ts`, `components/EmprestimosEntreSedes.tsx`,
  `lib/calculations.ts`, `lib/projecaoDia.ts`, `lib/schema.ts`, `types/`, `docs/02` e `docs/03`.

---

## 2026-12-11 — Benfica (colégio): 2 ASG novas cadastradas (correção de dado, sem mudança de código)

A pedido do dono, para a UniBenfica poder pedi-las por cessão durante as férias de lá. Dados do quadro da Infra
(nome completo, matrícula, empresa, admissão em 09/12); cadastradas pelo mesmo `createFuncionario` da tela, então cada
uma gerou o evento `adm_` para o Chromos (conferido na leitura de volta). O quadro não traz horário: entraram com o
mais comum das ASG da sede (07:00–17:00, pausas 09:00/11:30–13:00/15:00, seg–sáb), e a coordenação ajusta.

---

## 2026-12-10 — Aldeota: as rotas que sobraram da planilha (correção de dado, sem mudança de código)

As 3 rotas da planilha que ficaram de fora na entrada abaixo não têm a quem ir: os nomes não estão mais no quadro.
Decisão do dono: "coloca todo mundo e a coordenadora arruma".

- **2 rotas** foram para as 2 pessoas cadastradas na sede que não estavam na planilha, com a jornada e as pausas da
  rota que receberam (13:00–22:00), escala seg–sáb e turno integral. Mesmo caminho da importação, no dia 11/12, e a
  rota padrão regravada com o dia inteiro: **80 itens de rota e 80 blocos** (450 e 480 min de tarefa; o vão de 30 min
  de uma delas é o da planilha).
- **A 3ª rota** entrou **só no catálogo** (`createLocal`/`createTarefa`): 7 tarefas sem ninguém escalado, mais 2 que
  já existiam pelo nome. A coordenação escala quem for fazer.
- Total da sede: **55 locais, 83 tarefas**. Antes de gravar, o script conferiu que a sede estava como a 1ª parte
  deixou (senão parava); o ensaio no banco de memória rodou as duas partes em sequência e deu os mesmos números.

---

## 2026-12-10 — Aldeota: rota importada (correção de dado, sem mudança de código)

A sede tinha 5 pessoas cadastradas, com horário genérico, e nenhum local, tarefa ou rota. A planilha da coordenação
("Rota de Trabalho ASG") não segue o modelo: não tem local, as pausas vêm como linhas e há observações sem horário. Foi
convertida à mão para o modelo e gravada pelo caminho da tela Importar (`analisarRota` → `aplicarImportacao`), no dia
11/12, salvando como rota padrão. Antes, um ensaio no banco de memória com a mesma sequência deu o mesmo resultado.

- **3 pessoas** entraram com rota: as que a planilha e o cadastro têm em comum (casadas pelo nome completo). A jornada
  e as pausas delas passaram a ser as da planilha; a escala seg–sáb ficou, por decisão do dono (a rota também vale no
  sábado). **39 locais, 51 tarefas, 51 itens de rota e 51 blocos** em 11/12; cada pessoa com o dia cheio (495, 480 e
  480 min de tarefa na jornada líquida), sem nenhum aviso.
- **3 pessoas da planilha não estão cadastradas** e esperam os dados de RH (nome completo, matrícula, empresa,
  admissão). Outras 2 cadastradas não estão na planilha; o dono trata o cadastro delas.
- **Planilha:** vale o horário, não a coluna TEMPO; as observações sem horário ficaram de fora; um café no mesmo
  horário de duas limpezas saiu da rota (decisão do dono); os locais foram deduzidos do nome da tarefa. Categoria, EPI
  e gênero ficaram vazios.

---

## 2026-12-09 — Cessão entre sedes: o destino pede a pessoa, a origem é avisada e pode tomar de volta

Pedido da coordenação de uma unidade pequena com metade da equipe de férias: precisava passar tarefas para gente do
colégio vizinho, e só o administrador cruzava sedes. Decisão do dono: quem opera a sede que precisa **pede e já fica**
com a pessoa (sem aprovação); a sede de origem vê um aviso na agenda e pode **tomar de volta**.

O dado é o empréstimo que já existia (eventual "Apoio a outro setor" com `libera_rota`, gravado na origem) com a coluna
nova `sede_destino_id`. Na origem nada muda: a pessoa sai da rota na janela e as críticas passam sozinhas. No destino ela
aparece no dia como cópia mínima do cadastro (jornada = janela, pausas cortadas nela) e recebe tarefa só com o bloco
inteiro na janela. Regras completas em `docs/03` ("Cessão a outra sede").

- **Telas:** Remanejo entre sedes ganhou "Pedir de outra sede" (no mesmo formulário do empréstimo) e a lista "Cedidas a
  esta sede" com **Devolver**; o "Excluir" do empréstimo vira **Tomar de volta**. Na agenda, uma linha de aviso nos dois
  lados, com o botão; vale só o dia, e hoje corta na hora de agora. Emprestar para uma sede do sistema também vira cessão.
- **Depois de tomada de volta,** o bloco que ficou no destino aparece na coluna "Não está mais cedido(a)" e vai para a
  Cobertura de ausência; ninguém o fecha como feito no nome dela (`FORA_DA_CESSAO`, também no "Fechar o dia").
- **Caminhos laterais fechados** (revisão de segurança antes de codar): "Repetir o dia" não copia quem é de outra sede;
  "aplicar modelo" só põe a pessoa na data com cessão; a cessão vale só enquanto a pessoa é da sede que cedeu e está no
  quadro; mensagens para a outra sede não dizem o tipo da ausência nem o desligamento; o destino não mexe no passado; o
  pedido de vários dias confere todos antes de gravar o primeiro; a pessoa e o destino da cessão não se editam.
- **Leitura:** o "Fechar o dia" passou a ler a ficha de cada pessoa com bloco aberto no dia (uma leitura por pessoa) para
  saber quem é de fora.
- **Limites:** a visão da semana não mostra as cedidas; "Trocar tarefas" é só entre a equipe da sede; o remanejado na
  origem não volta sozinho; o administrador segue remanejando entre sedes sem cessão.

Portão da doutrina:
1. Elimina o pedido ao administrador e o remanejo que só ele fazia, bloco a bloco.
2. É operação.
3. Um pedido no lugar de uma troca de mensagens e N arrastos do administrador.
4. Some sozinho: o aviso e a coluna só existem no dia com cessão gravada.
5. O caminho básico é um formulário, sem atalho.
6. Derivado do dado que já existia (o empréstimo); a coluna nova é só o destino.

Revisões da primeira versão: auditor **reprovou** e segurança **bloqueou**, corrigido antes de subir. O coordenador de
uma sede só não tinha de onde pedir (a lista de sedes era a do escopo dele: rota nova `/api/cessoes/sedes`, só id e
nome); o "Excluir" da lista apagava a cessão de hoje inteira e liberava "feita" falso na origem (agora corta ou recusa,
como o "Tomar de volta"); tomada de volta no meio da janela deixava o bloco depois do corte fora da cobertura
(`equipeComCessoes`); o Acompanhamento não oferecia "Feita por…" ao bloco devolvido; o pedido de um dia não conferia
escala, ausência nem horário; o código do erro ainda distinguia desligada de inexistente; o requisito vencido mostrava a
validade da qualificação à outra sede; e as consultas por pessoa passaram a filtrar a data.

Segunda rodada (segurança bloqueou de novo, auditor reprovou de novo, os dois por efeito das correções): a conferência do
pedido virou consulta silenciosa de ausência da rede — agora confere o horário antes da ausência e, em vários dias, recusa
sem dizer a data; desligada responde igual a inexistente também em dia sem expediente; mover a cessão para hoje cedo pelo
PUT e lançar pela origem com data passada são recusados (o administrador apaga a passada lançada por engano). E a tomada
de volta no meio do dia mandava para a Cobertura também o bloco que ela já fez dentro da janela: a Cobertura agora só
recebe o que a janela não cobre (conferido na tela, cortando às 17h uma cessão das 16h às 21h30).

Terceira rodada: cessão de hoje só a partir da hora de agora (pedida às 10h das 7h às 11h30, tirava da origem a manhã
que ela trabalhou lá), exceto para o administrador; no pedido de vários dias a pessoa é conferida antes do período
(desligada e inexistente respondiam diferente); o administrador que exclui cessão de hoje já terminada apaga, em vez de
esticá-la até agora; e o filtro da Cobertura vale só para as órfãs (o painel segue vendo o dia inteiro ao sugerir quem
está livre).

Versão final: segurança **libera com ressalvas** e auditor **aprova com ressalvas** (4ª rodada). Contrato do DataSource
rodado também contra o emulador do Firestore. Riscos aceitos, documentados aqui: qualquer coordenador vê nome e horário
das pessoas de outra sede ao pedir (sem registro dessa leitura); o pedido do destino remaneja as críticas na origem, e
"Tomar de volta" não desfaz; a origem pode agendar a pessoa dentro da janela cedida sem alerta; sem transação entre dois
pedidos simultâneos. Ficam por fazer: visão da semana sem as cedidas; cessão de vários dias pedida hoje começa todos os
dias na hora de agora (pedir hoje e amanhã-em-diante separados); duas cessões no dia mostram só a 1ª janela no aviso.

Testes: `testes/cessao.test.ts` (65 casos: os de ataque da revisão de segurança, de A a E, e os das revisões). Cada trava
foi desligada uma a uma, e o teste dela falhou. Tela conferida no papel de coordenador (pedido, aviso na origem com o nome
do destino, tomar de volta, cobertura no destino).

Arquivos: `services/cessaoService.ts` (novo), `app/api/cessoes/{candidatos,recebidos,encerrar}`, `lib/emprestimo.ts`,
`lib/schema.ts`, `types/ServicoEventual.ts`, `services/{servicosEventuais,rotinas,execucoes,modelos}Service.ts`, `app/api/cessoes/sedes`, rotas de
`servicos-eventuais` e `rotinas`, `components/EmprestimosEntreSedes.tsx`, `components/agenda/AvisoCessoes.tsx`,
`app/(app)/rotinas/{page.tsx,useRotinaData.ts}`, `app/(app)/acompanhamento/page.tsx`, `docs/02`, `docs/03`.

## 2026-12-08 — Agenda: quem está ausente mostra o dia em que volta

Pedido da coordenação: no dia gerado, a coluna de quem está de férias dizia só "Férias", e para saber quando a
pessoa voltava era preciso abrir Ausências. Agora o selo da coluna e o carimbo sobre ela dizem
"Férias · volta 14/12" (vale para todo tipo de ausência). A volta é o primeiro dia de trabalho depois do fim
da ausência: pula a folga da escala (férias até sexta, escala seg–sex → segunda) e os feriados da sede. Não
enxerga outra ausência emendada logo depois: essa só aparece quando chegar o dia dela.

Arquivos: `lib/calculations.ts` (`diaDeVolta`), `app/(app)/rotinas/useRotinaData.ts`, teste em
`testes/dia-de-volta.test.ts`.

## 2026-12-03 — Agenda: o balão da tarefa do fim do dia não sai mais da tela

Relato da coordenação: na última tarefa do dia, o balão de detalhes ficava pela metade e não dava para editar o
horário. O balão se posicionava supondo 230px de altura; com nome longo e o "Editar" aberto, ele passa de 300px,
e o "Salvar" ficava abaixo da borda. Rolar a página para alcançá-lo fecha o balão. Agora a altura é medida (e
remedida ao abrir o "Editar"), o balão sobe o que precisar e, em tela muito baixa, rola por dentro sem fechar.

Arquivo: `components/agenda/BalaoDetalhe.tsx`.

## 2026-12-02 — "Fechar o dia" lê o cadastro uma vez, não uma vez por bloco

O contador da primeira manhã (02/12) mostrou o "Fechar o dia como planejado" no topo: **~1.000 leituras por
clique** (6.155 em 6). A conta, medida no PQL 1 (181 blocos, 119 tarefas):

- **por bloco confirmado, ~16 leituras**: o `registrarExecucao` relia os 12 parâmetros (a tabela inteira), a
  tarefa e os requisitos dela, além do bloco, da execução e da checagem do id novo. Com 40 blocos, ~640;
- **fixo, ~420**: os blocos do dia, o realizado, os requisitos, as **tarefas da sede inteira** (119 no PQL 1,
  572 no DT2), uma consulta de ausência por funcionário e os eventuais.

Agora o fechamento lê parâmetros e requisitos uma vez e entrega ao `registrarExecucao` (`opcoes.lido`; o que
faltar no mapa é lido como antes). As tarefas são lidas por id, uma por tarefa distinta dos blocos que podem ser
confirmados, e a ausência só de quem tem bloco em aberto. Por bloco sobram 3 leituras: o bloco relido na hora
de gravar, a execução daquele bloco e a checagem do id novo. Estimativa para o mesmo clique: ~1.060 → ~460. O
resto é o dia em si.

Auditoria: aprovado com ressalvas. Em 400 cenários aleatórios, o antigo e o novo deram as mesmas contas e os
mesmos registros, salvo a tarefa de outra sede. Risco aceito: um EPI posto na tarefa *durante* o fechamento (uma
janela de segundos) não barra aquele fechamento, porque a checagem usa a leitura do começo. Reler a tarefa por
bloco desfaria a economia.

De carona: tarefa de **outra sede** (cobertura) com EPI saía sem EPI no fechamento, porque a busca era pelas
tarefas da sede, e o `registrarExecucao` barrava o fechamento inteiro com "exige confirmação de EPI". Pela busca
por id, ela conta como "sem declaração", ou é confirmada com os EPIs quando há a declaração.

Testes novos em `testes/fechamento-dia.test.ts`: as leituras de cadastro não crescem com os blocos (30 blocos,
1 leitura de parâmetros; antes, 30) e o caso da tarefa de outra sede. Os dois falham no código anterior.

Arquivos: `services/execucoesService.ts`, `testes/fechamento-dia.test.ts`.

## 2026-12-01 — Menos leituras: cache do cadastro, contador por ação, Central, Agenda e ausências

A conta do Firestore é por leitura (6,3 milhões em novembro). Medi em produção quanto cada tela lê ao abrir:
o que mais pesava não era o dia, era o **cadastro da sede** (todas as tarefas e locais) relido a cada tela —
no DT2, 572 tarefas e 126 locais toda vez que se abria a Agenda, o Acompanhamento ou a Central.

- **Cadastro vale 15 minutos no navegador** (`lib/cacheCadastro.ts`, middleware no `AppShell`): tarefas,
  locais, funcionários, sedes, parâmetros, feriados, períodos, qualificações, tempos e empresas. Trocar de
  tela dentro disso não busca de novo. Quem salva invalida na hora o assunto que mexeu (`clientApi`); o que
  outra pessoa mudou aparece em até 15 minutos ou ao recarregar. Rotinas, execuções, ausências e eventuais
  continuam sempre frescos. No navegador: 5 trocas de tela, nenhuma busca nova de cadastro (antes, ~15).
- **Contador de leituras por ação** (`lib/medidorLeituras.ts`): o adaptador do Firestore anota cada
  leitura com a tela de onde veio o pedido, o método e a rota ("rotinas · GET /api/tarefas" = a Agenda
  buscando as tarefas) e conta cada pedido uma vez, então leituras ÷ pedidos = custo de uma ação. Grava
  `medicao_leituras/<dia>` no máximo uma vez por minuto por instância, com incremento. O middleware põe
  tela, método, rota e um id do pedido em cabeçalhos (por cima do que o cliente mandar). Aproximado de
  propósito; nunca derruba a requisição. Sem pessoa nem sede.
- Revisões: o auditor reprovou a primeira versão do cache (recalibrar categoria muda tarefas e o cache não
  sabia; salvar relia a lista aberta) — corrigido, e a escrita só vence a validade, sem rebuscar. A segurança
  liberou com ressalvas: o contador confere tela, método e rota sozinho (caminho que o middleware pula chega
  com o cabeçalho do cliente) e a rota só guarda nomes fixos conhecidos (o resto vira ":id"). Quem perde
  uma sede ou é rebaixado sem trocar de sessão vê por até 15 min o cadastro que já tinha recebido na aba.
- **Central com o dia não gerado** lia todas as tarefas e a rota inteira da sede só para escolher a frase
  ("gere o dia" ou "monte a rota"): no DT2, ~1.200 leituras por abertura. Agora lê aos poucos (25 por vez) e
  para na primeira que responde; a frase é a mesma.
- **Agenda ao voltar para a aba só relê se o dia mudou** (pedido do dono): antes relia o dia inteiro da sede
  a cada volta (~270 leituras no Sul 3), mesmo sem nada novo. Agora pergunta antes a `/api/rotinas/mudou`
  — contagem de blocos e realizados e quantos foram alterados desde a última leitura, umas 4 leituras — e só
  relê se sim; o realizado de outra pessoa continua aparecendo em até 1 minuto. Para não escapar alteração,
  todo bloco e realizado passa a levar `atualizado_em` em qualquer gravação (carimbado em `lib/historico.ts`,
  por onde toda escrita passa — algumas não carimbavam); exclusão aparece pela contagem. O "desde" é a hora
  do servidor (a rota devolve `agora`), com 5 s de folga. Índices novos: (sede_id, data, atualizado_em) em
  rotinas e (sede_id, data_execucao, atualizado_em) em execuções; sem eles a rota responde "mudou" e a tela
  relê, como antes. A visão semanal segue relendo ao voltar, no máximo uma vez por minuto.
- **Ausências por data**: Agenda, Acompanhamento, Central, Painel e ficha liam o histórico inteiro de
  ausências da sede a cada abertura (só cresce). Agora só as que ainda não tinham acabado na data
  (`data_fim >= data`). Precisa do índice `ausencias` (sede_id + data_fim) em `firestore.indexes.json`;
  enquanto não for publicado, cai no jeito antigo sozinho.
- **Resumo do Chromos ficou como está:** ele recalcula o mês inteiro uma vez por dia (~25 mil leituras em
  média), mas a ocupação é média por pessoa no período, então não dá para somar dias já calculados sem mudar
  os números. Fazer exato exigiria guardar e conferir cópias das rotinas, para cerca de R$ 2 por mês.

Arquivos: `lib/cacheCadastro.ts`, `lib/medidorLeituras.ts`, `lib/firebaseClient.ts`, `lib/clientApi.ts`,
`components/AppShell.tsx`, `middleware.ts`, `services/centralDiaService.ts`, `services/ausenciasService.ts`,
`services/fichaPdf.ts`, `services/rotinasService.ts` (`mudouODia`), `app/api/rotinas/mudou`, `lib/historico.ts`,
`app/(app)/rotinas/useRotinaData.ts`, `firestore.indexes.json`, `testes/`, `docs/02`.

---

## 2026-11-30 — Revisão de Locais e Tarefas, e local com tarefa ativa não se desativa

**Trava.** Desativar um local que ainda tem tarefa ativa é recusado (`LOCAL_COM_TAREFAS_ATIVAS`), com a
mensagem para mover ou desativar as tarefas antes. Em 27/11 uma sede desativou o local "Geral" com 89
tarefas e a rota padrão inteira dentro: como a geração do dia pula tarefa de local inativo, a agenda saiu
vazia por dias, sem aviso. (O local continua inativo, por decisão do dono.)

**Texto corrigido.** A ajuda da intensidade em Locais dizia que ela multiplica TODAS as tarefas do local;
o cálculo só a aplica nas tarefas por m² ou por unidade (`multiplicadorTempo`). Tempo fixo não muda.

**Diagnóstico e padronização em produção** (só cadastro; nenhum tempo previsto mudou), autorizada pelo
dono, por script com ensaio, cópia de segurança e conferência (582 de 582 registros):
- nome de local e tarefa: espaço sobrando e "Wc"/"wc" → "WC" (68 locais, 12 tarefas);
- andar escrito de jeitos diferentes na mesma sede → a forma mais usada (88 locais);
- tipo "Outros"/"Área comum" cujo nome é claramente de um tipo → esse tipo (180 locais; banheiro, copa,
  corredor, escada, recepção, área externa…). Muda a prioridade padrão e os EPIs do tipo, não o tempo;
- local repetido na mesma sede, sem tarefa nem agenda → inativado (6); tarefa repetida no mesmo local,
  fora da rota e da agenda → inativada (3);
- tarefa sem categoria com nome claro → módulo do programa (254). Apoio a professor/aluno e nome com
  mais de um assunto ficaram sem categoria, para a sede decidir.

Fica para as sedes: metragem (956 locais sem), 12 locais repetidos com tarefas nos dois, 200 críticas com
horário a definir, locais com vários ambientes, 145 tarefas sem categoria e as tarefas que ninguém usa.

Arquivos: `services/locaisService.ts`, `app/(app)/locais/page.tsx`, `testes/local-desativar.test.ts`.

---

## 2026-11-30 — Ordenar e filtrar as listas de cadastro

Pedido da operação: "locais por ordem alfabética, ou só os banheiros".

- **Todas as listas de cadastro** (`CrudManager`): clicar no título da coluna ordena (A→Z, de novo
  Z→A), com ordem natural ("Sala 2" antes de "Sala 10"), sem diferença de acento ou caixa, vazio no
  fim. Coluna que guarda um id (`sede_id`…) só ordena se a tela disser por qual nome (`ordenar`).
- **Locais** abre em ordem alfabética e ganha filtros: Tipo, Andar, Metragem (com/sem) e Status, com a
  contagem "N na lista" e "limpar filtros". **Tarefas** ordena por local, categoria, tempo previsto e
  m²/hora.
- A planilha baixada segue a mesma ordem e filtros, e a aba "Sobre" os registra.

Arquivos: `lib/listaCrud.ts`, `components/CrudManager.tsx`, `app/(app)/locais/page.tsx`,
`app/(app)/tarefas/page.tsx`, `app/(app)/tipos-local/page.tsx`, `testes/lista-crud.test.ts`.

---

## 2026-11-30 — Planilha no lugar do CSV, e em mais três cadastros

- **Painel, Acompanhamento e Produtividade** trocam o "Exportar CSV" pelo mesmo "⬇ Planilha" (.xlsx):
  data como data do Excel, minutos e desvio como número, e a aba "Sobre" com período e sede. Mesmas
  colunas de antes. `lib/csv.ts` saiu (ninguém mais usa).
- **Sedes, Categorias e Tipos de local** ganham o botão (cadastros sem dado pessoal).
- Funcionários e Ausências ficaram de fora de propósito: dado pessoal e, nas ausências, de saúde.

Arquivos: `lib/planilha.ts` (tipo "data"), `components/CrudManager.tsx`, `app/(app)/dashboard`,
`acompanhamento`, `produtividade`, `sedes`, `categorias`, `tipos-local`, `testes/planilha.test.ts`.

---

## 2026-11-30 — Baixar Locais e Tarefas em planilha

Pedido da operação: botão "⬇ Planilha" em Estrutura › Locais e Estrutura › Tarefas. Baixa um .xlsx
com as linhas que estão na tela (a mesma sede, busca e filtro), então não abre dado que a pessoa já não
visse. Cabeçalho fixo e com filtro, número como número (metragem, intensidade, tempo previsto, m²/hora),
texto que começa com "=" entra como texto, e uma aba "Sobre" com sede, busca, total e quando foi gerada.

Genérico no `CrudManager` (prop `exportar`): outras listas ganham o botão declarando as colunas. O
`exceljs` só carrega no clique.

Arquivos: `lib/planilha.ts`, `components/CrudManager.tsx`, `app/(app)/locais/page.tsx`,
`app/(app)/tarefas/page.tsx`, `testes/planilha.test.ts`.

---

## 2026-11-25 — Total de funcionários no topo da tela

Pedido da operação. Em Pessoas › Funcionários, uma faixa acima da lista: quantos ativos na unidade
escolhida, o total das unidades que a pessoa vê e, em "ver por unidade", a quebra. Só leitura, contado
do que a tela já carrega. Desligado, transferido e posto vago não contam; aviso prévio conta até a data;
ausência não tira ninguém; inativo sem desligamento só aparece no "de N".

Arquivos: `lib/resumoEquipe.ts`, `components/funcionarios/ResumoEquipe.tsx`,
`app/(app)/funcionarios/page.tsx`, `testes/resumo-equipe.test.ts`.

---

## 2026-11-24 — Mudar de função sem esperar o RH, e "Remanejos do dia"

**Transferir › Outra função.** Decisão do dono, no lugar da de 16/11 ("cargo só pelo RH"): a promoção
não espera o RH. Antes, trocar o cargo na edição fazia o servidor recusar o formulário inteiro (o
horário junto), e parecia que "não salvava".

- A pessoa continua na sede, com a mesma ficha, agenda e rota; muda a função, com data de hoje ou
  passada. O campo Cargo saiu da edição (como a sede em 13/11).
- Quem deixa de ser ASG gera, no mesmo lote, o `transf_` para "setor". Contrato sem mudança: no Chromos
  esse evento vai para a lista da Movimentação e nunca é aplicado sozinho. A função nova não sai daqui.
- Voltar a ASG não se faz pela tela (não há evento de volta). `deixou_asg_em` (só o servidor grava)
  impede excluir a ficha mesmo depois de o evento expirar.
- A edição nunca grava a função: o formulário manda a ficha inteira, e salvar o horário com a tela velha
  devolvia a ASG quem acabara de sair, sem evento (revisão de segurança: 14 de 60 corridas; agora 0 de 180).
- A lista mostra a função de quem deixou de ser ASG, e a conferência com o Quadro (só ASG) deixa de acusá-la.

**Remanejos do dia.** Botão na agenda e no Acompanhamento: quem está fora (ausente ou emprestado) e,
tarefa por tarefa, para quem passou e como, ou se ficou sem cobertura registrada. Só leitura; o
supervisor não vê. O "resolver na Central" abre na sede certa (a Central passou a ler `?sede=`).

- A auditoria reprovou a primeira versão: dizia "passou" quando quem cobria também estava fora, quando a
  tarefa foi cancelada depois, e perdia a que a troca levou para outro horário no empréstimo. Corrigido,
  com os caminhos reais em `testes/remanejos-composicao.test.ts`.
- Medido em produção (só leitura, 14 dias): 96,5% dos blocos têm vínculo válido com a rota, que é o que
  revela a troca feita à mão.

Arquivos: `services/funcionariosService.ts` (`mudarFuncao`), `app/api/funcionarios/[id]/transferir`,
`app/(app)/funcionarios/page.tsx`, `lib/schema.ts`, `types/Funcionario.ts`, `lib/remanejosDoDia.ts`,
`services/remanejosDoDiaService.ts`, `app/api/remanejos`, `components/RemanejosDoDia.tsx`,
`components/CentralDoDia.tsx`, `lib/eventosQuadro.ts`, `services/quadroInfraService.ts`,
`testes/`, `docs/02` e `docs/03`.

---

## 2026-11-24 — Empréstimo sai da atividade adicional e vai para "Remanejo entre sedes"

Decisão do dono: diferenciar de vez o empréstimo da ausência, pondo o cadastro na tela que já
trata de pessoas entre sedes.

- **Remanejo entre sedes › "Emprestar uma pessoa"** (`components/EmprestimosEntreSedes.tsx`):
  pessoa, destino (outra sede ou texto), dia, "Até", início e fim (preenchidos pela jornada dela).
  Lista os empréstimos de hoje em diante, com excluir. Vê e lança só nas sedes de quem usa (o
  servidor confere); o coordenador, que antes não tinha a tela, passa a ter só essa parte.
- **Redistribuição da rede** (tarefas de quem faltou, entre sedes) continua só para o administrador.
- A caixa de empréstimo saiu da atividade adicional. O dado e as regras são os mesmos (`libera_rota`).
- Revisão de segurança (libera com ressalvas): com o "Até", a conta de dias lia a escala da pessoa
  antes de conferir a sede — dava para descobrir, por tentativa, que alguém de outra sede existe e os
  dias de folga dela. Pessoa de outra sede agora responde igual a inexistente.

Arquivos: `components/EmprestimosEntreSedes.tsx`, `app/(app)/remanejo/page.tsx`,
`components/AppShell.tsx`, `components/RegistrarAtividadeAdicional.tsx`,
`services/servicosEventuaisService.ts`, `testes/eventuais-ocupacao.test.ts`, `docs/03`.

---

## 2026-11-23 — Empréstimo a outra unidade: a pessoa sai da rota no horário

Pedido da coordenação: um ASG é "emprestado" para ajudar outra unidade por algumas horas, dias ou
uma semana, e as tarefas dele precisam de outra pessoa. Decisões do dono: remanejo automático só
das críticas (como na falta); só o empréstimo tem horário (a ausência segue de dia inteiro); as
horas emprestadas contam como apoio.

- No **"+ Atividade adicional"** (agenda e Acompanhamento): caixa **"Emprestado(a) a outra
  unidade"** e campo **"Até"**. É um "Apoio a outro setor" com `libera_rota`; com "Até", um
  lançamento por dia de trabalho da pessoa (pula folga e feriado), até 31 dias.
- Ao salvar, as **críticas** dela que caem no horário passam sozinhas para outra pessoa
  (`remanejarCriticasDeAusentes`, que também roda ao gerar o dia); as demais aparecem na
  **Central** ("Há tarefas de quem está emprestado(a)"). Nesse dia ela não recebe tarefa de ninguém.
- As horas contam como apoio (a atividade adicional já soma). Na agenda, a faixa do horário sai em
  vinho cheio; no painel, as tarefas do horário aparecem como "precisa de outra pessoa".
- O realizado não fica falso: o "Fechamento do dia" pula as tarefas do horário do empréstimo (contam
  com as de quem faltou), o "Feita por…" passa a aceitá-las, e o servidor recusa registrar "feita"
  no nome de quem estava emprestado (`EMPRESTIMO_NO_HORARIO`, todo perfil). No Acompanhamento elas
  saem com o selo "Emprestado(a)" e o botão "Feita por…". Para isso o supervisor passa a receber
  `libera_rota` (sim/não) nos eventuais; descrição, categoria e tipo continuam fora.
- A geração do dia também roda o remanejo quando há alguém emprestado (antes, só com ausente: os
  dias seguintes de um empréstimo com "Até" nasciam com a crítica no nome de quem estava fora). A
  marca do remanejo guarda o motivo: o aviso diz "emprestado(a)", e apagar uma falta da mesma pessoa
  não devolve a ela o que saiu pelo empréstimo.
- Limites: editar ou apagar o lançamento depois não desfaz o que já foi remanejado; o "Repetir o
  dia" copia para o horário do empréstimo sem remanejar (a Central aponta).

Arquivos: `lib/emprestimo.ts`, `types/ServicoEventual.ts`, `lib/schema.ts`,
`services/servicosEventuaisService.ts`, `services/centralDiaService.ts`,
`app/api/servicos-eventuais/route.ts`, `components/RegistrarAtividadeAdicional.tsx`,
`components/agenda/AgendaGrid.tsx`, `components/agenda/OccupancySummary.tsx`, `docs/02`, `docs/03`,
testes (`remanejo-automatico`, `eventuais-ocupacao`, `feita-por-emprestimo` — casos de ataque da revisão
de segurança: o "Feita por" só abre no horário declarado; colega também emprestado é barrado antes).

---

## 2026-11-23 — "Gerar o dia" pula tarefa inativa e tarefa de local inativo

Um coordenador não conseguiu excluir um local com histórico, e a tela mandou "use Editar e marque
como Inativo". Conferindo, a geração do dia não olhava `ativo`: carregava todas as tarefas e locais
da sede, e uma tarefa inativa que estivesse na rota padrão seguiria nascendo todo dia. Hoje nenhum
dos 3.399 itens de rota padrão aponta para tarefa ou local inativo, então nada saiu errado ainda.

- Novo motivo de descarte `inativo` (`lib/projecaoDia.ts`): tarefa com `ativo: false`, ou com o
  local inativo (`locaisInativos` no contexto, montado em `carregarRotaEContexto`). O resumo do
  "Gerar o dia" diz "a tarefa ou o local está inativo — fora da geração".
- Bloco que já existe no dia não é mexido; só deixa de nascer.

Arquivos: `lib/projecaoDia.ts`, `services/modelosService.ts`, `testes/projecao.test.ts`,
`testes/gerar-inativo.test.ts`.

---

## 2026-11-23 — Sul 2: os 18 locais zerados voltam, com a vírgula no lugar

Só dado, sem mudança de código. A coordenação prefere o número estranho ao vazio, porque corrige à
mão no sistema (uma calçada já tinha sido corrigida assim hoje). Os 18 locais do Sul 2 zerados mais
cedo voltaram com o valor da planilha ÷ 1000: o ponto era a vírgula decimal (46.767 → 46,767 m²;
todos ficam entre 2,9 e 57,6 m², com três casas, como as áreas do POP do Sul 3). Só onde a metragem
ainda estava 0; backup antes.

---

## 2026-11-23 — Correção: a aba principal das planilhas do Sul 1 e do Sul 2 é de outra sede

Só registro, sem mudança de código. A aba "LOCAÇÕES COLABORADORES" é idêntica, linha por linha, nas
planilhas "Rota de Trabalho Asg" do Sul 1 e do Sul 2. A equipe dela não está em nenhuma das duas sedes
(bate com a Aldeota): é uma aba copiada de outra planilha. A parte de cada sede é a aba "Murilo".

- Corrige a entrada anterior: a comparação "a mesma sala aparece com 15,52 m² na aba principal" usou
  essa aba de outra sede. Os 18 locais do Sul 2 zerados continuam certos: são áreas impossíveis
  (46.767 m² numa lojinha), e nenhuma área da aba principal foi gravada em local do Sul 2.
- Sul 1: a aba "Murilo" não tem nenhuma área preenchida, e os 60 locais da sede estão sem metragem.
  Não havia o que trazer; a sede entrou na planilha de "locais sem área" para a coordenação preencher.

---

## 2026-11-23 — Importação entende área escrita como texto; metragem do Sul 2 e do Sul 3

Pergunta do dono: por que os locais do Sul 2 não têm metragem, se a planilha tinha?

- **Sul 2:** a planilha original só tem área em ~123 linhas. Dos 85 locais sem metragem, só 3 aparecem
  numa linha com área. Não foi a importação que perdeu. Já 18 locais tinham metragem absurda, copiada
  da aba "Murilo", onde a área foi digitada sem a vírgula (ex.: 46.767 m² numa lojinha; a mesma sala
  aparece com 15,52 m² na aba principal e com 6.022 na "Murilo"). Os 18 foram zerados na produção
  (backup antes): sem metragem é melhor que metragem errada. Uma calçada de 2.514,09 m², com casas
  decimais e plausível, ficou.
- **Sul 3:** o POP traz a área como texto com unidade ("68.041 m²"), que entrava como 0 — 166 de 187
  locais estavam sem metragem. 57 foram preenchidos na produção a partir do POP (nome do local igual
  ou no fim da linha, e uma só área possível; backup antes). Ficaram de fora os ambíguos ("Pátio" tem
  três áreas no POP) e os que o POP não mede.
- **Importação de rota** (`areaDaPlanilha`): entende "68.041 m²", "797,29 m2", "1.234,5". Texto que
  não é área entra como 0, com aviso na linha.
- Nenhum tempo muda: as tarefas desses locais são de tempo fixo; a metragem só pesa nas calculadas por m².

Arquivos: `lib/importacaoRota.ts`, `testes/importacao-rh.test.ts`.

---

## 2026-11-19 — Atividade adicional: tipo "Manutenção e serviços diversos"

Pedido da coordenação: uma pessoa da equipe passou a manhã pintando na sede da manutenção para a
festa de Natal. Não era organização nem carga, e sem lugar ia para "Não sei informar".

- Novo tipo `manutencao`, "Manutenção e serviços diversos" (pintura, pequenos reparos, apoio à
  manutenção, sem mover carga), entre "Organização" e "Cargas". Conta como tipo informado no
  Dashboard; não entra no "Serviço pesado", que fica só com carga.
- Os exemplos do formulário e do aviso único deixaram de falar só de evento.

Arquivos: `lib/atividadeAdicional.ts`, `components/RegistrarAtividadeAdicional.tsx`,
`components/AvisoNovidade.tsx`, `docs/02`, `docs/03`, `testes/eventuais-ocupacao.test.ts`.

---

## 2026-11-19 — Next 16.4.3 → 16.4.5: o build voltou a fechar

O `next build` passou a abortar no fim, depois de compilar e gerar as 88 páginas, com
`SecurityFatalError`: o próprio Next recusa terminar o build numa versão com falha conhecida.
As duas falhas (GHSA-mfr8-8qww-v76h e GHSA-vc7v-qv4w-wrv8, vazamento de cache entre valores de
root params) pegam até a 16.4.4. Elas dependem de `use cache`/`unstable_cache`, que o projeto não
usa, mas a trava vale para qualquer build, e o deploy na Vercel cairia do mesmo jeito.

- `next` subiu para a **16.4.5**, a menor versão corrigida da linha 16 (pacote oficial, publicado
  pelo GitHub Actions da Vercel, assinado). O lockfile mudou só o `next` e os `@next/*`.
- Não há `eslint-config-next` no projeto. `firebase-admin` 13.x, os `overrides` e o `--webpack`
  ficaram como estavam.
- Conferido: `npm run build` sai com 0, `npm test` passa (1224, 1 pulado: a perna do Firestore sem
  emulador) e o `npm audit` não lista mais o `next`.
- Ficam no audit, sem correção nesta mudança: fast-xml-parser, gaxios, gcp-metadata,
  googleapis-common, glob, minimatch, rimraf, qs, re2js (alta) e nodemailer (dependência direta).

Arquivos: `package.json`, `package-lock.json`.

---

## 2026-11-19 — Nodemailer 10.1.1 → 10.1.4: endereço que vira outro destinatário

O `addressparser` do nodemailer tinha três falhas (GHSA-8c8m-p3m8-cjg8, GHSA-m943-m63m-w62w,
GHSA-85x2-q946-cp5h), todas até a 10.1.3. Com elas, um endereço com aspas, `;`, `>` ou comentário
aninhado faz o e-mail ir também para outro destinatário. Aqui isso pesa porque o código de acesso
de coordenador vai só por e-mail: um envio desviado entrega a conta.

- `nodemailer` subiu para a **10.1.4**, a correção na mesma major. É o pacote oficial: mantenedor
  `andris`, repositório `nodemailer/nodemailer`, assinado, publicado em 18/10. A integridade no
  lockfile bate com o registro. O lockfile mudou só o `nodemailer`.
- **Revisão de segurança: libera com ressalvas.** Toda escrita do app em `usuarios.email` passa por
  `normalizarEmail`, que só aceita `[a-z0-9._%+-]@...` em ASCII e barra aspas, `;`, `>`,
  parênteses, vírgula e espaço. Os `scripts/` não gravam e-mail. O login com Google não cria conta.
- **Ressalvas, sem correção nesta mudança:**
  - cadastros anteriores a 04/11 (`d4aee6b`) e os que vieram do Sheets pelo `migrar-firebase`
    foram gravados sem essa validação;
  - `enviarEmail` não valida o `para`.
  Ficam como tarefa à parte: validar o destinatário dentro de `enviarEmail` ou conferir em produção
  se todo `usuarios.email` bate com a regex.
- Conferido: `npm test` passa (1224, 1 pulado: a perna do Firestore sem emulador). O `npm audit`
  não lista mais o `nodemailer`. `npm run build` sai com 0, mas com o `next` 16.4.5 posto no
  `node_modules` sem salvar no projeto, porque o bump do `next` para a 16.4.5, feito no mesmo dia em
  outra cópia, ainda não estava nesta. Os outros avisos do audit ficaram como estavam.

Arquivos: `package.json`, `package-lock.json`.

---

## 2026-11-19 — Desligar, transferir, sair do posto, assumir o posto e o × não apagam bloco confirmado no meio

A auditoria achou nesses caminhos a mesma corrida do "Limpar o dia". Eles leem os blocos "só
planejados" e excluem pela leitura. Se o supervisor confirma um deles nesse meio-tempo, o bloco sai
e a execução fica órfã.

- **Onde a corrida é real:** desligar e transferir com data de hoje ou passada (a data aceita
  passado), e sair do posto (só hoje ou passado). Assumir o posto na edição vale de hoje em diante,
  então pega os blocos de hoje. O × pega qualquer bloco. **Onde é improvável:** desligar ou
  transferir com data futura, e os dias seguintes do assumir o posto. Num bloco futuro só quem
  coordena registra, e só "não vai dar", cancelar ou remanejar. A condição vale para esses também,
  ao custo de uma leitura por bloco.
- **No lote, sem perder a atomicidade:** o `excluirSe` solto separaria a exclusão da ficha, do
  posto vago e do evento do Quadro. Então a condição entrou **no próprio lote**: `excluir` ganhou
  `seAinda`. O bloco só sai se continua como foi lido (status + `atualizado_em`). Se não vale, o lote
  **inteiro** é recusado com `LoteMudou`, sem gravar nada. Recusa em vez de pular, para o histórico
  (que o decorator põe no mesmo lote) não registrar o que não saiu. Quem chama relê e monta de novo
  (`comReleitura`, até 3 voltas; depois, `ErroConflito`). Na releitura o bloco confirmado deixa de
  ser "só planejado" e fica.
  - Firestore: pedaço com `seAinda` vira transação (lê, confere, grava); sem `seAinda`, segue o
    `WriteBatch`. Sheets confere antes, sem trava. A memória confere antes de gravar.
  - Lote acima de 500 escritas (desligamento retroativo de ~500 blocos): o 1º pedaço confere as
    condições do lote inteiro. Conferindo só as suas, uma corrida no 2º pedaço deixava a ficha
    desligada e o evento no Quadro gravados, e a releitura batia no evento já existente (achado do
    auditor). Sobra só a janela entre dois commits.
- **O × do card** (`deleteRotina`) **muda de comportamento:** antes excluía até bloco com realizado,
  deixando a execução órfã mesmo sem corrida. Agora recusa e manda usar "Desmarcar" no Acompanhamento.
  Também só exclui se o bloco continua como foi lido (`excluirSe`), senão devolve conflito.
- Testes: 8 casos novos em `testes/corridas-realizado.test.ts` (corrida em cada caminho, o ×
  com realizado, o limite de 3 voltas) e o `seAinda` no contrato do DataSource, inclusive o lote de
  551 escritas. Os 6 de corrida ficam vermelhos se a condição sai; o de 551, na perna do Firestore,
  fica vermelho se o 1º pedaço confere só as suas.
- Ressalva da auditoria, deixada para o dono: o × manda usar "Desmarcar", e o Desmarcar pode
  recusar por sobreposição (bloco cancelado com outro no mesmo horário). Há saída, mas a mensagem não
  a explica.

Arquivos: `lib/datasource.ts` (`seAinda`, `LoteMudou`), `lib/firebaseClient.ts`,
`lib/memoryStore.ts`, `lib/googleSheetsClient.ts`, `services/funcionariosService.ts`,
`services/rotinasService.ts`, `testes/corridas-realizado.test.ts`,
`testes/datasource-contrato.test.ts`.

---

## 2026-11-19 — "Repetir o dia" não desfaz mais o cancelamento no destino

Defeito provado pela auditoria do bloco A. Na conferência de "já existe no destino", o "Repetir o
dia" ignorava os blocos cancelados e gravava a cópia com `set` no id fixo `m_…`. Repetir o dia,
cancelar um bloco no destino e repetir de novo levava a rotina de volta a "planejada" com a
execução ainda "cancelada": o cancelamento se perdia e o bloco voltava a contar na ocupação. O
mesmo `set` levava de volta ao horário antigo o bloco copiado que alguém tinha movido.

- As chaves (pessoa + tarefa + início) e os ids vêm de **todos** os blocos do destino, cancelados
  inclusive. A cópia anterior, cancelada ou movida, conta como "pulada". A sobreposição de
  horário continua ignorando o cancelado.
- A gravação é um lote por dia com `exigirNovo`, como no "Gerar o dia". Se o bloco entrou no
  destino depois da leitura (outra aba), o lote recusa com "atualize a tela e repita", e nada do
  que estava lá é regravado.

Arquivos: `services/rotinasService.ts` (`duplicarDia`), `testes/repetir-dia.test.ts`.

---

## 2026-11-19 — Marcar tarefa pesada num clique, na lista de Tarefas

Para o "Serviço pesado" valer, o catálogo precisa estar classificado: na UniBenfica, 69 de 81
tarefas estavam sem natureza. Abrir o formulário tarefa por tarefa era o obstáculo.

- Coluna **"Esforço"** na lista de Tarefas: um botão alterna rotina ↔ pesada e grava na hora. Quem
  não pode editar a sede vê só o selo; desincrustante continua no formulário. O selo de natureza
  saiu da coluna "Regras", para não aparecer duas vezes.
- O tempo da rota gerada não muda: os 3.392 itens de rota da rede guardam a própria duração
  (medido na produção). O ×1,5 só vale para quem arrasta a tarefa à mão para a agenda.

Arquivo: `app/(app)/tarefas/page.tsx`.

---

## 2026-11-19 — Serviço pesado por pessoa, e a natureza da tarefa limpa

Pedido da coordenação: "o tempo não mostra a sobrecarga física". O cadastro já tinha a natureza
do esforço (`tipo_servico`: rotina, pesada, desincrustante), mas ela só virava minutos (×1,5, ×2)
dentro da ocupação.

- **Serviço pesado** (`servicoPesadoPorPessoa`), por pessoa: horas de tarefa pesada ou desincrustante
  da rota + horas de carga em atividade adicional (tipo "movimentação de mobiliário e cargas", sem
  dobrar o mesmo horário). Nenhum campo novo.
  - No Dashboard: lista "Serviço pesado por funcionário", com nota de quantas tarefas da sede estão
    marcadas como pesadas (na UniBenfica eram 12 de 81; o resto conta como rotina).
  - No painel da agenda: linha "Serviço pesado" quando há.
- **Limpeza da natureza:** 60 tarefas tinham texto da planilha no lugar da natureza ("limpeza sala",
  "Apoio adm", "Limpeza wc"…). O cálculo já as tratava como rotina, então foram gravadas como
  rotina e nenhum tempo mudou. A importação de rota agora só aceita os três valores; outro texto
  vira rotina, com aviso na linha.

Arquivos: `lib/calculations.ts`, `app/(app)/dashboard/page.tsx`, `components/agenda/OccupancySummary.tsx`,
`lib/importacaoRota.ts`, `docs/03`, testes (`eventuais-ocupacao`, `importacao-rh`).

---

## 2026-11-19 — A atividade adicional aparece na agenda, junto da rota

Pedido da coordenação: o painel da agenda mostrava 110% de ocupação, mas não dizia de onde vinha.
A atividade adicional não aparecia nem na lista do dia nem na grade.

- **Na grade:** cada serviço eventual com horário vira uma faixa na borda direita da coluna da
  pessoa, por cima da rota. A atividade adicional sai hachurada em vinho; os outros eventuais, em
  cinza. Passando o mouse aparecem o tipo, a descrição e quantas tarefas da rota caem no mesmo
  horário. O supervisor recebe os eventuais sem descrição nem categoria (LGPD), então para ele a
  faixa diz só "serviço eventual".
- **No painel "Tarefas do dia":** a atividade entra na lista pela hora, com o tipo e a descrição, e
  cada tarefa no mesmo horário ganha "· ao mesmo tempo". A lista não corta mais o texto na borda
  do painel (a coluna do grid crescia até o texto).
- **Ressalvas da auditoria do bloco A, fechadas:**
  - a célula do sábado na visão de semana dividia pela jornada padrão (44% contra 100% da coluna);
  - testes do histórico do `excluirSe` e da rota do "Conforme";
  - as conferências de `exigirNovo` no decorator correm em paralelo (gerar um dia fazia uma leitura
    por bloco, uma depois da outra);
  - mensagem do `JA_REGISTRADA` sem culpar "outra pessoa".
  O "Repetir o dia" e as outras exclusões sem condição ficaram como tarefas à parte.

Arquivos: `components/agenda/AgendaGrid.tsx`, `components/agenda/OccupancySummary.tsx`,
`components/agenda/SemanaGrid.tsx`, `app/(app)/rotinas/page.tsx`, `lib/calculations.ts`
(`janelaDoEventual` exportada), `lib/historico.ts`, `services/execucoesService.ts`, testes.

---

## 2026-11-18 — Corridas, sábado, quem saiu e limite de login (revisão geral, Consulta 7)

Revisão externa do sistema inteiro (Consulta 7 com o Sol, no vault). Todas as afirmações
verificáveis dela foram conferidas no código e na produção; isto é o "bloco A": consertos que não
mudam o que a coordenação faz.

- **Corridas que perdiam dado sem erro.**
  - O fechamento do dia trocava por "conforme" um desvio gravado enquanto ele rodava. Agora o
    fechamento e o "Conforme" de quem coordena só **incluem** (`soSeNovo`): o que alguém registrou
    no meio fica como foi gravado e conta como "já registrado".
  - A execução nova nasce com id fixo do bloco (`ex_<rotina>`, `exigirNovo`): duas gravações
    simultâneas não viram dois registros. As antigas seguem com o UUID.
  - Execução e status da rotina gravam num lote só: uma falha não os deixa divergentes.
  - "Limpar o dia" só exclui o bloco que continua como foi lido (`DataSource.excluirSe`, transação
    no Firestore). Um bloco confirmado no meio fica, com a execução.
  - "Gerar o dia" atrasado (duas abas) não grava mais por cima de bloco já gerado e mexido: recusa
    com "atualize a tela".
- **Sábado na ocupação do período** (Dashboard, Panorama, semana, resumo do Chromos): a capacidade é
  a soma da jornada de cada dia. Em 30 dias, 68 pessoas com sábado de horário próprio apareciam com
  a ocupação subestimada (mediana 3,6 p.p.), e 5 mudavam de classificação. A ociosidade usa a mesma
  conta; o cache do resumo subiu para v4.
- **Quem saiu continua nos meses em que trabalhou** (`pessoasDoPeriodo`); a contagem de ativos não muda.
- **Limite de tentativas de senha:** 5 por e-mail a cada 15 min, no login, no primeiro acesso e na
  troca de senha. Também conta e-mail que não existe, e a resposta é a mesma. A tentativa é
  reservada antes de conferir, e o sucesso zera só o contador de quem entrou. Toda conferência gasta
  um scrypt, para o tempo de resposta não dizer quais e-mails existem. O login com o Google não
  passa pelo limite. Casos de ataque escritos pela revisão de segurança antes do código.

Arquivos: `lib/datasource.ts` (+`excluirSe`, `ehIdRepetido`), `lib/firebaseClient.ts`,
`lib/memoryStore.ts`, `lib/googleSheetsClient.ts`, `lib/historico.ts`, `services/execucoesService.ts`,
`services/rotinasService.ts`, `services/modelosService.ts`, `lib/calculations.ts`,
`lib/resumoExecutivo.ts`, `services/resumoExecutivoService.ts`, Dashboard, Panorama,
`lib/limiteLogin.ts`, `services/limiteLoginService.ts`, `services/usuariosService.ts`, rotas de
`app/api/auth/`, `app/api/execucoes/conforme`, `docs/03`, testes (`corridas-realizado`, `login-limite`).

---

## 2026-11-18 — Aviso único da atividade adicional

A mudança de hoje muda o jeito de lançar e o que os números do Dashboard querem dizer, então
coordenador e administrador recebem um aviso para ler uma vez, inteiro, ao entrar. O aviso não
tem ✕ nem fecha clicando fora. O "Entendi" fica no fim do texto e só libera depois de 10 s.
Visto fica marcado no navegador (como os avisos de remanejo); em outro aparelho, aparece de novo
uma vez. Deixa de aparecer depois de 31/12/2026. O supervisor não vê.

Não confundir com `AvisoAtualizacao` ("O Orkestria foi atualizado"), que é o aviso de versão nova.

Arquivos: `components/AvisoNovidade.tsx`, `app/(app)/layout.tsx`.

---

## 2026-11-18 — Atividade adicional e déficit estimado (substitui a regra de 16/11)

Pedido da coordenação da UniBenfica: mostrar à gestão que a equipe (rota quase cheia), puxada
para montar e desmontar eventos do colégio, fica sobrecarregada de tempo **e** de esforço.
Consulta 6 com o Sol (vault) e medição na produção: 91% das 9.675 confirmações de 30 dias saem
do "Fechamento do dia" como conforme, e só 8 foram "com atraso". A regra de 16/11 (o apoio só
somava sobre tarefa com atraso/parcial) dependia de um dado que quase não existe.

- **Regra nova:** o serviço eventual de **"Apoio a outro setor"** (a atividade adicional) soma
  **sempre** na demanda do dia, mesmo sobre tarefa, qualquer que seja o status dela; só sai o que
  foi cancelado ou remanejado. Apoio pedagógico e capacitação seguem "sobre tarefa não soma"
  (hipótese, escrita no Painel). Sai `feitasComImpacto` de todas as telas e do resumo.
- **"+ Atividade adicional"** no Acompanhamento e na barra da agenda (`RegistrarAtividadeAdicional`):
  um lançamento por pessoa, com horário, o que foi feito e o **tipo** do que ela fez
  (`exigencia`: atendimento e acompanhamento · organização e decoração · movimentação de
  mobiliário e cargas · não sei informar), obrigatório ao lançar e sem opção pré-marcada. O tipo
  não entra em conta nenhuma de tempo. Sai a caixa "Foi puxado(a)" de dentro do desvio.
- **Dashboard:** cartão **"Déficit estimado"** em horas-pessoa (`deficitEstimado`: soma por pessoa
  e dia de máx(0, demanda − jornada), e quanto disso vem da atividade adicional) e lista
  "Atividade adicional por funcionário" ("6h · 4 ocorrências · dessas, 4h com movimentação de
  cargas"), com a cobertura dos registros.
- Aviso do Acompanhamento: "Demanda estimada hoje: …". Não aparece para o supervisor: a rota
  não manda a categoria do eventual a ele, então a conta dele não somaria a atividade adicional.
- Bordas (auditoria): a atividade adicional é contada antes do pedagógico no mesmo horário (o
  resultado dependia da ordem de lançamento); com rota no dia, feriado e folga usam a jornada
  normal no déficit; a lista do Dashboard não conta em dobro o mesmo horário; no Acompanhamento
  o botão lista toda a equipe ativa (evento em dia sem rota); editar não apaga o tipo nem passa
  um registro para "Apoio a outro setor" sem ele.

Arquivos: `lib/atividadeAdicional.ts`, `lib/calculations.ts`, `components/RegistrarAtividadeAdicional.tsx`,
`services/servicosEventuaisService.ts`, `types/ServicoEventual.ts`, `lib/schema.ts`, telas do
Acompanhamento, Dashboard, agenda, Panorama e Serviços eventuais, `lib/resumoExecutivo.ts`,
`docs/02` e `docs/03`, testes.

---

## 2026-11-18 — Aviso de sobrecarga no Acompanhamento

No topo do Acompanhamento, uma linha "Sobrecarga hoje: Francisco 109% · …" aparece **só quando**
alguém do dia passa da régua de ocupação (`ocupacao_alta`) e some sozinha. É a mesma conta da
agenda e do Painel: a conta do dia foi para `ocupacaoDoDiaPorPessoa` (lib/calculations), que o
resumo da agenda (`OccupancySummary`) passou a usar também, para os dois nunca divergirem. A tela
lê os serviços eventuais do dia (uma consulta); tarefas e execuções ela já lia. Sem botão nem
filtro novo: na visão do coordenador não há filtro por pessoa, então o aviso só informa.

Arquivos: `lib/calculations.ts`, `components/agenda/OccupancySummary.tsx`,
`app/(app)/acompanhamento/page.tsx`.

---

## 2026-11-18 — Sobrecarga também na agenda; Top 10 desvios sem 0%; botão "EPI ou desvio"

- **Dashboard, "Top 10 desvios previsto × realizado":** só entra desvio de verdade (|desvio| ≥
  0,5%). Com quase tudo fechado "conforme", o top 10 saía cheio de 0%.
- **Listas de barras do Dashboard:** a chave do React era o rótulo, que se repete ("Tarefa · ?"
  enquanto os nomes carregam, dois funcionários de mesmo nome). Chave repetida deixava a linha
  antiga na tela: o "Top 10" chegou a mostrar 17 linhas, várias com "?". Agora a chave leva a posição.
- **Acompanhamento:** em tarefa com EPI o botão dizia "Confirmar + EPI" e a coordenação não via
  onde registrar o desvio. É o mesmo formulário completo (status, horário real, justificativa,
  apoio a outro setor); o botão passou a se chamar **"EPI ou desvio"**.

- **Agenda (Rotinas) com a regra da sobrecarga de 16/11:** o resumo do dia e a grade da semana
  ainda contavam o apoio sobre tarefa como zero, então a pessoa mostrava 100% na agenda e 109% no
  Painel. Agora usam `feitasComImpacto` como o Painel. O dia usa as execuções que a agenda já lia;
  a semana só lê as execuções quando há apoio sobre o horário de alguma tarefa
  (`haApoioSobreTarefa`), para não ler à toa.

Arquivos: `components/DashboardCards.tsx`, `app/(app)/dashboard/page.tsx`,
`app/(app)/acompanhamento/page.tsx`, `app/(app)/rotinas/page.tsx`, `app/(app)/rotinas/useRotinaData.ts`,
`components/agenda/OccupancySummary.tsx`, `components/agenda/SemanaGrid.tsx`, `lib/calculations.ts`,
`testes/eventuais-ocupacao.test.ts`.

---

## 2026-11-17 — Resumo diário das rotas por e-mail, às 10h

De segunda a sábado, às 10h de Fortaleza, quem está no parâmetro **`resumo_diario_para`**
(global, texto, e-mails separados por vírgula; **só o administrador edita**) recebe por
e-mail a situação de cada sede que opera: "Não gerado" primeiro, depois "Gerado (N tarefas)",
"Feriado" e "Sem rota padrão para hoje". As sedes saem do cadastro de quem recebe (o
administrador recebe todas); e-mail que não é de um usuário ativo coordenador/administrador
não recebe nada.

- **Disparo:** Vercel Cron (`vercel.json`, `0 13 * * 1-6` UTC) chama
  `GET /api/agendado/resumo-diario`. **Sem chave**, por decisão do dono (nenhum segredo novo):
  qualquer um pode chamar a rota, e o pior que consegue é antecipar o e-mail do dia dentro da
  janela (risco aceito). Travas, conforme os casos de ataque do `seguranca`: só age seg–sáb
  entre 10:00 e 10:59 de Fortaleza e com SMTP configurado; a trava do dia (`cache_resumo`,
  `create`) vem **antes** de qualquer leitura, então a 2ª chamada custa uma leitura; a trava
  nunca é solta (falha = dia sem e-mail, não varredura em laço); blocos por `contar`; resposta
  só "ok"/"fora da janela".
- **Ressalvas:** no plano Hobby o cron roda "em algum momento da hora" — fora das 10h, não sai;
  o Vercel Cron não tenta de novo nem avisa quando falha; a lista de e-mails aparece em
  Parâmetros para quem tem sessão.

Arquivos: `lib/resumoDiario.ts`, `services/resumoDiarioService.ts`,
`app/api/agendado/resumo-diario/route.ts`, `middleware.ts`, `lib/permissions.ts`,
`vercel.json`, `testes/resumo-diario.test.ts`, `testes/permissoes.test.ts`.

---

## 2026-11-16 — Atalho do apoio a outro setor no registro da execução

No formulário "Registrar execução", com status **com atraso**, **parcial** ou **não
realizada**, coordenador e administrador veem a caixa "Foi puxado(a) para outro setor".
Marcada, mostra início e fim do apoio (nascem com o horário da tarefa), torna a
justificativa obrigatória e, ao registrar, cria junto o serviço eventual de **Apoio a
outro setor** (mesma pessoa, dia e sede; a justificativa vira a descrição). Elimina ir a
Serviços eventuais redigitar tudo. Não aparece no "Feita"/conforme nem para o perfil
supervisor (que não lança eventual). Nasce desmarcada, inclusive ao reabrir; se o apoio
falhar depois da execução gravada, a tela diz que só o apoio faltou.

Arquivos: `app/(app)/acompanhamento/page.tsx`.

---

## 2026-11-16 — Agenda avisa o feriado ao abrir o dia

Antes, o feriado só aparecia quando alguém clicava em "Gerar o dia" (e a mensagem dizia
"Hoje a sede não opera" para qualquer data). Agora, ao abrir na agenda uma data que é
feriado ou recesso da sede, aparece o aviso com o nome, e somem o "Gerar o dia", o
"Repetir o dia anterior" e o painel "Ficou de fora hoje" (nada é cobrado em dia fechado).
Se o dia já tiver tarefas, o aviso diz quantas, para conferir se a sede vai abrir. A
recusa do servidor ao gerar segue igual, com a data certa na mensagem.

Arquivos: `app/(app)/rotinas/page.tsx`.

---

## 2026-11-16 — Sobrecarga por apoio a outro setor; desvio reabre com o que foi escrito

Pedido da coordenação da UniBenfica: a equipe tem a rota cheia, é puxada para montar e
desmontar eventos do colégio e ainda cumpre a rota (com atraso ou parcial). Isso não
aparecia em lugar nenhum.

- **Regra da ocupação** (decisão do dono, regra estreita): o serviço eventual de **apoio**
  (outro setor ou pedagógico) que cai sobre um bloco confirmado **com atraso ou parcial**
  agora conta inteiro — a pessoa fez as duas coisas, e a ocupação passa de 100%
  (sobrecarga). Sobre bloco "conforme" ou "não realizada" segue sem contar, como em
  04/11 (ali o eventual pode ter substituído a tarefa; o "fechamento do dia" marca
  conforme). Vale igual no Painel, no Panorama (que passa a ler as execuções do período)
  e no resumo do Chromos. `feitasComImpacto` + opção em `eventuaisForaDasTarefas` /
  `eventuaisNoApoio`.
- **Acompanhamento:** reabrir um registro já gravado vinha em branco (conforme, horário
  planejado, sem justificativa) — o desvio "sumia" da tela e salvar de novo apagava o que
  foi escrito. Agora reabre com status, horários, tempo, justificativa e observação.
- **Dados:** histórico dos 4 ASG transferidos (blocos e confirmações desde junho) levado
  da BN para a UBN; blocos duplicados de hoje na BN apagados.

Arquivos: `lib/calculations.ts`, `lib/resumoExecutivo.ts`, `app/(app)/dashboard/page.tsx`,
`app/(app)/panorama/page.tsx`, `app/(app)/acompanhamento/page.tsx`,
`testes/eventuais-ocupacao.test.ts`, `testes/resumo-executivo.test.ts`.

---

## 2026-11-16 — UniBenfica: sede própria; sigla do SGCP da Benfica volta a ser "BN"

- **Sigla no SGCP:** o SGCP recebe a Benfica só como **"BN"** (dono). A troca antiga `BN → "UBN"`
  existia porque a "Benfica" daqui fazia as vezes da Universidade; com a sede **UniBenfica (UBN)**
  criada hoje, ela vai como "BN" e a Benfica também. Teste em `testes/desligar.test.ts`.
- **Dados (sem código):** 4 ASG transferidos BN → UBN a partir de 17/11 pela Transferência, com a
  rota padrão junto (local e tarefas copiados para a UBN; não ficou posto vago na BN); dias 17–19
  gerados na UBN. Também hoje: rota da Pré Nunes (6 fichas, seg–sex + camada de sábado) e rota nova
  de uma ASG da PQL 1.
- **Chromos:** o feed manda os códigos do Orkestria; lá "BN" casa com BEN pelos apelidos, mas
  "UBN" e "PN" ainda não (sessão do Chromos, só leitura). Até alguém acrescentar os apelidos em
  Configuração → Sedes do Chromos, esses eventos caem na conferência manual de lá — nada é
  aplicado errado.

Arquivos: `lib/desligamento.ts`, `testes/desligar.test.ts`.

---

## 2026-11-16 — Eventos do Quadro para o Chromos; cadastro de Empresas; tipo no Desligar

**Contrato** "Orkestria → Cromos — contrato de eventos do Quadro (v1)" (vault, com as emendas
do `seguranca`): para a função **ASG**, quem entra, sai e muda de sede nasce no Orkestria, e o
Chromos lê os eventos e aplica no Quadro da Infra (sozinho quando é seguro; o resto vai para a
conferência de lá).

- **Eventos** `adm_`/`desl_`/`transf_` gravados **no mesmo lote** da mudança (cadastro de ASG,
  "Saiu da empresa", Transferir entre sedes ou para setor, importação). Coleção
  `eventos_quadro` só de inclusão (trava no decorator + `create` no lote). Evento montado da
  ficha gravada, nunca do corpo; ficha e evento vão primeiro no lote. `funcao` sai "ASG".
- **Feed** `GET /api/chromos/eventos-quadro?desde=AAAA-MM-DD`, com a `CHAVE_CROMOS` que já
  existia (decisão do dono: nenhuma chave nova). `desde` estrito (≤ 60 dias, Fortaleza), teto de
  500 eventos / 512 KB (413, nunca lista cortada), só os campos do contrato, `no-store`, 405.
  **Retenção (LGPD):** eventos com mais de 90 dias são apagados uma vez por dia quando o feed é
  lido com sucesso — único caminho que exclui.
- **Empresas: lista fechada com cadastro** (decisão do dono). Tela Sistema › Empresas (só
  administrador): cadastrar e desativar; não renomeia nem exclui. O campo Empresa do funcionário
  virou lista só com as ativas; o servidor recusa empresa fora do cadastro (também no Vincular).
- **Desligar pergunta o tipo:** "Saiu da empresa" (como antes + evento; motivos = os 6 do Chromos
  com a grafia de lá + Término de experiência, Acordo, Aposentadoria, Abandono de emprego, Outros;
  "Transferência" saiu da lista) e "Saiu do posto" (a pessoa continua ativa na sede, sem rota; a
  rota vira um posto vago "Posto de X"; sem evento; só hoje ou para trás).
- **Travas:** mudar de sede só pelo Transferir; "Assume o posto de" só de posto vago; trocar o
  cargo de/para ASG só pelo RH; ficha que já gerou evento não se exclui; nome com fórmula
  (`= + - @`) ou caractere de controle é recusado, inclusive na importação.

Revisões: `seguranca` e `auditor` em rodadas (ver a sessão); recusas de regra saem 422 (padrão
do sistema), não 400.

Arquivos: `lib/eventosQuadro.ts`, `services/eventosQuadroService.ts`,
`services/empresasService.ts`, `app/api/chromos/eventos-quadro/route.ts`,
`app/api/empresas/route.ts`, `app/(app)/empresas/page.tsx` (novos); `lib/chaves.ts`,
`lib/desligamento.ts`, `lib/empresas.ts`, `lib/historico.ts`, `lib/firebaseClient.ts`,
`lib/memoryStore.ts`, `lib/datasource.ts`, `lib/schema.ts`, `lib/validations.ts`,
`services/funcionariosService.ts`, `services/importacaoService.ts`,
`services/quadroInfraService.ts`, `app/api/funcionarios/[id]/desligar/route.ts`,
`app/(app)/funcionarios/page.tsx`, `components/AppShell.tsx`, `docs/02-modelo-de-dados.md`;
removida `app/api/funcionarios/empresas`. Testes: `testes/eventos-quadro.test.ts` e ajustes.

---

## 2026-11-13 — Funcionários: "Nome completo" e "Apelido (aparece na agenda)"

Pedido do dono: a coordenação punha um nome só. O formulário agora pede primeiro o **Nome
completo** (do RH) e depois o **Apelido (aparece na agenda)** — que é o campo `nome` de sempre,
só com o rótulo que diz para que serve. Na lista, a coluna virou "Apelido", com o nome completo
em letra menor embaixo. Visto na tela local.

Dado (não código): a conferência pós-carga achou 6 fichas criadas em duplicidade (pessoa que já
existia com o apelido escrito de outro jeito); o dono confirmou, os dados foram para a ficha
antiga (a que tem rota) e as novas foram excluídas — sem rota nem agenda ligadas a elas. Mais 4
fichas antigas completadas. A trava da carga não aplicava "matrícula sem empresa colide com
qualquer empresa" (a do sistema aplica); o script de ajuste já confere com a régua completa.

Arquivos: `app/(app)/funcionarios/page.tsx`.

---

## 2026-11-13 — Dados do RH obrigatórios (matrícula, empresa, nome completo, admissão) + carga da folha

**Regra (pedido do dono).** Quem está no quadro precisa de **nome completo**, **matrícula**,
**empresa** e **data de admissão** — ao cadastrar e ao editar. Desligado, posto vago e ficha
inativa ficam dispensados. O `nome` continua sendo o curto da agenda; `nome_completo` e
`data_admissao` são colunas novas. O supervisor de chão não recebe os dois campos novos.

**Empresa: o dono do dado passou a ser o Orkestria** (daqui ela vai para o Chromos). Era só do
"Vincular" e o cadastro recusava; agora se edita, e é sempre gravada na grafia do Quadro da
Infra (`lib/empresas.ts`, a régua do Chromos + traços Unicode, ponto, invisíveis e zero à
esquerda: "Apel - Matriz" → "APEL MATRIZ", "IPADE - Filial 07" → "IPADE 7"). A tela oferece as
empresas já usadas como sugestão (como o Chromos) e aceita nova. A matrícula é única **por
empresa**, comparada na grafia padrão — a revisão de segurança passou a mesma matrícula seis
vezes variando a grafia antes disso. "APEL FILIAL" sem número é recusada.

**Outras travas.** O POST de cadastro recusa os campos do desligamento (um `desligado_em` no
corpo dispensava os dados e criava ficha que nunca saía do quadro). A transferência limpa a
cópia com a mesma régua do cadastro antes de desligar a origem. A importação de rota ganhou
as colunas Nome completo, Matrícula, Empresa e Admissão: quem ela cadastra precisa delas, e
sem elas a importação inteira é recusada antes de gravar.

**Carga (dado, não código).** Pela relação de ASGs do RH (com o Quadro de Funcionários, a
premiação do 3º trimestre e o Quadro do Chromos para achar a sede de quem só tinha centro de
custo genérico): ~140 fichas completadas, 125 pessoas cadastradas com o horário mais comum da
sede ("horário a confirmar") e toda empresa convertida para a grafia padrão. Sede do Orkestria
vale sobre o centro de custo. CPF, RG e situação de afastamento não entram. Ficaram pendentes
para a coordenação as pessoas sem sede em nenhuma fonte e os casamentos ambíguos.

Revisões: segurança LIBERA (v3); auditor APROVADO COM RESSALVAS (v3) — normalizador daqui já
difere do do Chromos (precisa igualar lá quando a empresa for enviada); "S.A." × "SA".

Arquivos: `lib/empresas.ts` (novo), `lib/validations.ts`, `lib/schema.ts`, `types/Funcionario.ts`,
`lib/quadroInfra.ts`, `lib/importacaoRota.ts`, `services/funcionariosService.ts`,
`services/importacaoService.ts`, `services/quadroInfraService.ts`, `components/CrudManager.tsx`
(`obrigatorio` como função, `sugestoes`), `app/(app)/funcionarios/page.tsx`,
`app/api/funcionarios/route.ts`, `app/api/funcionarios/empresas/route.ts` (novo),
`app/api/importar/analisar/route.ts`, `docs/02-modelo-de-dados.md`; testes `dados-rh`,
`importacao-rh` e ajustes nos de transferência, Quadro e substituição.

---

## 2026-11-13 — Funcionários: desligados fora da lista, com "ver desligados (N)"

Pedido do dono: a lista de Funcionários misturava quem saiu (desligado ou transferido) com a
equipe. Agora quem já saiu não aparece; quem está em aviso prévio continua até a data. Um
link discreto no fim, "ver desligados (N)", mostra os que saíram — é na linha deles que fica
o "Abrir vaga" do SGCP. O posto vago continua no "Assume o posto de" (outra lista).
`CrudManager` ganhou a opção `ocultos` (o que sai por padrão e o nome do link).

Visto na tela local: um desligado some da lista, o link aparece com 1, e ao clicar ele volta
com o "Abrir vaga".

Arquivos: `components/CrudManager.tsx`, `app/(app)/funcionarios/page.tsx`.

---

## 2026-11-13 — "Assume o posto de": a rota anda junto com o horário de quem assume

Pedido do dono: na CESIU, quem vai assumir o posto de alguém que entra às 12:00 entra às 09:00, e
a rota vinha com os horários de quem saiu — manhã vazia, tarde passando da saída. Decisões do
dono: **deslocar tudo** (12:00 vira 09:00, na mesma ordem) e o que não couber **fica depois da
saída**, marcado. Regra em `lib/rotaNoHorario.ts` (pura):

- desloca pela diferença de entrada (semana e sábado, cada um com o seu); contorna as pausas de
  quem assume (a tarefa que cai numa pausa vai para o fim dela, e as seguintes andam até a folga
  absorver); tarefas que se sobrepunham de propósito mantêm a distância; evento não mexe;
- **sábado**: o item de todo dia que quem saiu não fazia no sábado continua sem valer no sábado
  (deslocado, passaria a caber e somaria com a camada de sábado); se fazia, vira cópia só de
  sábado (`<id>-sab`), pelo horário de sábado. No sábado, passar da saída é ser descartado pela
  geração, então nada é empurrado para lá: fica por cima da pausa ou, se o sábado de quem
  assume é mais curto, é puxado para terminar na saída — a agenda acusa e a coordenação
  resolve. Só some o item maior que o sábado inteiro (contado em `naoCabemNoSabado`). Isso vale
  só para o que quem saiu fazia no sábado: o que já caía fora continua fora. Puxado para a
  saída, um item longo pode começar antes do anterior — nada some, a agenda acusa;
- **blocos já gerados à frente** apontam para o item novo e andam junto, inclusive os sem vínculo
  (dia aplicado de modelo, à mão, importado) e os ligados a item que já não existe; movido à mão
  só troca de dono. Sem isso, gerar o dia de novo duplicava.

A tela de Funcionários avisa no próprio "Assume o posto de", antes de salvar ("a rota anda 3h
mais cedo…", ou que as pausas eram outras). `getModelos` passou a mostrar os dias da camada como
a união dos itens (era o do último item lido; os 7 dias = "todo dia"). Auditoria em rodadas: 7
defeitos achados e consertados, cada um com teste que falha sem o conserto.

Arquivos: `lib/rotaNoHorario.ts`, `services/funcionariosService.ts`, `services/modelosService.ts`,
`app/(app)/funcionarios/page.tsx`, `testes/rota-no-horario.test.ts`.

---

## 2026-11-12 — Silva Paulet no ar (carga da planilha) + sábado validado com o horário do sábado

**Carga (dado, não código).** A sede Silva Paulet estava vazia. Entrou a planilha de alocação de
nov/2026, uma aba por pessoa: 27 pessoas, 5 postos vagos (ficha desligada com a rota guardada,
para o "Assume o posto de"), 30 locais, 198 tarefas e a rota padrão em duas camadas:
"Rota padrão · seg, ter, qua, qui, sex" (240 itens) e "Rota padrão · sáb" (42 itens, "Limpeza
geral" 07:00–09:00 e 09:15–11:15, lanche às 09:00, para quem tinha sábado na planilha). Quatro
horários impossíveis da planilha foram corrigidos pela leitura mais provável, e a lista foi
para a coordenação conferir. Sombra: segunda gera 200 blocos, sábado gera 32, sem problemas.
Nenhum dia foi gerado: quem gera é a coordenação.

**Conserto.** `validarDia` (o relatório de "blocos que a agenda manual teria recusado", da
geração, da importação e da cópia) validava o sábado com a ficha crua, ou seja, com o horário e
as pausas da SEMANA. Quem tem lanche às 08:45 na semana e às 09:00 no sábado levava "conflito
com o intervalo (08:45–09:00)" em todo sábado, e um bloco dentro do lanche de verdade do sábado
passava. Agora usa `funcionarioNoDia`, como o arrasto manual já fazia. Aparecia em toda sede com
sábado próprio.

Teste: `testes/validacao-dia.test.ts` (falhava antes do conserto).

Arquivos: `lib/validacaoDoDia.ts`, `testes/validacao-dia.test.ts`.

---

## 2026-11-12 — CESIU: sábado de quem entra às 12:00 (correção de dado)

A rota da CESIU é uma camada só, de todo dia. Uma das pessoas entra às 12:00 na semana, e o sábado
de todos é 07:00–11:00: no sábado as tarefas dela caíam fora do horário e eram descartadas, e
ela ficava sem nada. Decisão do dono: as 4 primeiras horas da rota dela (12:00–16:00, 21 itens,
230 min) foram para 07:00–11:00, na mesma ordem, numa camada nova **"Rota padrão · sáb"** (dias 6,
acrescenta). As tarefas da tarde e da noite ficam só para a semana. A geração sombra dos sábados
14 e 21/11 passou de 33 para 54 blocos.

---

## 2026-11-12 — Acompanhamento: "Confirmar as marcadas"

Pedido da coordenação da CESIU: ela confere tarefa por tarefa e não pode fechar o dia inteiro de
uma vez; tocar "✓" em ~150 blocos, esperando o salvamento de cada um, não fecha. Agora cada
tarefa que o fechamento alcançaria (já passou do horário, sem registro, não é de quem faltou) tem
uma caixinha, no computador e no celular. No painel do fechamento, "todas de: Fulana (n)" marca as
de uma pessoa, e "✓ Confirmar as marcadas (N)" grava num clique.

O servidor é o mesmo do "Fechar o dia" (`confirmarDiaComoPlanejado`), com `somente` = os ids
marcados: as mesmas regras (horário, ausente, EPI com declaração); id de outro dia ou sede é
ignorado; a rota recusa lista vazia, que não seja de textos ou maior que 1000. O que fica de fora
(EPI sem a declaração) continua marcado para o segundo clique.

Visto na tela local: 13 marcadas → 5 confirmadas e 8 com EPI esperando; marcada a declaração →
as 8 confirmadas, 13 registros. Teste em `testes/fechamento-dia.test.ts`.

Arquivos: `services/execucoesService.ts`, `app/api/execucoes/confirmar-dia/route.ts`,
`app/(app)/acompanhamento/page.tsx`, `app/globals.css`.

---

## 2026-11-12 — Gerar o dia com alguém ausente cria as tarefas dele, para a cobertura

Relato da coordenação da CESIU: a falta foi lançada e o dia gerado em seguida; quem abriu a Agenda
não viu nada para remanejar, enquanto outra pessoa tinha visto a lista (num dia já gerado antes da
falta). A geração pulava quem estava ausente, e a tarefa simplesmente não nascia — só aparecia
como diária "Ficou de fora hoje", sem a lista de "Cobertura de ausência".

Agora (decisão do dono) a tarefa do ausente nasce no nome dele e cai na cobertura, igual a quando
a falta é lançada depois de gerar. A crítica, além disso, o remanejo automático passa a alguém. As
outras regras da rota (horário de sábado, horário ocupado) valem como para quem está presente. O
resultado da geração diz "Fulano: ausente — N tarefa(s) esperando quem cubra". A regra mora em
`projetarDiaDaRota`, então a geração sombra conta igual. "Repetir o dia" segue pulando o ausente.

Testes que registravam o comportamento antigo passaram a afirmar o novo
(`testes/projecao.test.ts`, `testes/remanejo-automatico.test.ts`).

Arquivos: `lib/projecaoDia.ts`, `services/modelosService.ts`.

---

## 2026-11-10 — Tarefa crítica por dia da semana, e remanejo automático da crítica de quem faltou

Pedidos da coordenação: "tarefas serem críticas em dias específicos" e "o sistema remaneja e
apenas avisa quem assumiu a tarefa no lugar de qual tarefa". Decisões do dono: remaneja ao
lançar a falta e ao gerar o dia; avisa na Central e na Agenda, com "Desfazer"; se ninguém pode
assumir sem alerta, não mexe e destaca; os dias da crítica ficam na própria tarefa.

**Crítica por dia.** Campo novo `tarefas.critica_dias` (CSV 0–6; vazio = todo dia), lido sempre
por `criticaNoDia` (`lib/calculations.ts`). Fora desses dias a tarefa é comum: cede lugar na troca
por prioridade, não entra no circuito essencial e pode ser cedida no "Feita por". O cadastro
mostra "Crítica em quais dias" quando a tarefa é crítica, e o selo da lista diz os dias.

**Remanejo automático** (`services/centralDiaService.ts`). As mesmas regras da proposta da
Central, aplicadas sem perguntar: alguém livre no horário, depois livre em outro horário, depois
a troca por prioridade (cede só o que é de prioridade menor). Qualquer alerta (requisito, gênero,
sobrecarga) e a tarefa fica onde está, destacada como antes.
- Ao lançar ou mudar uma ausência: em cada dia dela com agenda, até 31 dias à frente.
- Ao gerar o dia: a crítica do ausente passou a **nascer no nome dele** (antes era descartada),
  só se passar em todas as outras regras da rota — num sábado em que ela não cabe, não nasce.
  A regra mora em `projetarDiaDaRota`, então a geração sombra conta igual.
- O bloco guarda de quem era (`titular_id`, como no "Feita por") e `remanejo_auto` (JSON: de
  quem saiu, horário e observação de antes, cedidas com o registro, e o remanejo anterior, se
  quem cobria também faltou).
- **Desfazer** (`POST /api/central-dia/desfazer-remanejo`): a tarefa volta, as cedidas voltam ao
  colega, e fica uma nota de "desfeito" para o automático não refazer na próxima falta ou geração.
- Mão humana depois (arrastar, trocar tarefas) apaga a marca: o aviso e o desfazer deixariam de
  dizer a verdade. Repetir o dia e salvar a rota devolvem a tarefa ao dono, no horário dele.
- Corrida: a crítica e cada cedida são **reservadas** com `atualizarSe` antes de qualquer escrita;
  quem perde a corrida desiste. Uma falha num remanejo não derruba o salvamento da ausência.
- A crítica que só está no nome do ausente conta como descoberta nas pendências.

**Aviso** "Feito automaticamente" na Central (`remanejos_auto`) e na Agenda
(`components/AvisosRemanejo.tsx`), com "Desfazer" (quem planeja) e "Entendi" (guardado no
navegador pela hora do remanejo, sem nome).

**Painel "Cobertura de ausência" minimizável**, lembrado no navegador.

**"Qualquer horário" no cadastro da tarefa** (coluna `qualquer_horario`). Checkbox marcado por
padrão; desmarcado, mostra a janela (início e fim) e a exige. É o que o remanejo usa para não errar
o horário: com janela, a crítica só muda de horário dentro dela; com "qualquer horário" escolhido,
pode ir para outro horário do dia; **sem janela e sem escolha** (as 200 críticas que já existiam,
das 207 da produção só 7 tinham janela), só troca de pessoa no mesmo horário. A lista de tarefas
marca essas com "horário a definir". Na edição dessas, a caixa abre **desmarcada e vazia** (caixa
que já vem marcada não é escolha — achado da auditoria): salvar sem mexer não grava nada, e o
selo só some quando alguém marca a caixa ou preenche a janela. Tarefa nova vem marcada. A Central,
onde alguém confirma, segue propondo outro horário como antes. A validação da tarefa passou a
recusar janela com uma ponta só ou invertida (conferido: nenhuma na produção).

**Ausência apagada ou encurtada** desfaz sozinha o remanejo dos dias que deixaram de ter falta
(`desfazerRemanejosSemFalta`, nas rotas DELETE e PUT de `/api/ausencias/[id]`), só no que ainda
vem: a manhã que já passou fica como ficou, e a tarefa não volta para um horário de antes que já
passou. Esse desfazer não deixa nota: se a falta voltar, o
automático remaneja de novo.

**Supervisor** marca "não feita" no bloco remanejado automaticamente; a trava do titular ficou só
no "Feita por". Decisões do dono, 10/11/2026.

Pelo portão da doutrina: elimina a confirmação, uma a uma, da cobertura de crítica na Central;
é operação; só aparece quando houve remanejo; o caminho básico não muda; a crítica por dia
substitui a crítica "todo dia" que obrigava a desmarcar e remarcar.

Revisões: segurança e auditoria pediram corrida, desfazer que fica, marca vencida, a crítica
fantasma no sábado e a divergência da sombra — tudo corrigido com teste de regressão (que falha
sem a correção). Testes: `testes/remanejo-automatico.test.ts` (25).

Arquivos: `lib/calculations.ts`, `lib/projecaoDia.ts`, `lib/pendencias.ts`, `lib/remanejoAuto.ts`,
`lib/schema.ts`, `services/centralDiaService.ts`, `services/modelosService.ts`,
`services/rotinasService.ts`, `services/tarefasService.ts`, `services/execucoesService.ts`,
`app/api/ausencias/*`, `app/api/rotinas/gerar/route.ts`, `app/api/central-dia/desfazer-remanejo/`,
`components/AvisosRemanejo.tsx`, `components/CentralDoDia.tsx`, `components/agenda/CoberturaPanel.tsx`,
`components/agenda/PendenciasPanel.tsx`, `app/(app)/rotinas/page.tsx`, `app/(app)/tarefas/page.tsx`,
`app/(app)/remanejo/page.tsx`, `types/*`, `docs/02-modelo-de-dados.md`.

---

## 2026-11-10 — DT 1 e DT 2: tarefas da rota tiradas de cima das pausas (correção de dado)

Relato da coordenação: arrumou as tarefas para não ficarem em cima do intervalo, salvou uma
rota nova, e ao gerar o dia elas voltaram. A geração não desfez nada. As pausas de quase todas
as pessoas foram mudadas no cadastro em 26/10, e a rota ficou com os horários antigos: o buraco
de almoço e de lanche da rota estava onde era a pausa antiga. Na DT 1, a rota foi salva hoje a
partir do dia 10, que só tinha 5 tarefas mudadas de lugar. Na DT 2, nenhuma rota foi salva
desde 03/11, e os dias arrumados à mão nunca viraram rota.

O que foi feito, na camada seg–sex, autorizado pelo dono:
- **4 pessoas da DT 2 receberam o dia que a própria coordenação já tinha arrumado** (03/11 e
  09/11), lido dos blocos daquele dia. Uma delas com um ajuste: uma revisão de 20 min passou
  para os 10 min livres antes do lanche.
- **4 pessoas (DT 1 e DT 2) pela regra:** mesma ordem e mesmos minutos; a tarefa que atravessa
  a pausa é partida; o deslocamento se desfaz no primeiro buraco.
- **Ficaram de fora** quem teria o dia passando da saída (a rota já tinha mais tarefa que a
  jornada) e quem tem tarefa presa a horário da escola (levar as crianças, portão durante as
  aulas). Isso é decisão da coordenação.
- **Dias já gerados (DT 1, 11–13/11):** os blocos de rota dessas pessoas foram refeitos.

**Conferido lendo de volta:** as 8 pessoas com zero item em cima da pausa e os mesmos minutos;
a geração sombra de 11–13/11 sem nada a gerar ou realinhar. Itens em cima de pausa: DT 1 de 18
para 13, DT 2 de 18 para 4. Cópia das duas rotas antes da mudança em
`Downloads/backup-rota-christus_dt*-2026-11-10.json`.

⚠ A geração descarta só o que sai do expediente, não o que cai na pausa; e salvar a rota não
avisa quando há tarefa em cima de pausa. É assim que isso passou despercebido.

---

## 2026-11-10 — Seletor de dia e de sede no topo da Agenda e do Acompanhamento

O dono achou "muito ruim" o filtro de data e sede: o campo de data do navegador obrigava a
abrir o calendário para cada troca de dia e não dizia o dia da semana, que passou a importar
com sábado de horário e rota próprios. Agora:

- **`SeletorDia`**: `‹ Terça 10/11 ›`. As setas andam um dia (ou uma semana, na visão da
  semana); clicar no dia abre o calendário do navegador (`showPicker`, com o campo nativo
  invisível por baixo); o ano só aparece quando não é o corrente; "Hoje" só aparece fora de hoje.
- **`SeletorSede`**: lista com a seta da casa; quem opera uma sede só vê o nome dela, sem lista.
- O Turno da Agenda ganhou a mesma seta, para não destoar ao lado da sede.
- O passo do tutorial que apontava o campo de data fala das setas.

Ficaram como estavam as telas de período ("de… até…": Painel, Panorama, Produtividade) e as
outras com data (Remanejo, Importar).

Arquivos: `components/SeletorDia.tsx`, `components/SeletorSede.tsx`, `app/globals.css`,
`components/agenda/FiltersBar.tsx`, `app/(app)/acompanhamento/page.tsx`,
`lib/tutorial/trilha.ts`, `testes/seletores-topo.test.ts`.

---

## 2026-11-10 — Pré Jovita: a rota da semana também no sábado (correção de dado)

O sábado saiu vazio, como combinado na entrada abaixo, e o dono pediu as mesmas tarefas da
semana, mantendo o sábado curto (07:00–11:15) e só o que couber. Os 55 itens da rota padrão
passaram a valer de segunda a sábado (`dias_semana = 1,2,3,4,5,6`).

**Geração sombra do sábado 14/11:** 22 blocos a gerar e 33 descartados por estarem fora do
horário do sábado. Quatro dos 22 cruzavam o lanche de sábado (09:00–09:15), porque a geração
descarta só o que sai do expediente, não o que bate na pausa. Por isso o lanche de sábado foi
para o horário em que não bate em tarefa: 08:45 e 08:25 (os mesmos da semana) e 11:00 para quem
entra às 09:05. Conferido: nenhum item do sábado cruza o lanche novo. O sábado 14/11 já tinha
sido gerado (22 blocos) e segue valendo, porque o lanche é lido da pessoa.

---

## 2026-11-10 — Pré Jovita de segunda a sábado (correção de dado)

A planilha não dizia nada sobre o sábado, e a importação deixou as três pessoas de segunda a
sexta. O dono pediu segunda a sábado, "igual às outras sedes". Ficou como no Pré Sul:

- **Escala `seg_sab`**, com sábado das 07:00 às 11:15 e lanche das 09:00 às 09:15
  (`entrada_sabado`, `saida_sabado`, `intervalos_sabado`), pelo `updateFuncionario`.
- **A rota padrão passou a valer só de segunda a sexta** (`dias_semana = 1,2,3,4,5` nos 55
  itens). O sábado é montado na Agenda até a coordenação mandar a rota dele. Sem isso, a rota
  de 06:35–16:30 cairia num sábado de 4h: ficaria só o que coubesse no horário.

Os ids dos itens não mudaram, então os blocos de 11/11 seguem ligados à rota. **Geração
sombra depois:** 11/11 com 55 preservados; 12 e 16/11 com 55 a gerar e nenhum descarte;
sábado 14/11 sem nada a gerar (55 itens são "de outro dia").

---

## 2026-11-10 — Pré Jovita importado (correção de dado, sem mudança de código)

A sede estava vazia. A planilha da coordenação ("Rota de Trabalho ASG") não segue o modelo:
não tem coluna de local, e o lanche e o intervalo vêm como linhas de tarefa. Foi convertida
para o modelo da importação e gravada pelo mesmo caminho da tela Importar
(`analisarRota` → `aplicarImportacao`), no dia 11/11, salvando como rota padrão.

- **3 pessoas** (escala seg–sex), **38 locais**, **46 tarefas**, **55 itens** de rota e 55 blocos
  em 11/11. Cada pessoa fica com 475 min de tarefa em 475 min de jornada líquida (100%), sem
  buraco nem sobreposição.
- **Lanche e intervalo** viraram as pausas da pessoa, não tarefas.
- **Os locais foram deduzidos do nome da tarefa.** Quando a tarefa cobre mais de um lugar, ele
  é um local que junta os dois ("WCs femininos do térreo", "Sala MED e Extensivo 1"). A
  "Sala de descanso" e a "Sala de descanso da Infraestrutura" ficaram separadas, por decisão
  do dono.
- **7 tarefas aparecem com duas durações** ("Turma 2" com 10 min de manhã e 35 à tarde). O item
  da rota guarda o horário da planilha; o tempo padrão da tarefa ficou o da primeira vez.
- **Ficaram vazios:** EPI, categoria e gênero. O tipo dos locais ficou "outros".

**Conferido lendo de volta:** 197 registros no histórico (3 + 38 + 46 + 55 + 55), nenhum aviso
de validação do dia. A geração sombra dá 55 a gerar em 12, 13 e 16/11 sem descarte, 55
preservados em 11/11 e folga no sábado.

⚠ Nenhum coordenador ou supervisor tem o Pré Jovita entre as sedes: por ora só o
administrador vê a sede.

---

## 2026-11-09 — Agenda se atualiza ao voltar para a aba

Relato da coordenação: uma colega gerou a semana, e para outra "apareceu como se não tivesse
gerado". O histórico mostrou que ela abriu a Agenda antes da geração; e a tela não se
atualizava sozinha, porque o app desliga a revalidação ao voltar para a aba para poupar
leituras (`AppShell`). Agora, só na Agenda, os blocos do dia, os da semana e o realizado são
buscados de novo quando a pessoa volta para a aba, no máximo uma vez por minuto
(`AO_VOLTAR`). Custo: uma sede grande relê ~300 blocos a cada volta, com o limite de um
minuto. O resto da tela (cadastros, parâmetros, rota) segue sem isso.

Arquivos: `app/(app)/rotinas/useRotinaData.ts`, `testes/agenda-atualiza.test.ts`.

---

## 2026-11-09 — Troca de tarefas: duas ressalvas da auditoria

- O aviso de recusa da rota mostrava a mesma linha duas vezes quando a tarefa estava em duas
  camadas (seg–sex e sábado), com a mesma chave no React. Cada recusa leva o id do item e os
  dias da camada.
- A substituição no posto contava em `itensDeRota` só os itens recriados: os que só mudaram de
  dono (vindos de uma troca) ficavam de fora. Nenhuma tela mostra o número.

Arquivos: `services/rotinasService.ts`, `services/funcionariosService.ts`,
`components/agenda/TrocarTarefas.tsx`, `testes/trocar-tarefas.test.ts`.

---

## 2026-11-09 — Troca de tarefas: também na rota padrão

Pedido da coordenação: ao trocar no modal, poder atualizar a rota padrão com a troca, senão o
"Gerar o dia" de amanhã devolve tudo como estava. O modal mostra quantos itens da rota padrão
cada pessoa tem e oferece "Trocar também na rota padrão", desmarcado de início e a cada pessoa
escolhida. Marcado, a pessoa é trocada nos itens da rota padrão dos dois (todas as camadas,
inclusive as de dia da semana), no mesmo lote da troca do dia.

- Só a rota padrão: itens de evento e modelos soltos não mudam. A assinatura inclui os itens
  da rota, então rota mudada entre ver e confirmar dá 409, e o 409 desmarca as duas caixas.
- **A rota confere o que depende da pessoa**: requisito, validade e restrição de gênero de
  quem recebe cada item. Com algum recusado, o modal lista o motivo e não deixa marcar a
  rota; o servidor recusa também. A primeira versão, bloqueada pela revisão de segurança,
  deixava trocar só a rota para quem não tinha a aptidão, e o "Gerar o dia" montava o bloco
  e só avisava. Horário, intervalo e expediente seguem como aviso do "Gerar o dia". A validade
  do requisito é conferida só na data da troca: qualificação que vence na semana seguinte
  passa, e o "Gerar o dia" avisa `REQUISITO_VENCIDO` quando chegar, como já faz com qualquer
  rota.
- Num dia útil sem tarefa, dá para trocar só a rota. Folga pela escala ou ausência naquela
  data recusam a troca inteira, inclusive a da rota: escolha um dia em que os dois trabalham.
- **Substituição no posto depois da troca**: o item trocado guarda o id do primeiro dono, e a
  substituição recriava o item com o mesmo id e o apagava em seguida. Agora, item sem a
  pessoa no id muda só de dono (`passarPosto`).
- Dias já gerados não mudam. Risco que fica: no Firestore o lote se divide a cada 500
  operações, e o histórico dobra a conta; acima de ~250 blocos e itens dos dois juntos, a
  troca deixa de ser tudo-ou-nada (medido no banco de teste: 50).

Arquivos: `services/rotinasService.ts`, `services/funcionariosService.ts`,
`app/api/rotinas/trocar/route.ts`, `components/agenda/TrocarTarefas.tsx`,
`testes/trocar-tarefas.test.ts`.

---

## 2026-11-09 — Troca de tarefas: a autorização não sobrevive à lista recarregada

Achado da auditoria, reproduzido na versão publicada: com o "autorizar" marcado, se a lista de
funcionários recarregasse (mutação do SWR), o modal montava uma proposta nova em silêncio e
mantinha a caixa marcada; o "Trocar" então gravava sem 409, e a autorização dada antes cobria
um conflito que a tela não tinha mostrado. Agora a proposta depende do id da pessoa, não do
objeto, e toda proposta nova desmarca a autorização.

Arquivos: `components/agenda/TrocarTarefas.tsx`, `testes/epi-por-tipo.test.ts` (título).

---

## 2026-11-09 — Trocar as tarefas do dia entre duas pessoas

Pedido da coordenação: "o João faz as da Clara e a Clara as do João", que hoje era bloco a
bloco, e cada arrasto esbarrava nos blocos que o outro ainda não tinha largado. No resumo do
funcionário, na Agenda do dia, "⇄ Trocar tarefas com…" escolhe a outra pessoa, mostra o que
cada uma passa a fazer e troca tudo de uma vez.

- **Mesmos horários, outra pessoa.** Trocam só os blocos planejados (ou pendentes) sem
  realizado registrado, conferido no registro e não só no status, que é gravado depois em
  outra escrita. Cancelados e remanejados ficam onde estão, e a tela diz quantos.
- **A autorização é da confirmação.** A proposta mostra sempre o que pede autorização, e
  trocar de pessoa desmarca o "autorizar". A primeira versão, reprovada pela auditoria,
  perdia a caixa ao marcar e levava a autorização para a próxima pessoa escolhida, gravando
  "[Autorizado manualmente]" sem ninguém ter autorizado.
- **A assinatura cobre horário, duração, situação e registro de todos os blocos dos dois**:
  bloco que mudou de horário entre ver e confirmar dá 409, e a tela monta a troca de novo.
- **Mesma régua do arrasto** (`validarAlocacao`), com as duas agendas já trocadas: expediente,
  intervalo, sobreposição, requisitos e qualificações de quem recebe. Fora do expediente ou
  no intervalo do outro pede autorização, como no arrasto, e fica "[Autorizado manualmente]"
  no bloco. Requisito que falta bloqueia.
- Recusa ausente, folga pela escala, pessoa de outra sede ou inativa. Com um dos dois sem
  tarefa, vira passar as tarefas. Grava num lote só e confere que a agenda dos dois não mudou
  desde que a troca foi montada (409, se mudou). Supervisor não vê o botão e a rota recusa.
- Portão da doutrina: elimina os N arrastos de uma troca; é operação; o botão só existe no
  resumo de quem foi selecionado; o caminho básico (arrastar) segue igual.
- **Não faz:** trocar a semana inteira, nem só um trecho do dia. O tempo de cada bloco segue o
  que estava, sem recalcular pelo tempo pessoal de quem recebe, como no arrasto; o fim gravado
  é recalculado (início + previsto).
- **Risco aceito:** a confirmação relê tudo e confere a assinatura, mas grava num lote sem
  condição. Duas trocas da mesma sede no mesmo instante, envolvendo a mesma pessoa, podem
  deixar blocos sobrepostos; o arrasto tem a mesma janela.

Arquivos: `services/rotinasService.ts` (`trocarTarefasDoDia`), `app/api/rotinas/trocar/route.ts`,
`components/agenda/TrocarTarefas.tsx`, `components/agenda/OccupancySummary.tsx`,
`app/(app)/rotinas/page.tsx`, `testes/trocar-tarefas.test.ts`.

---

## 2026-11-09 — EPI padrão por tipo de local

Pedido da coordenação: cadastrar o EPI por tipo de ambiente (banheiro, sala, auditório), em
vez de tarefa por tarefa. O catálogo de tipos de local ganha "EPIs padrão" (`epis_padrao`), e a
tarefa nova sem EPI marcado já nasce com os do tipo do local. EPI marcado à mão manda; editar
não reaplica, e mudar o padrão não mexe nas tarefas que já existem. Só EPI do catálogo entra.

- Medido em produção antes: 74% das tarefas estão em local do tipo "Outros", e 625 em locais
  que não são um ambiente ("Geral", "Térreo", "5º Andar"). Por isso as tarefas atuais recebem
  o EPI por uma carga única, a partir de uma planilha de revisão que classifica cada tarefa
  pelo nome, pelo módulo, pelo tipo e pelo nome do local (1.451 com confiança alta, 250
  média). A carga ainda não rodou: espera a planilha revisada.
- Efeito na rotina: tarefa com EPI passa de "✓ Feita" a "✓ Feita · EPI", e os EPIs vão para a
  ficha. As críticas seguem marcadas pelas coordenações.
- A importação por planilha segue pela coluna de EPIs e não herda o padrão do tipo, nem em
  local que já existe. "Nova tarefa rápida" da Agenda herda (passa pelo mesmo cadastro).
- A lista é gravada limpa (sem espaço nem repetição), e EPI apagado do catálogo some ao salvar
  o tipo, em vez de travar a edição. Local sem tipo não consulta o catálogo.

Arquivos: `types/TipoLocalCatalogo.ts`, `lib/schema.ts`, `services/tiposLocalService.ts`,
`services/tarefasService.ts`, `app/(app)/tipos-local/page.tsx`, `app/(app)/tarefas/page.tsx`,
`testes/epi-por-tipo.test.ts`.

---

## 2026-11-06 — Coordenador vê e edita coordenador; o código vai só por e-mail

Relato da coordenação: a lista de Usuários vinha vazia, e trocar um supervisor para
coordenador era recusado com uma mensagem que falava em sedes, a quem operava a sede. O dono
decidiu que o coordenador vê, cria e edita coordenadores das sedes dele. Ao mesmo tempo, a
revisão de segurança bloqueou a versão de 04/11: quem criava via o código na tela e podia
entrar como o colega, ou criar conta com um e-mail que não era dele.

- **Vê** quem tem ao menos uma sede em comum (`podeVerCoordenador`); **edita** quem está
  inteiro nas sedes dele (`podeGerirCoordenador`): nome, sedes dentro das dele e inativar. O
  que também opera outra sede aparece só para consulta.
- **O código de coordenador vai só para o e-mail da pessoa** quando quem pede é um
  coordenador: a resposta não traz o código. Envia antes de gravar, então uma falha de envio
  mantém a senha de quem a tinha. Na promoção a senha já caiu ao salvar: se o envio falhar, a
  tela diz que a pessoa não entra até receber um código. Sem envio configurado, recusa.
  Administrador e código de supervisor seguem como eram.
- **Promover supervisor a coordenador agora pode**, e a pessoa entra de novo pelo código no
  e-mail: sem isso, bastava criar supervisor, ver o código na tela, entrar e se promover.
- **Qualquer saída do perfil supervisor apaga a senha**, para qualquer destino e por qualquer
  autor, inclusive o administrador: o código de supervisor aparece na tela do coordenador,
  então a senha pode ser dele. Quem entra pelo Google não é afetado.
- **Toda gravação de conta só vale se ela não mudou desde a leitura** (`atualizarSe`, no
  contrato do `DataSource`; a resposta é 409): código, senha e edição, inclusive a comum. A
  revisão de segurança bloqueou duas versões desta correção: com pedidos simultâneos, o código
  de supervisor voltava na tela de quem promovia, a senha sobrevivia à promoção, e renomear em
  paralelo desfazia uma inativação do administrador. Reativar também derruba a sessão. A
  leitura é a do servidor no próprio pedido: quem deixa um formulário aberto e salva depois
  ainda grava por cima, porque a tela não manda a versão.
- **Continua do administrador**, porque daria para entrar como o colega: trocar o e-mail de
  um coordenador (o código iria para outra caixa) e tirar o perfil dele (o código voltaria na
  tela). Reativar e excluir também.
- O perfil não vem mais marcado ao criar: com "Supervisor" já escolhido, quem queria um
  coordenador salvava outra coisa sem perceber.
- **Riscos que ficam, aceitos pelo dono:** sem limite de domínio, dá para criar conta com
  e-mail pessoal, que sobrevive à saída de quem criou; quem inativa ou zera a senha de um
  colega atrapalha, sem entrar como ele. Dois coordenadores das mesmas sedes podem se editar:
  quem tira uma sede do outro deixa de ser alcançado por ele, e só o administrador desfaz. Não
  há limite de envios de código. A lista de consulta traz, na resposta da API, sedes fora do
  alcance e o estado de acesso do colega, sem segredo. A sessão copiada continua valendo até a reconferência de 1 h
  também para cadastrar. O histórico não diz quem criou quem: `criado_por_id` só se vê no banco.

Arquivos: `lib/permissions.ts`, `services/usuariosService.ts`, `services/erros.ts`,
`lib/datasource.ts`, `lib/firebaseClient.ts`, `lib/memoryStore.ts`, `lib/googleSheetsClient.ts`,
`lib/historico.ts`, `lib/api.ts`, `lib/email.ts`, `lib/emailConfig.ts`,
`lib/emails/conviteAcesso.ts`, `app/api/usuarios/[id]/codigo/route.ts`,
`app/api/auth/primeiro-acesso/route.ts`, `app/(app)/usuarios/page.tsx`,
`components/CrudManager.tsx`, `testes/coordenador-supervisores.test.ts`,
`testes/datasource-contrato.test.ts`, `testes/usuarios-tela.test.ts`,
`testes/usuarios-formulario.test.ts`.

---

## 2026-11-04 — Serviço eventual conta na ocupação

Relato da coordenação: quatro pessoas ficam com detector de metal nas provas, quartas e
sextas, e "é como se estivessem no limbo": o lançamento ficava só na tela de Serviços
eventuais, e o mostrador não mudava. Agora entra na ocupação do Dia e da Semana, no Painel,
no Panorama e no resumo enviado ao Chromos, e, com categoria de apoio, no indicador de Apoio.

- **Conta o que a pessoa não tinha com tarefa** (`eventuaisForaDasTarefas`). Somar direto
  contaria em dobro: nos lançamentos de produção, 28% dos minutos caíam em horário com
  bloco. Com início e fim, **o horário manda sobre o tempo digitado**: o formulário nasce
  com 0 e não confere um com o outro, e a primeira versão, reprovada pelo auditor, fazia o
  eventual sumir ou virar sobrecarga. Sem horário, entra o tempo digitado. Sem pessoa, não
  é ocupação de ninguém.
- **No Apoio entra o tempo inteiro**, mesmo sobre tarefa: é a hora que foi para o outro
  setor, e o que justifica contingente. Tarefa e eventual de apoio na mesma hora somam os
  dois, limitados a 100%.
- **Dia só com eventual entra na média se a escala mandar trabalhar** (decisão do dono). Em
  folga e feriado, soma as horas sem somar a jornada: 1 h no sábado de quem é de segunda a
  sexta derrubava uma semana cheia para 85%. Tirar todo dia sem bloco também errava: 3 dias
  cheios + 2 só no detector davam 167%. Custo aceito: 1 h de eventual num dia útil sem
  agenda dá ocupação baixa e ociosidade alta nesse dia, e uma sede sem agenda pode aparecer
  com folga no Panorama.
- **Só eventual em folga ou feriado mostra só as horas**, no Dia e na Semana, sem %, selo
  ou ociosidade: "Subutilizado, 12%" sobre 1 h feita num sábado inventava uma cobrança.
- **Em dia ausente, o eventual não conta em tela nenhuma** (`semAusentes`): a célula da
  Semana dizia "Falta", e 1 h nesse dia criava um dia na conta do Painel (93% × 52%).
- **Teto de 1.440 minutos por lançamento e por pessoa e dia**, também no que já está
  gravado: um erro de digitação levava o resumo do Chromos a 20.845%. Hora impossível e
  horário invertido são recusados (produção conferida: nenhum dos 25 lançamentos cai aí).
  Com início e fim, o tempo gravado passa a ser o do horário, para a lista mostrar o
  número que conta. Sem início e fim, tempo zero é recusado: gravava e o mostrador não
  mudava, a queixa original. O formulário deixa de exigir o tempo quando há horário.
  Data, tipo e campo com tipo errado são recusados com erro de validação, não com 500.
  Criar e editar só aceitam os campos do formulário: dava para forjar `criado_por` num PUT,
  e `supervisor_id` não muda depois de criado.
- **Risco que fica:** o coordenador é a fonte do número. Com valores críveis (2 h de
  eventual por dia e por pessoa), a ociosidade de uma sede de teste foi de 130 h para 10 h,
  e nenhum teto pega isso. O mesmo vale para o Apoio: 8 h com categoria de apoio sobre um
  bloco de 8 h levam o indicador a 100% sem mexer na ocupação. O histórico guarda quem
  lançou e quais campos mudaram, não sede, pessoa, data nem minutos: apagado o lançamento,
  não sobra o número. Dá para lançar em mês fechado e em data futura. Vale olhar o peso do
  eventual por sede.
- O resumo do funcionário mostra "Eventual lançado" e "Fora das tarefas (já somado)": sem
  isso, a ocupação subia sem bloco que explicasse, ou não subia depois de lançar sobre
  tarefa, e a pessoa achava que não tinha entrado. "Tempo planejado" do Painel e o gráfico
  por sede incluem o eventual; a impressão libera só com eventual, o CSV segue só de tarefas.
- O supervisor abre a Rotina e agora recebe os eventuais para o mostrador, então a rota
  devolve a ele só quem, quando e quanto, de um período real de até 7 dias. Os feriados
  também vão por lista positiva, sem o e-mail de quem criou. Descrição e observação são
  texto livre, e o formulário avisa que saúde e atestado vão por Ausências.
- O resumo enviado ao Chromos muda de significado sem mudar de formato: quem consome esses
  números precisa saber que agora incluem o eventual.
- A tela prometia que imprevistos "calibram a folga", e nenhum código fazia isso: saiu.
- Contam também imprevisto e eventual em intervalo ou fora da jornada.

**Ainda não faz:** as tarefas daquele horário continuam pendentes, sem o motivo; o eventual
não aparece como bloco na agenda; "Tempo livre" do painel de Cobertura, a Central e o aviso
de sobrecarga ao soltar uma tarefa não o enxergam, nem o "Gerar o dia", então o sistema pode
propor essa pessoa naquele horário; e os blocos que a pessoa tem em outra sede no mesmo dia
não descontam, porque a tela só lê a sede aberta (o Painel de todas as sedes já diferia
antes). O dono escolheu começar só pelas horas. O mesmo lançamento sem horário digitado duas
vezes soma. Sábado com jornada própria dá % diferente no Dia e na Semana (já era assim com
bloco). O resumo do Chromos demora a refletir: 5 min em memória, 30 min no banco, 24 h em
mês fechado.

Publicado antes do fim da auditoria independente, a pedido do dono. Revisão de segurança:
libera com ressalvas (as acima, mais id com barra e descrição enorme, que dão erro 500 sem
expor segredo, e Painel e Panorama recebendo mais campos de ausência do que usam).

Arquivos: `lib/calculations.ts`, `lib/resumoExecutivo.ts`, `services/resumoExecutivoService.ts`
(cache v3), `services/servicosEventuaisService.ts`, `app/api/servicos-eventuais/*`,
`app/api/feriados/route.ts`, `components/agenda/OccupancySummary.tsx`,
`components/agenda/SemanaGrid.tsx`, `app/(app)/rotinas/*`, `app/(app)/dashboard/page.tsx`,
`app/(app)/panorama/page.tsx`, `app/(app)/eventuais/page.tsx`,
`docs/03-regras-de-negocio-e-calculos.md`, `testes/eventuais-ocupacao.test.ts`,
`testes/eventuais-telas.test.ts`.

---

## 2026-11-04 — Coordenador cria coordenador

Pedido do dono: coordenador pode criar outros coordenadores, mas não editar nem excluir.

- **Cria só nas sedes dele** (`podeCriarCoordenador`): nunca "Geral", nunca sede fora do
  alcance, nem por sede adicional. Quem foi criado com uma sede não cria com outra, então a
  cadeia não amplia nada. Administrador segue fora do alcance.
- **Depois de criar, só acompanha** (`criouCoordenador`): vê na lista os que criou e gera o
  código de primeiro acesso enquanto a pessoa não tem senha. Gerar código apaga a senha, e
  depois disso seria entrar como o colega. Coordenador que ele não criou não aparece.
- Coluna nova `usuarios.criado_por_id`, vinda da sessão e fora do corpo aceito. Contas
  anteriores não têm, e por isso nenhum coordenador existente passa a ser alcançado.
- **Limitações:** quem entra só pelo Google não tem senha, então o criador ainda poderia
  gerar código para ele. E-mail errado no cadastro, só o administrador corrige. A conta criada
  não some quando o criador sai: quem tira é o administrador.

Publicado antes da revisão de segurança, a pedido do dono.

Arquivos: `lib/permissions.ts`, `services/usuariosService.ts`, `lib/schema.ts`,
`types/Usuario.ts`, `app/(app)/usuarios/page.tsx`, `app/api/usuarios/route.ts`,
`docs/01-documentacao-funcional.md`, `docs/02-modelo-de-dados.md`, `CLAUDE.md`,
`testes/coordenador-supervisores.test.ts`, `testes/usuarios-tela.test.ts`.

---

## 2026-11-04 — Coordenador cadastra supervisor; coleta de uso; régua única de cobertura

Três itens que sobraram da consulta sobre a tela do dia.

**Coordenador cadastra os supervisores** (decisão do dono: quem cadastra são eles).
Só conta de perfil "supervisor", com TODAS as sedes dentro das que ele opera, e nunca
a própria (`podeGerirSupervisor`). Lista, cria, edita, inativa e gera código. Não
exclui nem reativa; o coordenador "geral" alcança todas as sedes; qualquer domínio de
e-mail serve. Supervisor com uma sede fora do escopo só o administrador gerencia.

A segurança revisou **antes** do código e bloqueou o desenho, por defeitos que só o
administrador alcançava até aqui. Corrigidos no serviço, para todos os perfis:
- o corpo do PUT era copiado para o cadastro: dava para gravar `id`, `senha_hash` e
  `versao_sessao` de outra conta e virar administrador na reconferência. Agora é lista
  positiva, e campo fora dela dá 422;
- e-mail único entre todas as contas, ativas ou não, em qualquer caixa. Login com duas
  contas ativas no mesmo e-mail não entra (produção conferida: nenhuma duplicada);
- mudar perfil, e-mail, sede ou inativar derruba a sessão e mata o código pendente, que
  antes sobrevivia a uma promoção;
- a API não devolve mais segredo: lista positiva de campos (o PUT devolvia `senha_hash`);
- coordenador e administrador são relidos do banco nestas rotas, porque um rebaixado
  teria até 1 h de cookie; conta inativa não recebe código; o nome é escapado no e-mail.

Riscos que ficam, todos no histórico com o e-mail de quem fez:
- o coordenador pode entrar como o supervisor: vê o código, ou troca o e-mail dele por
  um próprio e entra pelo Google; gerar código também apaga a senha da pessoa;
- com qualquer domínio de e-mail, pode dar acesso a quem não é da empresa, e a conta
  continua depois que ele sai. Ao desligar um coordenador, revise o histórico de usuários;
- "não reativa" só barra a conta antiga: dá para recriar a pessoa com outro e-mail;
- uma sessão aberta só cai na reconferência, em até 1 h.

**Coleta de uso por 14 dias** (05 a 18/11, `lib/usoTelas.ts`). Ninguém sabia quais telas
são abertas. Anota "esta tela foi aberta hoje", por perfil e sede, de coordenadores e
supervisores: **sem pessoa, sem hora e sem contagem** (decisão do dono). Desliga sozinha
na data; os dados só saem por script, e a coleção e o código saem depois da análise,
até 19/12. **Nada apaga sozinho:** o apagamento é tarefa, não automatismo. Fora do
histórico, para poder sumir inteira. Em sede com um coordenador só dá para deduzir quem
é, então não serve para avaliar ninguém, e os usuários foram avisados antes do início.
O resultado por sede não vai para este diário, que é público. Portão da doutrina: não
é superfície, e o gatilho de aposentadoria é a data no código.

**Régua única de cobertura.** O painel de Cobertura da Agenda ordenava por ociosidade e
a Central conferia requisitos, conflito e carga: o painel oferecia primeiro quem a
Central recusaria. Agora os dois usam `lib/redistribuicao.ts`, e o painel olha a equipe
toda, sem os filtros da tela. Quem tem alerta continua na lista, em grupo separado e
com o motivo na opção, porque cada alerta dá numa coisa no "Mover": conflito pede
autorização, sobrecarga só avisa depois e requisito é recusado. O auditor reprovou a
primeira versão, cujo rótulo prometia autorização para todos.

Arquivos: `services/usuariosService.ts`, `lib/permissions.ts`, `app/api/usuarios/*`,
`app/(app)/usuarios/page.tsx`, `lib/usoTelas.ts`, `services/usoTelasService.ts`,
`app/api/uso-telas/route.ts`, `lib/useRegistrarTela.ts`, `lib/redistribuicao.ts`,
`components/agenda/CoberturaPanel.tsx`, testes `coordenador-supervisores`, `uso-telas`,
`redistribuicao`.

---

## 2026-11-04 — Central: leva a sede junto, confere o cadastro e diz o que foi feito

Três defeitos achados na consulta sobre a tela do dia (nota no vault), medidos em
produção antes de mudar.

**1. A Central perdia a sede.** Ela deixa escolher a sede, mas os links iam para
`/rotinas` e `/acompanhamento` sem nada, e a tela abria na primeira sede da lista:
quem via "o dia não foi montado" numa sede podia gerar o dia em outra. A maioria dos
coordenadores opera mais de uma. Agora o link leva `?sede=`, e a tela só aceita a
sede se ela estiver na lista da pessoa (`lib/sedeDaTela.ts`); a escolha feita na
própria tela vence. A sede com que se chegou vale enquanto a tela estiver aberta,
porque o menu tira o parâmetro, e o "Confirmar realizados" da Rotina a leva junto.
Os links para Funcionários, Tarefas e Feriados não mudaram: não escrevem no dia.
Continua: quem sai para outra tela pelo menu perde a sede, como sempre foi.

**2. "O dia está em ordem" sem conferir o cadastro.** A Central não olhava o painel
de Pendências. A regra saiu do componente para `lib/pendencias.ts`, a mesma para os
dois. Medido em produção, a maioria das sedes tem diárias fora da agenda todo dia,
então como ação a Central nunca sairia dela:
- **crítica fora da agenda** vira decisão ("atenção") e fica até alguém resolver, o
  que em algumas sedes é crônico. Crítica letiva em sede **sem calendário** não
  entra: ninguém sabe se hoje tem aula, e alocar não resolveria;
- **diária fora da agenda** não vira decisão, mas troca o título para "Sem exceções
  abertas" e diz quantas são;
- **sábado** não confere, porque a rota é parcial e tudo fora dela pareceria falta.
  Domingo também. O título é o mesmo "Sem exceções abertas";
- **periódicas ficam só no painel**: o vencimento leria 31 dias de blocos a cada
  abertura. Hoje não há nenhuma em produção;
- só lê as tarefas da sede quando não há decisão antes, para não pagar a leitura em
  dia de falta (dois testes antigos de custo pegaram a primeira versão).

**3. Confirmar não dizia o que aconteceu.** A tela trocava para a próxima exceção em
silêncio. Agora aparece quem assumiu o quê, em que horário e o que foi remanejado. A
recusa de uma proposta velha também passou a aparecer: o erro ficava dentro do cartão
da proposta e sumia com ele.

Arquivos: `services/centralDiaService.ts`, `components/CentralDoDia.tsx`,
`lib/pendencias.ts`, `lib/sedeDaTela.ts`, `components/agenda/PendenciasPanel.tsx`,
`app/(app)/rotinas/useRotinaData.ts`, `app/(app)/acompanhamento/page.tsx`,
`testes/central-sede-e-pendencias.test.ts`.

---

## 2026-11-04 — Transferir também para outro setor, fora das sedes

Pedido da coordenação: a pessoa foi para um setor que não é sede (a cantina) e o
"Transferir" só listava sedes; o caminho que sobrava era "Desligar", e a lista
mostrava "Desligado". Agora a lista do modal, que passou a se chamar "Para onde",
termina em **"Outro setor (fora das sedes)"**, que abre o campo "Qual setor".

- Encerra a ficha com o mesmo motivo "Transferência" (o SGCP já o conhece) e guarda
  a rota como posto vago; vaga no SGCP desmarcada por padrão, como entre sedes.
- **Não nasce ficha nova**: a pessoa sai do Orkestria. Por isso basta operar a sede
  de origem. A lista mostra "Transferida para Cantina em dd/mm".
- Campo novo `transferido_setor`, texto de até 60 caracteres, só gravado pelo
  "Transferir". Não há cadastro de setores: seria mais uma lista para manter, e
  este nome só aparece nesse selo. Por ser texto livre, não vai para o supervisor,
  como o motivo do desligamento.
- Portão da doutrina: elimina o desvio pelo "Desligar" e o selo falso de
  desligamento. Não cria tela nem botão, só uma opção no select que já existia.
- Revisão: o destino (setor ou sede) passou a ser gravado **junto** com o
  encerramento e antes do SGCP; em duas escritas, uma falha na segunda deixava a
  ficha encerrada sem destino e sem conserto. `validarDesligamento` passou a recusar
  data impossível ("2026-13-45") e mais de 1 ano à frente, que deixavam a pessoa ativa
  e sem poder ser desligada de novo; o passado fica livre, porque registrar saída
  antiga é uso real (decisão do dono). Setor digitado errado não tem conserto pela
  tela, como a data.

Arquivos: `services/funcionariosService.ts`, `app/api/funcionarios/[id]/transferir/route.ts`,
`app/api/funcionarios/route.ts`, `app/(app)/funcionarios/page.tsx`, `types/Funcionario.ts`,
`lib/schema.ts`, `docs/02-modelo-de-dados.md`, `testes/transferir.test.ts`.

---

## 2026-10-28 — Agenda: botão "+ 1 hora" para tarefa extra

Pedido da coordenação: "como crio um horário 17 às 18 / 18 às 19?" — tarefa
extra depois do expediente. O sistema já aceitava (soltar fora do horário abre
a caixa de autorização; hora extra é decisão de quem assina), mas a grade da
agenda terminava na maior saída das pessoas da tela, e não havia vazio onde
soltar. Agora há um botão **"+ 1 hora"** no pé da régua de horários: cada
clique acrescenta uma hora no fim da grade (até 24:00). Depois que a tarefa
extra existe, a grade a inclui sozinha. Cogitou-se deixar a grade sempre até as
22:00; o dono preferiu o botão — a agenda do dia a dia não ganha horas
listradas vazias. O trecho depois da saída aparece listrado como fora do
expediente, como já era.

Arquivo: `components/agenda/AgendaGrid.tsx`.

---

## 2026-10-27 — Transferir de sede, desmarcar o realizado e o sábado no "Gerar o dia"

**Transferir** (botão próprio ao lado do "Desligar" — "fica muito ruim no
desligar"). Um passo para o que eram dois:
- encerra a ficha de origem como desligamento com motivo "Transferência" (a rota
  fica como posto vago; **vaga no SGCP desmarcada por padrão**, decisão do dono);
- cria a ficha no destino copiando nome, matrícula, empresa, horário, escala e
  sábado; lá a coordenação escolhe o posto pelo "Assume o posto de";
- campos novos `transferido_para` (na origem) e `transferido_de` (na nova), só
  gravados pelo "Transferir". A lista mostra "Transferida para X em dd/mm".
- Quem transfere precisa operar as DUAS sedes (o administrador, qualquer uma).
- Revisão de segurança: BLOQUEIA na primeira versão — com outra ficha ativa de
  mesma matrícula e empresa diferente, a origem era desligada e a ficha nova
  recusada (transferência pela metade). A conferência prévia passou a usar a
  mesma régua do cadastro; tudo que pode recusar é conferido antes de gravar.
  LIBERA COM RESSALVAS: duplo envio simultâneo não é atômico; com data futura
  a pessoa fica ativa nas duas sedes até a data; `transferido_*` aparece ao
  supervisor (não é dado sensível).

**Desmarcar o realizado** (Acompanhamento, botão "Desmarcar" no registro):
"quando marca feito não tem como voltar atrás, daí não posso desfazer a
geração" — o "Limpar o dia" nunca apaga bloco com registro. Apaga o registro e
a tarefa volta a "planejada". Coordenador e supervisor (decisão do dono), com as
travas do registrar: cancelada/remanejada só o coordenador desfaz; tarefa
coberta por colega ("Feita por") não se desmarca por aqui; voltar a ocupar
horário passa pelo `updateRotina`, que recusa cair em cima de outra tarefa.
Revisão de segurança (BLOQUEIA na primeira versão, corrigido): o supervisor
desmarcava o registro do COORDENADOR e relançava por cima — a trava de 19/10 do
registrar contornada pela porta nova. Agora o supervisor só desmarca o que ele
mesmo lançou, de até 7 dias atrás (a janela do "Feita por"); o coordenador
desmarca qualquer um. Ressalva: o histórico guarda quem desmarcou e quando,
mas não o conteúdo do registro apagado (a regra da casa é não criar log à
mão; o decorator registra a exclusão).

**Sábado no "Gerar o dia"**: a rota padrão salva para "seg a sáb" punha o dia de
semana inteiro no sábado de 07:00–11:15 (PQL 1, 31/10: 90 de 166 blocos fora do
horário). Agora, no sábado de quem tem horário próprio de sábado, o item que
não cabe nele é descartado (`fora_do_horario_do_dia`) e o resumo do Gerar diz
qual. Só nesse dia: num dia comum, rota que passa do expediente continua sendo
o dado e o alerta.

**Dados (produção, pedido do dono, com autoria no histórico):**
- PQL 1 e PQL 2: 18 pessoas passaram a seg–sáb com o sábado da referência da
  sede (07:00–11:15, lanche 09:00–09:15);
- PQL 1, 26 e 27/10: registros do realizado e blocos apagados e dias gerados de
  novo pela rota padrão salva (166 blocos cada); 31/10 gerado com a regra do
  sábado (76 blocos);
- a transferência Sul 2 → Pré Sul de 23/10 ganhou os campos `transferido_*`.

Arquivos: `app/api/funcionarios/[id]/transferir/route.ts`,
`services/funcionariosService.ts` (`transferirFuncionario`),
`app/api/execucoes/desfazer/route.ts`, `services/execucoesService.ts`
(`desfazerRegistro`), `lib/projecaoDia.ts`, `services/modelosService.ts`,
`app/(app)/funcionarios/page.tsx`, `app/(app)/acompanhamento/page.tsx`,
`types/Funcionario.ts`, `lib/schema.ts`, `docs/02`; testes em
`transferir.test.ts`, `desfazer-registro.test.ts`, `projecao.test.ts`.

---

## 2026-10-27 — "Assume o posto de" também na edição do funcionário

Pedido da coordenação: a nova funcionária foi cadastrada num dia e só no outro
se soube que ela fica com a rota de quem saiu (desligada, posto vago). O campo
"Assume o posto de" só existia no cadastro novo — o caminho era cadastrar de
novo. Agora ele aparece também na **edição**:

- Se a pessoa **já tem rota**, ela é **trocada** pela do posto (decisão do
  dono: o coordenador escolheu o posto de propósito, "não faz sentido
  recusar"). Sai a rota padrão dela e o que estava só planejado para ela a
  partir da data; o realizado e o passado ficam.
- As travas do cadastro (mesma sede, posto ainda não assumido, ninguém assume o
  próprio posto) mais a data são conferidas **antes** de apagar qualquer coisa
  — uma recusa não deixa a pessoa sem rota.
- Revisão de segurança (BLOQUEIA na primeira versão, corrigido):
  **quem assume tem de estar no quadro** — abrir o cadastro de uma desligada e
  escolher uma colega ativa inativava a colega e dava a rota a quem nenhuma tela
  mostra, sem volta pela tela; agora desligado, inativo, já substituído ou com
  posto extinto não assume. Na edição, a data é **de hoje em diante** (no
  passado a troca apagaria o previsto de dias que já foram). A data precisa ser
  um dia real (`2026-13-45` não é) — também no cadastro novo, que continua
  aceitando data retroativa.
- Risco conhecido: dois salvamentos simultâneos do mesmo cadastro com postos
  diferentes não são atômicos (a conferência e a gravação são passos
  separados); exige duas pessoas editando a mesma ficha ao mesmo tempo.
- A própria pessoa não aparece na lista de candidatos; depois de salvar, a tela
  recarrega a lista (o posto assumido some dos vagos).
- De quebra: o PUT de funcionário gravava `substitui`/`substitui_desde` (que o
  formulário sempre manda) como campos mortos no cadastro, e aceitava `id` no
  corpo — agora os separa, como o POST já fazia.

Arquivos: `app/api/funcionarios/[id]/route.ts`, `services/funcionariosService.ts`
(`assumirPostoNaEdicao`), `app/(app)/funcionarios/page.tsx`,
`components/CrudManager.tsx` (`aoEditar`); teste em
`assumir-posto-edicao.test.ts` (7 casos; 10 mutações mortas).

---

## 2026-10-27 — Feriados e recessos: coordenador também edita

O "Dia do Servidor Público" (28/10) estava cadastrado para **todas as sedes** e
fechou a geração do dia numa sede que trabalhava; o coordenador viu "Hoje a
sede não opera" e não tinha como abrir — a tela era só de administrador (o
cadastro acabou excluído pelo administrador na manhã de 27/10). Decisão do
dono: coordenador cria, edita e apaga **qualquer** feriado, inclusive os de
todas as sedes (a alternativa — só a própria sede, mais uma exceção "minha
sede funciona" — foi apresentada e preterida). Quem mudou fica no histórico de
alterações.

- Rotas `POST /api/feriados` e `PUT/DELETE /api/feriados/[id]`: de "só
  administrador" para administrador e coordenador (`podeEscrever`).
- Menu: "Feriados e recessos" aparece para o coordenador.
- `feriadosService`: só os campos do feriado saem do corpo (antes o objeto
  inteiro era gravado — com o coordenador escrevendo, dava para forjar
  `criado_por` ou gravar campo estranho); a sede é conferida também na edição.
- Revisão de segurança (LIBERA COM RESSALVAS), ressalvas atendidas: só data
  real `AAAA-MM-DD` e **no máximo 62 dias por registro** (um "2027" no lugar de
  "2026" fecharia as 18 sedes por um ano; nenhum feriado de produção passa de 2
  dias); nome é texto de até 120 caracteres; apagar/editar id inexistente é
  recusado (antes o DELETE dizia "ok" e deixava um "excluir" fantasma no
  histórico); a lista mostra **"Alterado por"** — quem teve a sede fechada vê
  quem fechou sem depender do Histórico (que o coordenador comum não lê).
- Risco aceito pelo dono: um coordenador pode fechar um dia válido de todas as
  sedes de propósito; a defesa é o rastro, não uma validação.

Arquivos: `app/api/feriados/route.ts`, `app/api/feriados/[id]/route.ts`,
`components/AppShell.tsx`, `services/feriadosService.ts`; teste em
`feriados-coordenador.test.ts`.

---

## 2026-10-26 — Central: alguém livre em outro horário vem antes da troca

Ressalva da auditoria da troca em qualquer horário, decidida pelo dono: a troca
cedia uma baixa mesmo quando alguém estava **livre** mais tarde. Agora a ordem
é: livre no mesmo horário → **livre em outro horário do dia, sem tirar nada de
ninguém** → só então a troca por prioridade.

- Os horários tentados são onde um buraco começa (a entrada, o fim de cada
  bloco, o fim de cada intervalo), **agora** e o **início da janela da
  tarefa**. "Agora" é o próximo passo da grade (estável por um passo inteiro) e,
  só quando ele não cabe para a pessoa, o minuto exato (o buraco curto em
  andamento: 10:07, livre até 10:40). Com o minuto exato sempre, a proposta
  vencia quando o relógio virava o minuto e o clique era recusado. Os dois últimos vieram da
  auditoria: na primeira versão, quem estava livre desde antes de agora — a
  pessoa ociosa desde cedo, com a falta percebida no meio do turno — ficava
  invisível e a Central cedia uma baixa à toa. Só o que ainda vem; precisa
  caber inteiro (início + tempo previsto) e passar no `validarAlocacao` (janela
  da tarefa, intervalo, expediente, requisitos), com a tarefa de espera (café)
  ignorada no choque. O mais perto do horário original ganha, depois quem está
  mais leve. O fim dos intervalos vem do mesmo leitor da validação
  (`intervalosDoFuncionario`: aceita espaços no CSV e o trio antigo).
- Leitura: saber o que é café custa ler as tarefas da sede. A busca roda
  primeiro sem isso; só relê sabendo se ninguém couber **e** a troca for ler
  essas tarefas de qualquer jeito (prioridade acima de baixa). Tarefa baixa sem
  ninguém livre não lê nada a mais (teste com espião).
- Ressalva: no caminho "livre no mesmo horário" (que já existia) e na tarefa
  baixa, o café ainda não é ignorado — erra para o lado seguro.
- A Central diz "Ninguém está livre às 10:00: Fulano faz às 13:30, num horário
  livre, sem deixar nenhuma tarefa". Confirmar move a tarefa; o servidor exige o
  horário que a tela mostrou, como na troca.
- Testes: `testes/equipeCheia.ts` (`ocuparResto`) enche o resto do dia das
  pessoas do cenário com tarefa crítica — os cenários da troca deixavam todo
  mundo livre fora das 10:00, o que não acontece com equipe a ~100%. Quem
  precisa de um buraco declara em `livres`.

Arquivos: `services/centralDiaService.ts` (`livreEmOutroHorario`,
`proporRedistribuicao`); testes em `troca-prioridade.test.ts` (9 casos novos,
4 ajustados; 9 mutações mortas), `troca-prioridade-desfaz.test.ts`,
`equipeCheia.ts`.

---

## 2026-10-26 — Troca por prioridade em qualquer horário

A troca por prioridade da Central do dia (19/10) só procurava quem, **no mesmo
horário** da tarefa de quem faltou, estivesse com prioridade menor. Decisão do
dono: "pode ser qualquer horário". Agora, se ninguém cede no horário da falta,
a tarefa vai para outro horário do dia em que alguém tenha só prioridade menor
somando o tempo — ex.: duas baixas às 13:30 cobrem a alta das 10:00 — e é
**movida para lá** ao confirmar (as cedidas viram "remanejada", como antes).

- Candidatos: o horário da falta e cada início de bloco cedível da pessoa,
  com a duração da tarefa. Cada janela passa pelas mesmas travas (crítica nunca
  é cedida; nada começado ou realizado; média só para crítica/alta) e pelo
  `validarAlocacao` — então a **janela da tarefa** (`janela_inicio/fim`), o
  intervalo e o expediente continuam valendo.
- Ordem: baixa antes de média; quem cede **menos minutos** (uma baixa + tempo
  livre ganha de duas baixas); **mais perto do horário original** (o mesmo
  horário ganha empate); a pessoa mais leve.
- A Central mostra "assume às 13:30 (era às 10:00)". O servidor recalcula a
  proposta ao confirmar e exige que o **horário seja o que a tela mostrou**
  (`inicio_planejado` no corpo do `/api/central-dia/resolver`): duas janelas da
  mesma pessoa podem ceder as mesmas tarefas, e na primeira versão a proposta
  mudava de horário entre a tela e o clique e passava (pego na auditoria). Sem
  o horário no corpo, só vale a proposta no horário original da tarefa.
- Em outro horário, o fim é início + tempo previsto — o mesmo que o
  `updateRotina` grava (antes a tela mostrava o fim pelo tempo visual).
- Efeito colateral bom: a tarefa de quem faltou que **já tinha começado** (e
  ninguém fez) deixava de ser pulada — agora pode ir para um horário que ainda
  vem.

Arquivos: `services/centralDiaService.ts` (`proporTrocaPorPrioridade`,
`resolverProximaExcecao`), `app/api/central-dia/resolver/route.ts`,
`types/CentralDia.ts` (`inicio_original`), `components/CentralDoDia.tsx`;
testes em `troca-prioridade.test.ts` (11 casos novos, 1 revisto; 8 mutações
mortas).

---

## 2026-10-23 — Intervalos de sábado, ausência "Banco de horas" e o texto da vaga no abandono

Pedidos da coordenação, com print da tela:
- **Intervalos (sábado)**, campo novo no cadastro (aparece quando o horário de
  sábado está preenchido). O sábado com horário próprio descontava **zero** de
  intervalo, e o lanche de 15 min (ex.: 09:00–09:15 num sábado 07:00–11:15)
  não tinha onde ser registrado. Agora a jornada líquida, a carga semanal e o
  bloqueio na agenda do sábado usam esse campo; intervalo fora do horário de
  sábado é recusado; o aviso de "sábado acima de 4h sem intervalo" passa a olhar
  o campo. Cogitou-se derivar dos intervalos do dia útil que caem dentro do
  sábado (medido: 5 pessoas, 15 min cada, nenhuma rota afetada), mas o dono
  preferiu o campo explícito — mais fácil de entender para quem preenche.
- **Ausência "Banco de horas (compensação)"**: tipo novo, para não lançar
  compensação como "Outro". O tipo só rotula (lista, agenda, aviso de ausente):
  nenhuma conta do Orkestria usa o tipo da ausência, e nada dela vai para o
  Chromos, onde ficam absenteísmo e benefícios. O servidor ainda aceita
  qualquer tipo (sem lista fechada) — pendência antiga, não mexida.
- **Texto da vaga no abandono**: dizia que "o Chromos já abre a vaga sozinho";
  conferido no código do Chromos, ele só **avisa** e a Coordenação pede a vaga
  por lá. Corrigido no modal do Desligar e nas mensagens do servidor.

Arquivos: `lib/calculations.ts` (`jornadaDoDia`), `lib/validations.ts`,
`types/Funcionario.ts`, `lib/schema.ts`, `app/(app)/funcionarios/page.tsx`,
`types/Ausencia.ts`, `app/(app)/ausencias/page.tsx`, rótulos em
`services/rotinasService.ts`, `app/(app)/rotinas/useRotinaData.ts`,
`components/agenda/SemanaGrid.tsx`; `lib/desligamento.ts`,
`services/funcionariosService.ts`; `docs/02`; testes em `intervalos.test.ts`.

---

## 2026-10-23 — Funcionários × Quadro da Infra (Chromos): divergências e "Vincular"

O Chromos é quem sabe quem entra, sai e muda de sede na Infra. A tela
**Funcionários** passa a mostrar, acima da tabela e **só quando existe alguma**,
as divergências da sede aberta contra o Quadro (só função ASG):
- **Desligado no Quadro, ativo aqui** → "Desligar" abre o fluxo de sempre com a
  data de lá preenchida. Nada desliga sozinho.
- **Sem vínculo** (sem matrícula) → sugestões do Quadro **da mesma sede** com o
  nome conferindo; "É FULANO" grava a matrícula e a empresa **de lá** (o
  cliente só manda os ids). Rota `POST /api/quadro-infra/vincular`.
- **Em outra sede no Quadro** (só o código da sede), **matrícula que não
  confere** (nenhum dado de lá) e, depois de todos vinculados, **no Quadro sem
  cadastro aqui**.

Quem vê: coordenador (uma sede por vez, das dele) e administrador. Doutrina:
elimina a conferência manual de quem saiu (e a rota gerada para quem já não
está); é manutenção de cadastro, fora da Agenda; **some quando as divergências
chegam a zero** ou se a integração não estiver configurada; derivado do Quadro.

Segurança (revisão antes de codar): o vínculo só vale com **matrícula + nome
conferindo** — a matrícula é digitável, e sozinha deixaria um coordenador ler
sede e desligamento de alguém de outra sede. A **matrícula passou a ser única**
(por empresa); `empresa` (campo novo) só muda pelo Vincular, e trocar a
matrícula à mão a apaga. Falha do Chromos chega à tela com mensagem fixa. O
Quadro fica 10 min em memória, já reduzido aos 8 campos do contrato.
Mapa de sedes: código sem espaços, com DT→DT1, BN→BEN, CES→CESIU; sede sem
código, ou duas que caem no mesmo código, ficam sem Quadro.

"Nome conferindo" tem duas réguas:
- **Na mesma sede:** basta o primeiro nome quando o cadastro só tem ele — 110
  dos 148 ativos estão assim ("Aurilene"). É seguro porque tudo o que aparece já
  é da sede de quem pergunta.
- **Para atravessar sede** (desligada ou transferida lá): mesmo primeiro nome,
  e todo nome seguinte DAQUI precisa estar entre os nomes seguintes DE LÁ, com
  pelo menos um por extenso e sem o cadastro ter mais nomes que o Quadro.
- As duas revisões pós-código pegaram furos na versão anterior: "Maria M"
  conferia com qualquer MARIA, e "Joana" + trinta sobrenomes comuns conferia com
  quase toda JOANA da rede.

**Transferência:** um cadastro desligado não segura a matrícula nem o vínculo.
Transferir é desligar numa sede e cadastrar de novo na outra, e o cadastro novo
precisa receber a mesma matrícula (pego na auditoria).

**Riscos aceitos (revisão de segurança):** quem já sabe primeiro nome +
sobrenome + matrícula de alguém de outra sede consegue confirmar a sede atual
ou a data de desligamento dessa pessoa (cada tentativa é um PUT com autor no
histórico; não há limite de pedidos). A unicidade da matrícula não é atômica:
dois "Vincular" simultâneos para a mesma pessoa passariam (os dois ainda
precisam do nome conferindo e da sede do coordenador). As 3 matrículas que já
existiam em produção estão no formato normalizado (só dígitos). Um token
vazado entrega o Quadro ASG da rede inteira: o escopo só existe deste lado —
trocar o segredo nas duas Vercels é a resposta. Com o primeiro nome e a
matrícula, o coordenador confirma a data de desligamento de alguém do Quadro da
**própria** sede (dado da unidade dele). Desligamento futuro (aviso prévio) já
libera a matrícula para outro cadastro — de propósito: é a transferência com
data marcada.

`firestore.rules` entrou no repositório (nega todo acesso direto — igual ao que
já valia em produção) e o `firebase.json` passa a publicá-lo.

Para ligar: `CHROMOS_QUADRO_URL` e `CHROMOS_QUADRO_TOKEN` na Vercel do Orkestria;
o mesmo segredo em `QUADRO_EXTERNO_TOKEN` na do Chromos (rota nova lá,
`GET /api/quadro-externo`).

Arquivos: `lib/quadroInfra.ts`, `services/quadroInfraService.ts`,
`app/api/quadro-infra/*`, `components/funcionarios/DivergenciasQuadro.tsx`,
`app/(app)/funcionarios/page.tsx`, `components/CrudManager.tsx`
(`acimaDaTabela`), `services/funcionariosService.ts`, `types/Funcionario.ts`,
`lib/schema.ts`, `docs/02`, `firestore.rules`, `firebase.json`; testes em
`testes/quadro-infra.test.ts` (36, com os casos de ataque; 18 mutações mortas).

---

## 2026-10-23 — Next 16.4.3 e Vitest 4.1.12 (alertas de segurança)

`npm audit` acusava 3 alertas: Next 16.4.0 (**crítico**: execução remota de
código na otimização de imagem com SVG e em funções `use cache`; e DoS em
Server Actions) e `@vitest/mocker` (moderado, só ambiente de teste). O
sistema não usa `next/image` nem `use cache`, mas a rota `/_next/image`
existe por padrão. Next 16.4.0 → 16.4.3 (só o lock; a faixa `^16.4.0` já
cobria) e vitest `^4.1.10` → `^4.1.12`. A 16.4.3 saiu no mesmo dia: assinatura
do registro e procedência (GitHub Actions, SLSA) conferidas com `npm audit
signatures`. `npm audit`: 0.

Arquivos: `package.json`, `package-lock.json`.

---

## 2026-10-23 — Categoria = módulo da capacitação; Apoio Pedagógico na métrica de apoio

**Dados (produção, com autoria `capacitacao-23-10-2026` no histórico):** a
categoria da tarefa passou a ser o **módulo** do programa de capacitação ASG.
- Categorias novas com id fixo: `modulo_m01`…`modulo_m08`, `modulo_m10`…`modulo_m12`
  e `apoio_pedagogico`. As antigas (c1–c8 e "Setor Pedagógico") foram
  desativadas, não apagadas. "Apoio a outro setor" ficou como estava.
- **1.634 tarefas reclassificadas.** As tarefas do M09 (apoio a alunos) foram
  para **Apoio Pedagógico**: só a ação de cuidar ou acompanhar aluno. A
  limpeza perto de aluno ficou no módulo da limpeza. O backup das categorias
  anteriores ficou fora do repo.
- Os 4 requisitos do programa foram cadastrados: RDC 216, bebedouros, NR-35 e
  primeiros socorros.

**Métrica:** o Apoio Pedagógico "segue a mesma linha" do apoio a outro setor,
sem se fundir com ele.
- **No Painel:** o KPI "Apoio a outro setor" passa a somar os dois e mostra a
  parte pedagógica no detalhe.
- **No resumo do Chromos:** `apoioOutroSetorPct` **passa a incluir** o
  pedagógico (muda o significado do número), e entra o campo aditivo
  `apoioPedagogicoPct`.
- O id do cache virou `v2_<de>_<ate>`, para não servir o formato antigo.
  Mudou o corpo do resumo? Suba a versão.

Arquivos: `lib/calculations.ts` (`CATEGORIA_APOIO_PEDAGOGICO`),
`lib/resumoExecutivo.ts`, `services/resumoExecutivoService.ts`,
`app/(app)/dashboard/page.tsx`, `lib/memoryStore.ts` (seed),
`types/CacheResumo.ts`; testes em `resumo-executivo.test.ts` e
`cache-resumo.test.ts`.

---

## 2026-10-22 — Leituras: cache do resumo do Chromos, Histórico por tabela e Panorama

Levantamento no console do Firebase (Firestore › Uso): 172 mil leituras em 24 h
(≈ US$ 0,10/dia no Blaze), com picos de ~40 mil numa hora — um deles às 23 h,
fora do expediente. O tamanho bate com o resumo que o Chromos pede ao abrir e a
cada período trocado: **~9,5 mil leituras por pedido** (as 8.518 rotinas do mês
de todas as sedes, 879 execuções, 149 funcionários), e o cache em memória de 5
min não passa de uma instância da Vercel para outra. Sem o log da Vercel não
dá para provar a hora a hora; o padrão bate.

- **Cache do resumo no banco** (`cache_resumo`, tabela nova; docs/02): a
  primeira geração calcula e guarda; as seguintes custam **1 leitura** — 30 min
  no mês aberto, 1 dia em período já fechado. Dado derivado: fica fora do
  histórico de alterações (`lib/historico.ts`, `SEM_HISTORICO`). Cache ilegível
  ou banco instável não derrubam o resumo: recalcula.
- **Histórico por tabela**: pede ao banco só os mais recentes, como já fazia
  sem filtro (o histórico de rotinas passa de 20 mil linhas). Índice composto
  novo em `firestore.indexes.json` (`historico`: tabela + criado_em); **até ser
  publicado**, a consulta é recusada pelo Firestore e a rota cai no jeito
  antigo — nada quebra.
- **Panorama**: os parâmetros de todas as sedes numa chamada
  (`/api/parametros?resolvidos=1&sedes=…`), com uma leitura da tabela em vez de
  uma por sede (~240 → ~11 por abertura para quem vê as 22). Só as sedes que a
  sessão alcança.

Testes: `cache-resumo.test.ts`, `parametros-sedes.test.ts` e um caso novo em
`historico-leituras.test.ts`; 9 mutações, todas mortas. Regras do Firestore
bloqueiam todo acesso de cliente (só o servidor lê), então o cache não fica
exposto.

Para fazer uma vez: `firebase deploy --only firestore:indexes` (ou criar o
índice no Console). Arquivos: `services/resumoExecutivoService.ts`,
`types/CacheResumo.ts`, `lib/{schema,memoryStore,historico}.ts`,
`app/api/historico/route.ts`, `firestore.indexes.json`,
`services/parametrosService.ts`, `app/api/parametros/route.ts`,
`app/(app)/panorama/page.tsx`, `docs/02-modelo-de-dados.md`, `CLAUDE.md`.

---

## 2026-10-22 — Rotinas e execuções: período obrigatório, até 62 dias

Achado pré-existente da revisão de segurança de hoje: `GET /api/rotinas`
aceitava qualquer `de`/`ate`, de qualquer perfil — inclusive o supervisor.
`?de=0000&ate=9999` devolvia o histórico inteiro da sede (o administrador sem
`?sede`, de todas); no Firestore, cada documento é leitura paga. `GET
/api/execucoes` era pior: `de`/`ate` opcionais, e sem os dois a consulta caía
em `listar` — a coleção inteira. Painel e Produtividade com o "De" apagado
mandavam `?de=&ate=X`, que lia tudo até hoje.

Agora as duas rotas exigem o período, de **datas reais** (2026-02-30 não
passa), com `de` ≤ `ate` e **no máximo 62 dias**; fora disso, 400 antes de
tocar o banco. A virada `9999-12-31 + 1 = "10000-01-01"` (que ordena antes
como texto) também é recusada. 62 porque o maior uso legítimo é o mês dos
Relatórios e os 31 dias de histórico da Agenda; sobra folga para dois meses no
Painel. Todos os chamadores já mandavam `de` e `ate`.

- `lib/dateUtils.ts`: `dataReal`, `diasDoPeriodo` e `MAX_DIAS_PERIODO` — a
  ideia da ficha da semana (cada dia real, o laço termina em `ate`), extraída.
  A rota das fichas ainda tem a versão própria, fora deste ramo.
- **Painel, Produtividade e Panorama** (datas livres): com período inválido a
  tela nem pede (chave nula no SWR; `useDasSedes` aceita `query` nulo) e mostra
  o aviso no lugar dos números. Antes, o SWR repetia o pedido recusado a cada
  nova tentativa, e com o `keepPreviousData` a tela seguiria exibindo o período
  anterior sob as datas novas. Os filtros ficam; Imprimir/CSV desabilitam.

Conferido na tela (modo memória): o aviso no Painel, na Produtividade
(invertida) e no Panorama; apagar o "De" do Painel não dispara requisição
nenhuma. Testes das duas rotas vermelhos sem a correção. Revisão de segurança
pedida para cada etapa.

Arquivos: `app/api/{rotinas,execucoes}/route.ts`, `lib/dateUtils.ts`,
`lib/useDasSedes.ts`, `app/(app)/{dashboard,produtividade,panorama}/page.tsx`,
`testes/periodo-consultas.test.ts`.

Na revisão da versão integrada (segurança: libera com ressalvas), duas
ressalvas corrigidas antes de subir, a pedido do dono:

- **Teto de 31 dias sem sede** (`MAX_DIAS_SEM_SEDE`, `tetoDoPeriodo`): quem vê
  todas as sedes e não escolhe uma lê as 17 de uma vez — 62 dias davam dezenas
  de milhares de leituras num pedido. Com sede, continua 62. Painel,
  Produtividade e Panorama usam o mesmo teto e avisam antes de pedir.
- **Relatórios com o mês apagado**: gerava `-01`/`-NaN`, as rotas recusavam e a
  tela ficava sem aviso; agora não pede e diz "Escolha o mês do relatório.".

Conferido na tela (modo memória): os dois avisos, sem nenhum pedido disparado.

Integrado ao `main` junto com a sessão de 7 dias e a visão semanal (o
DIARIO foi o único conflito; as telas mantêm os parâmetros por sede). Veio
junto `testes/sede-extra-telas.test.ts`, de um ramo de 20/10 cuja correção já
tinha entrado por outro caminho — o teste passa contra o código atual.

---

## 2026-10-22 — Login de 7 dias, relendo o cadastro a cada hora

Pergunta do dono: "o Orkestria não mantém conectado?". O login durava 12 h
fixas a partir da entrada, mesmo usando. Agora (`lib/session.ts`, `lib/api.ts`):

- **Teto de 7 dias desde o login** (decisão do dono) e 7 dias de inatividade —
  como os dois são iguais, a renovação não estica o prazo: **é um login por
  semana**, sem queda no meio do expediente. Renovar nunca reinicia o teto —
  sem ele, um cookie copiado se renovaria para sempre.
- **Reconferência a cada 1 h:** a primeira chamada depois de 1 h relê o
  cadastro (`comSessao`). Desativado, apagado, perfil desconhecido, e-mail
  trocado ou senha trocada em outro aparelho → 401 e cookie apagado. Perfil e
  sedes vêm do banco: rebaixar alguém ou tirar uma sede extra vale em até 1 h
  (antes, só no próximo login), já na requisição que renova.
- **Banco fora na reconferência → 503**, sem apagar o cookie e sem rodar a
  rota: seguir com o token velho tiraria a reconferência de todo mundo.
- **`versao_sessao`** no cadastro (fim do schema; docs/02): sobe ao trocar a
  senha e ao gerar código de primeiro acesso ("esqueci a senha" derruba a
  sessão aberta, inclusive uma copiada). Primeiro acesso e "trocar a própria
  senha" emitem o cookie já com a versão nova — e a troca regrava a partir do
  CADASTRO relido, não do cookie: do contrário, quem foi desativado trocava a
  senha a cada 50 min e ficava dentro até o teto (bloqueio da segurança, com
  prova). Antes de qualquer escrita, a troca confere a `versao_sessao` do
  cookie com a do cadastro: depois do "esqueci a senha" (senha zerada), um
  cookie copiado ainda não reconferido definia senha sem saber a atual e ficava
  com a conta, e o código entregue à dona deixava de valer (2º bloqueio da
  segurança, com prova). Cadastro inativo não troca senha, e `trocarPropriaSenha`
  recebe a versão do cookie e confere de novo na própria leitura (fecha o
  intervalo entre a conferência da rota e a escrita).
- Sessão sem `iat` (só existe em teste que simula a sessão) segue sem
  reconferir; em produção, fecha com 401.
- **`sessaoDoCadastro`** (`lib/permissions.ts`): uma regra só para "pode ter
  sessão" — login, primeiro acesso, Google e renovação. `ativo === true`
  estrito (conferido: os 13 usuários de produção têm booleano).
- Token ganha `iat`, `auth_em` e `sv`; o formato de 12 h é recusado — **todo
  mundo entra de novo uma vez** depois do deploy.

Desenho revisto ANTES de codar pela segurança (7 ajustes obrigatórios, todos
dentro). 35 testes de token, de renovação pelo `comSessao` de verdade e das
portas de login (senha, primeiro acesso, Google, trocar senha)
(`testes/sessao.test.ts`, `testes/sessao-renovacao.test.ts`,
`testes/trocar-senha.test.ts`); 24 mutações nas travas. As duas provas de
ataque da segurança (desativado adiando a reconferência; tomada de conta depois
do "esqueci a senha") rodam contra esta versão e falham, como devem. **O deploy derruba todas as sessões abertas** (formato de token
novo): avisar os usuários que vão entrar de novo uma vez.

Riscos que ficam: server component (layout, início) só confere a assinatura
— **regra: server component não lê dado de negócio só com `obterSessao`**;
perfil e sede podem ficar até 1 h desatualizados; o logout limpa só o
aparelho onde foi feito; trocar o `AUTH_SECRET` derruba todas as sessões.

Arquivos: `lib/session.ts`, `lib/api.ts`, `lib/permissions.ts`,
`services/usuariosService.ts`, `app/api/auth/{login,primeiro-acesso,google,senha}/route.ts`,
`app/api/versao/route.ts`, `types/Usuario.ts`, `lib/schema.ts`, `docs/02-modelo-de-dados.md`.

---

## 2026-10-22 — Visão semanal com totais e as fichas da semana num PDF só

Pedido do dono: melhorar a visão semanal e imprimir as fichas da semana de uma
vez, em vez de dia por dia. Escolhas dele: totais da semana, tarefas na
célula; fichas por dia, só os dias com agenda.

- **Fichas da semana:** botão "Imprimir fichas da semana" na barra da visão
  semanal (mesma regra do "Imprimir fichas" do dia: o supervisor não imprime).
  `GET /api/fichas/pdf?de=&ate=&sede=` (no máximo 7 dias; `?data=` continua) →
  `gerarFichasPdf` com várias datas. As folhas saem por DIA — todas as de
  segunda, depois as de terça —, dia sem nada planejado não gera folha e quem
  está ausente no dia não ganha a folha daquele dia. `montarEntradas` lê o
  período UMA vez, pela consulta composta sede + data (antes, o dia lia as
  rotinas de todas as sedes e filtrava em memória). Cada data tem de ser real
  e o período tem de terminar exatamente em `ate`: 9999-12-31 + 1 dia vira
  "10000-01-01", que ordena antes, e 4 dias viravam uma leitura do histórico
  inteiro da sede (bloqueio da segurança); 2099-02-30 passava no formato.
- **Visão semanal:** coluna "Semana" (dias com tarefa, horas, ocupação média
  da pessoa) e linha "Total do dia" (tarefas, horas, ocupação média de quem tem
  tarefa, quantos em sobrecarga) — as mesmas funções do Painel
  (`ocupacaoPorPessoa`, `resumoDeOcupacao`), respeitando o filtro de turno e
  **sem o dia de quem está ausente** (a ausência não apaga os blocos, e o total
  contava 8 h de quem tinha a célula "Falta" — auditoria). Passar o mouse numa
  célula mostra as tarefas do dia, em ordem de horário. O botão de imprimir só
  aparece se a semana tem bloco que conta (não só cancelados).

Conferido na tela (modo memória): três dias com agenda numa semana de quatro
pessoas → PDF de 12 páginas (o dia vazio ficou de fora); o de um dia, 4. A
auditoria comparou a ficha de um dia antes × depois: idêntica byte a byte.
9 testes novos (`testes/fichas-semana.test.ts`, `testes/semana-grid.test.ts`).

Fica de fora: no celular não há "passar o mouse" — tocar na célula abre o dia,
que já lista as tarefas. Fim de semana de quem não trabalha continua aparecendo
como "— vazio —", e o sábado é medido com a jornada de segunda a sexta (não
pedido agora).

Arquivos: `services/fichaPdf.ts`, `app/api/fichas/pdf/route.ts`,
`components/agenda/SemanaGrid.tsx`, `app/(app)/rotinas/page.tsx`,
`testes/fichas-semana.test.ts`, `testes/semana-grid.test.ts`.

---

## 2026-10-22 — Sede extra: o que ainda caía na sede principal

Um coordenador registrou o mesmo eventual **três vezes** na sede extra dele:
salvava, a lista não mostrava, ele achava que tinha falhado. Estava salvo — a
lista pedia `/api/servicos-eventuais` sem sede, e o servidor (que nunca
agrega) devolvia só a sede **principal**. Os dois repetidos foram apagados a
pedido do dono (backup guardado fora do repo). Varredura das telas que leem
sem `?sede` uma rota com `limitarSedeConsulta`:

- **Serviços eventuais, Feriados, Parâmetros, Períodos letivos:** seletor de
  sede na lista (`porSede`). Em Parâmetros o efeito é real hoje: Benfica, DT1,
  DT2 e Eusébio têm parâmetros próprios e são sede extra de três coordenadores.
- **`CrudManager`:** depois de criar numa sede do seletor diferente da que a
  lista mostra, a lista vai para a sede do registro novo (item global não muda
  a lista) — vale para toda tela com o seletor.
- **Relatórios:** o realizado era pedido sem sede — na sede extra, o
  relatório saía sem nada feito.
- **Painel e Produtividade:** parâmetros (meta de ocupação, desvio) da sede do
  filtro, não da principal. **Panorama:** cada sede com os parâmetros dela.
- Remanejo entre sedes lê sem sede, mas é só do administrador (sem limite).

Conferido na tela (modo memória), coordenador da DT com a Aldeota de extra:
registra eventual na extra e a lista passa para lá com o registro; escolhida a
Aldeota, Relatórios, Parâmetros, Feriados, Períodos letivos e Painel pedem
`sede=christus_ald`, e o Panorama pede os parâmetros de cada sede.

Arquivos: `app/(app)/eventuais/page.tsx`, `components/CrudManager.tsx`,
`app/(app)/{feriados,parametros,periodos-letivos,relatorios,dashboard,produtividade,panorama}/page.tsx`.

---

## 2026-10-21 — "Feita por…": a tarefa de quem faltou fica no nome de quem fez

Pergunta do dono: as tarefas de quem faltou aparecem no Acompanhamento? Elas
apareciam — no nome de quem faltou, sem marca nenhuma — e o "✓ Feita"
creditava a ela. Só o coordenador, pela Central, passava a tarefa para quem
cobriu. Decisão: supervisor **e** coordenador marcam no Acompanhamento.

- **Tela:** cartão e linha de quem tem ausência no dia ganham a marca
  **"Ausente"** (não "Faltou": o supervisor não vê o tipo — LGPD). No lugar do
  "✓ Feita"/"✓ Conforme" (que creditaria a quem faltou) vem **"Feita por…"**:
  um toque no colega e confirmar; nas tarefas com EPI, confirmar é a
  declaração, com os EPIs escritos. O "✗ Não feita" já abre com "Funcionário
  faltou". O coordenador também não vê mais o "Confirmar + EPI"/"Desvio"
  nessas tarefas (o formulário abria em "conforme"): no lugar, "✗ Não feita".
- **Servidor:** `POST /api/execucoes/feita-por` → `registrarFeitaPor`
  (`services/execucoesService.ts`). Só tarefa de quem tem ausência na data,
  planejada, sem registro e já terminada (supervisor: até 7 dias atrás); só
  colega da mesma sede, no quadro e presente. A troca passa por
  `updateRotina` **sem** autorização manual — gênero, requisito, escala e
  intervalo recusam; sobrecarga passa. Tudo o que dá para conferir é conferido
  antes da primeira escrita (EPI inclusive).
- **Colega com tarefa no mesmo horário** (quase sempre — a DT roda a 96%):
  decisão do dono, ele trocou uma pela outra. Vira **remanejada** só a tarefa
  dele que cabe **inteira** na faixa coberta e não é crítica
  (`cedidasNaCobertura`, `lib/calculations.ts` — a mesma regra mostra a lista
  no modal antes de confirmar). A que só encosta fica com ele, planejada, e a
  troca aceita o choque só com ela (`updateRotina` ganhou `ignorarChoqueCom`,
  mais estreito que o `forcar`, num parâmetro interno à parte — no corpo do PUT
  da agenda cai em `CAMPO_NAO_EDITAVEL`). Medido na rota real da DT: 86% das
  coberturas só encostam — o bloco de 06:05–09:00 inteiro virava remanejado por
  20 min cobertos, e dava para o supervisor esconder tarefa longa não feita
  (bloqueio da segurança). Tarefa dele com registro — ou status — recusa.
  **Crítica dele inteira na faixa recusa** (`FEITA_POR_CRITICA`, decisão do
  dono): ficando, o "Fechar o dia" confirmaria as duas no mesmo horário; o
  coordenador decide pela Central.
- **Se algo falhar, tudo volta:** a tarefa ao titular (só se ainda for do
  colega deste pedido), os registros que o pedido gravou (inclusive o que
  ficava quando a falha era ao mudar o status — sobrava um "conforme" no nome
  de quem faltou) e as do colega a planejadas. Se a falha vem antes da troca,
  não apaga registro da coberta (só acharia o de outro pedido).
- **Campo novo `titular_id`** na rotina (fim do schema; docs/02): o dono
  original. Com ele, o supervisor não troca o registro para "não feita" — não
  dá para jogar uma falha no colega que cobriu. O PUT da agenda não o edita.
- **Copiar o dia copia a rotina, não a cobertura:** `semCoberturas`
  (`lib/calculations.ts`) devolve a coberta ao titular, sem o campo nem a nota
  da ausência, e a tarefa que o colega cedeu (remanejada inteira dentro da
  coberta dele) a planejada. Uma função para os dois caminhos de cópia —
  "Repetir o dia" (`duplicarDia`) e salvar como modelo/rota padrão
  (`salvarModelo`, e com ele o "Usar este dia como padrão"). Sem isto, a rota
  padrão gravava a tarefa de quem faltou no nome de quem cobriu, e o "Gerar" a
  montaria assim todo dia. As outras remanejadas seguem fora, como em 20/10.
- **Ninguém credita a quem faltou por outra porta:** o "Fechar o dia"
  confirmava como feitas as tarefas de quem tinha ausência — agora pula e conta
  à parte (`de_ausentes`), conferindo a ausência por funcionário, e a caixa da
  tela já conta sem elas, com o aviso. O supervisor,
  pela porta comum (`/api/execucoes`, `/conforme`), recebe `TITULAR_AUSENTE`;
  o coordenador passa (dia parcial é decisão dele).
- Rotina inexistente e de outra sede dão a mesma resposta (403); corpo que não
  é JSON dá 400.

Desenho revisto ANTES de codar pela segurança (quatro bloqueios: troca sem as
regras da agenda; sobreposição aceita; desfazer sobrescrevendo outro pedido e
EPI descoberto depois; supervisor podendo prejudicar o colega) — todos
incorporados. Na revisão final, segurança bloqueou (o remanejamento sem
limite) e a auditoria reprovou (desfazer incompleto, cópia levando o
`titular_id`, sete mutações sobrevivendo); na segunda volta, a auditoria
achou a cedida sumindo do "Repetir o dia" e as duas a opção interna exposta
no PUT; na terceira, o modelo/rota padrão copiando a cobertura — tudo
corrigido nesta entrega. 33 testes pela rota com o efeito lido do banco; 36
mutações, 35 mortas (a que sobra é a trava de crítica dentro de
`cedidasNaCobertura`, que o servidor recusa antes — ela serve ao modal).

Fica de fora (documentado): se o colega fez de fato (quem afirma é o
supervisor); ausência parcial (a ausência é por dia); dois POSTs simultâneos
ainda podem criar dois registros — e, com colegas diferentes, remanejar as
tarefas dos dois (corrida que já existia; pede id determinístico na execução).
A marca "Ausente" da tela vem de `/api/ausencias?sede=` (sede gravada na
ausência); para quem foi transferido depois dela, a tela não marca — o servidor
ainda recusa o "Feita" do supervisor.

Arquivos: `services/execucoesService.ts`, `app/api/execucoes/feita-por/route.ts`,
`app/(app)/acompanhamento/page.tsx`, `types/RotinaPlanejada.ts`, `lib/schema.ts`,
`docs/02-modelo-de-dados.md`, `lib/calculations.ts`, `services/rotinasService.ts`,
`testes/feita-por.test.ts`, `testes/fechamento-dia.test.ts`.

---

## 2026-10-21 — "Usar este dia como padrão" no lugar de "Preencher dias"

Pedido do dono: *"temos que deixar mais fácil a rota padrão"*. O "⧉ Preencher
dias" abria na cópia de dias, e salvar como rota padrão ficava na segunda tela
("Rotas salvas →"), com caixinhas, dias da semana e a escolha "acrescenta ×
substitui" — que é justamente onde se erra.

Agora o botão é **"★ Usar este dia como padrão"**, com dois caminhos:
- **Rota padrão** — marca os dias da semana (abre com Seg–Sex num dia útil, ou
  só o próprio dia no fim de semana) e este dia passa a ser a rota padrão
  desses dias, **substituindo** a anterior. Sem "acrescenta": cada dia da
  semana tem uma rota só. A tela mostra o que acontece com a rota de hoje
  ("continua igual", "fica só em seg", "sai") antes de salvar.
- **Evento** — guarda o dia com nome; na lista, cada evento tem data e
  "Aplicar". Rotas antigas guardadas sem ser padrão aparecem ali também.
- **A cópia de dias saiu** (decisão do dono): com o dia virando padrão, o
  "⚡ Gerar" monta os outros. (`POST /api/rotinas/duplicar` continua em uso
  pelo "↺ Repetir o dia anterior" — não apagar.)

Por baixo: `usarDiaComoPadrao` grava a camada `Rota padrão · <dias>` e tira
esses dias das camadas padrão antigas — encolhe (mesmos ids, para os dias já
gerados continuarem alinhando) ou apaga a que fica sem dia. Usar de novo nos
mesmos dias regrava a mesma camada com os mesmos ids. Grava a nova antes de
encolher as antigas: se falhar no meio, sobra rota, não falta. Evento e dado
antigo padrão+evento não são tocados. Rota nova: `POST /api/modelos/padrao`
(mesmas travas do `POST /api/modelos`; `dias` só inteiros de 0 a 6).

**Reprovado na 1ª rodada (auditor e segurança), corrigido:**
- **Uma camada apagava a outra.** O id do item corta o nome em 24 letras:
  "Rota padrão · seg, ter, qua, qui, sex" e "… seg, ter, qua, qui" davam o
  mesmo id, e salvar Seg–Sex depois de Seg–Sáb deixava o sábado sem rota.
  Agora a camada usa uma chave curta por conjunto de dias (`padrao-12345`,
  opção `chaveId` do `salvarModelo`), e o `salvarModelo` **recusa** qualquer
  id novo que já pertença a outra camada (`MODELO_ID_COLIDE`) — o furo
  existia também para nomes digitados à mão.
- **Camadas se fundiam ao renomear.** Só a camada criada por este botão é
  renomeada pelos dias que sobram, e só se o nome estiver livre; a salva à mão
  mantém o nome (a tela mostra os dias, não o nome).
- `dias: [null]` virava domingo — a rota recusa o que não for 0–6.

**2ª rodada (auditor e segurança), corrigido:**
- **Beco sem saída:** Seg–Sex → só Seg → Seg–Sex batia na trava de colisão
  (a camada que encolheu para ter–sex guardava os ids de `padrao-12345`), e a
  mensagem pedia "outro nome" num botão sem nome. Camada padrão que vai sair
  inteira (todo item dela só vale em dias marcados) agora pode ceder os ids
  (`podeSobrescrever` do `salvarModelo`); a trava segue para o resto.
- **Falha no meio:** o encolhimento decidia pela camada inteira (dias do 1º
  item); depois de uma falha parcial, um item velho ficava e repetir não o
  tirava. Agora decide item a item, pelos dias de cada um, como a projeção.
- Tela: a rota padrão volta a poder ser apagada (✕ em dois toques); fechar
  volta ao começo; aviso de que dias já gerados não mudam sozinhos (refazer =
  "↺ Desfazer a geração" e gerar de novo).

O "★ Ensinar esta rota" (primeira rota, quando a sede não tem nenhuma)
continua como estava. Passo a passo atualizado (quatro textos citavam o fluxo
antigo; o passo da semana deixou de apontar para o botão, que não é mais dele).

Doutrina: diminui superfície — uma tela no lugar de duas, sai a cópia e sai a
escolha acrescenta × substitui.

Verificado: 14 testes de serviço e rota (efeito no dia gerado, não só o
retorno — inclusive Seg–Sáb→Seg–Sex e Seg–Sex→Seg–Qui), mutações mortas;
tela exercitada no modo demonstração.

Arquivos: `components/agenda/ModalPlanejamento.tsx`, `components/agenda/FiltersBar.tsx`,
`services/modelosService.ts` (`usarDiaComoPadrao`), `app/api/modelos/padrao/route.ts`,
`lib/tutorial/trilha.ts`, `testes/usar-dia-padrao.test.ts`.

---

## 2026-10-21 — Aviso "O Orkestria foi atualizado"

Pedido do dono, no dia dos consertos em produção: quem deixava a aba aberta
continuava rodando o código de antes do deploy e esbarrando em defeito já
consertado.

- Cada build ganha uma versão (`NEXT_PUBLIC_VERSAO` em `next.config.ts`: o
  commit na Vercel, o instante do build fora dela), gravada no código do
  navegador e no do servidor.
- `GET /api/versao` (com sessão, sem banco — zero leitura no Firestore)
  devolve a versão no ar.
- `AvisoAtualizacao` (no `AppShell`) confere a cada 5 min e quando a aba volta
  a ficar visível; versão diferente → modal com "Recarregar agora" e "Depois".
  "Depois" adia 15 min — recarregar não é obrigatório (formulário pela
  metade), mas não some.

Verificado com dois builds de verdade: página aberta na versão A, servidor
trocado pela B sem fechar a página — sem modal com a mesma versão, modal ao
voltar à aba depois da troca, e "Depois" não reabre na hora.

Quem está com a aba aberta AGORA ainda não tem este código: precisa recarregar
uma vez. A partir do próximo deploy, o aviso aparece sozinho.

Arquivos: `next.config.ts`, `app/api/versao/route.ts`,
`components/AvisoAtualizacao.tsx`, `components/AppShell.tsx`.

---

## 2026-10-21 — Sede extra do coordenador nas outras telas (lote)

Mesmo furo dos Serviços eventuais, em mais telas: pediam a lista sem `?sede`,
e a API devolve ao coordenador só a sede **principal**. Para quem opera uma
sede extra, ela sumia. O servidor não mudou — cada consulta continua sendo de
uma sede; quem mudou foi a tela, que agora diz qual sede quer.

- **Hook `useDasSedes`** (`lib/useDasSedes.ts`): uma chamada por sede da
  pessoa, juntadas (quem vê todas continua numa chamada). Os Serviços
  eventuais passaram a usá-lo.
- **Ausências, Tempos por pessoa, Qualificações:** o formulário lista
  funcionários de todas as sedes da pessoa, e a lista de registros ganhou o
  seletor de sede (`porSede`). Em Tempos, as tarefas também vêm de todas e
  acompanham a sede do funcionário escolhido.
- **Funcionários:** a lista de quem pode ter o posto assumido vem de todas as
  sedes (a tabela já tinha seletor); a recarga após desligar pega as duas chaves.
- **Capacitações e Panorama:** funcionários (e qualificações/rotinas) de todas
  as sedes — cada sede segue na sua linha, sem misturar.
- **Painel e Produtividade:** funcionários, locais e tarefas vão com a sede do
  filtro, como as rotinas já iam. "Todas" continua sem sede: para o
  coordenador, a principal — uma sede por vez.
- **Conferir ficha:** o nome de quem é da sede extra saía pelo código; os
  parâmetros que vêm do QR passam a ir codificados.
- **Lote de qualificações:** a recarga pega a lista da sede escolhida também.
- O Remanejo é só do administrador, que já vê tudo — não mexi.

**Achado da auditoria, corrigido:** em Funcionários, a lista de candidatas ao
posto passou a ter chave própria e não se atualizava depois de cadastrar —
dava para pôr duas pessoas no posto da mesma B. Duas pontas: a tela recarrega
a lista depois de cadastrar (`aoCriar`), e o servidor recusa substituir um
posto já assumido (`POSTO_JA_ASSUMIDO` em `substituirNoPosto`), com teste — o
furo existia também por outra aba aberta.

Verificado no modo demonstração, com coordenador de duas sedes e uma
funcionária na sede extra: formulários de Ausências/Tempos/Qualificações,
seletores, Funcionários, Capacitações, Produtividade, Painel; Panorama com
rotina planejada na sede extra (50%); e cadastrar alguém que assume o posto
da Bia tira a Bia das candidatas sem recarregar.

Arquivos: `lib/useDasSedes.ts`, `app/(app)/{ausencias,tempos,qualificacoes,funcionarios,capacitacoes,panorama,produtividade,dashboard,conferir,eventuais}/page.tsx`,
`components/LoteQualificacoes.tsx`, `services/funcionariosService.ts`,
`testes/substituir-no-posto.test.ts`.

---

## 2026-10-21 — Serviços eventuais: funcionários da sede extra do coordenador

Relato: no Parquelândia 2 o formulário de Serviços eventuais só listava
funcionários do Parquelândia 1. A tela pedia `/api/funcionarios` e
`/api/locais` sem `?sede`, e a API devolve ao coordenador só a sede
**principal** (`limitarSedeConsulta`) — quem opera uma sede extra não a via.

Agora a tela carrega funcionários e locais de **todas** as sedes da pessoa
(uma chamada por sede, como o cadastro de tarefas já fazia) e o formulário
mostra só os da **sede escolhida**. A lista de registros também passa a mostrar
o nome de quem é da sede extra (antes saía "—"). Verificado no modo
demonstração com coordenador de duas sedes.

O mesmo furo existe em outras telas que pedem a lista sem sede — tratadas em
seguida, em lote.

Arquivo: `app/(app)/eventuais/page.tsx`.

---

## 2026-10-21 — Importação de rota lê fórmula do Excel

A planilha da DT2 deu 361 erros `"[object Object]" não é uma hora válida`. O
"Início da tarefa" era a fórmula `=H2` (o fim da tarefa anterior) copiada para
baixo — jeito natural de montar a rota —, e a importação só entendia hora em
Date ou texto puro: fórmula, fórmula copiada, texto formatado e link caíam como
"[object Object]".

Agora `textoDaCelula` (`lib/importacaoRota.ts`) lê qualquer forma que o ExcelJS
entrega: fórmula vale pelo resultado; hora em Date ou em fração do dia (célula
sem formato de hora) vira HH:mm — só nas colunas de hora, para não mexer em
metragem; texto formatado é juntado; link vale pelo texto; erro de fórmula
(`#REF!`) aparece na mensagem; forma desconhecida vira "(valor não reconhecido)",
nunca "[object Object]".

Com a planilha real da DT2 pela rota de análise: de 361 erros para 5, todos de
dado (duração zero, fim antes do início, uma sobreposição). Testes em
`testes/importacao-celula.test.ts`.

Arquivos: `lib/importacaoRota.ts`, `app/api/importar/analisar/route.ts`,
`testes/importacao-celula.test.ts`.

---

## 2026-10-21 — Gerar o dia não põe mais bloco da rota por cima do que já está lá

Relato: na Pré Sul, o dia 20/10 amanheceu com tarefas sobrepostas. O histórico
contou a história inteira:

1. 20/10 de manhã, "Gerar o dia" criou a rota padrão.
2. A coordenadora **excluiu** vários blocos da rota e montou outros à mão no
   lugar (a rota não batia com o dia).
3. 21/10, "⚡ Gerar a semana da rota padrão" para 20 a 24/10 — e o dia 20
   entrou no período.
4. A geração confere "já existe?" pelo id do bloco. Bloco excluído não deixa
   rastro, então os 21 excluídos (de duas funcionárias) **voltaram**, 17 deles
   por cima do que foi montado à mão. Os dias 22–24 saíram limpos.

**Conserto:** motivo de descarte novo, `horario_ocupado` — a geração não
materializa item da rota se a mesma pessoa já tem, naquele horário, um bloco
que ocupa (cancelada/remanejada não contam; encostar não é sobrepor). A tela
do "Gerar o dia" passa a dizer *"já tem outra tarefa nesse horário — a rota não
põe por cima"*. Sobreposição **entre itens da própria rota** continua passando,
de propósito (rota que não cabe é o dado): bloco que é de item **atual** da rota,
ainda `planejada` e no lugar onde a rota o pôs, não conta como ocupado — inclusive
no dia já gerado. Movido à mão (de horário ou para outra pessoa), já realizado
ou de item que saiu da rota, conta.
A primeira versão contava qualquer bloco, e a auditoria pegou a regressão: rota
reorganizada (t1 07:00 → 10:00, t3 novo às 07:00) alinhava t1 e recusava t3,
porque a checagem olhava o dia de antes do alinhamento. A duração do item agora vem do
contexto (`duracaoDoItem`), o mesmo cálculo que a geração grava, então a
geração sombra julga igual; e o item recusado por horário ocupado conta como
divergência na sombra (a rota está desatualizada).

**Produção:** os 21 blocos recriados em 20/10 foram apagados (todos
`planejada`, nenhum com realizado; backup em Downloads,
`backup-psul-20-10-recriados-2026-10-21T18-13-53-542Z.json`; cada exclusão
registrada no histórico como `migracao-21-10-2026`). O dia voltou a 58 blocos,
zero sobreposições.

**O que continua:** bloco da rota excluído **sem nada no lugar** ainda volta
numa regeração do mesmo dia — excluir segue sem memória. Fica para decidir.

Também continua, sem mudança: **alinhar** (rota mudou de horário) pode levar o
bloco para cima de um manual — já era assim, e o aviso de problema aparece.

Testes: casos na projeção (bordas, outra pessoa, status, rota interna no dia
limpo e no já gerado, bloco movido/realizado/de item que saiu, ordem dos
motivos); no serviço, o fluxo do incidente, a rota reorganizada e a sombra.
Mutação: as 10 variações (filtro, regra da rota, sombra) ficam vermelhas.

Arquivos: `lib/projecaoDia.ts`, `services/modelosService.ts`,
`testes/projecao.test.ts`, `testes/gerar-semana.test.ts`, `testes/desligar.test.ts`.

---

## 2026-10-20 — Categoria "Apoio a outro setor": quanto da equipe vai para fora da infra

Pedido da reunião de coordenadores (19/10): medir quanto da mão de obra de
serviços gerais vai para outro setor — plantão com crianças, apoio à cantina,
portaria, eventos. Decisão do dono: **só rótulo** (uma categoria, sem campo
novo nem tela nova) e triagem pelos nomes das tarefas. **Café não entra**
("café é sagrado").

- **Categoria nova `apoio_outro_setor`** ("Apoio a outro setor", cor vinho
  #9C0D38). O id é fixo para o sistema reconhecer; nome e cor se editam no
  catálogo. A agenda já pinta o cartão pela cor da categoria, então o apoio
  aparece destacado sem código de tela.
- **Produção:** criada a categoria e passadas para ela **29 tarefas** (25 nomes)
  aprovadas na triagem — plantões, acompanhar alunos do infantil para o
  idiomas, pegar lanche das crianças, cantina, portaria principal, horário de
  eventos. Seleção pelo nome exato da lista aprovada; uma primeira versão por
  regex pegava 70 (puxava "limpeza da sala de atendimento", "apoio na limpeza")
  e foi descartada antes de gravar. Backup do `categoria_id` anterior de cada
  tarefa em Downloads (`backup-categoria-apoio-2026-10-20T19-46-29-688Z.json`).
  Tarefa nova de apoio: o coordenador escolhe a categoria no cadastro.
- **Painel:** cartão "Apoio a outro setor" — % do tempo planejado (sem
  cancelada/remanejada) que vai para essas tarefas. "—" sem nada planejado.
  O Painel passou a pedir as tarefas **da sede filtrada** (`/api/tarefas?sede=`):
  sem isso o coordenador recebia só as da sede principal, e numa sede extra o
  apoio dava 0% calado — o mesmo furo já existia nos desvios por tarefa
  (achado do auditor). A tela espera as tarefas antes de mostrar os números.
- **Resumo do Chromos:** `Numeros` ganhou `apoioOutroSetorPct` (por sede e no
  total). Aditivo — `VERSAO` segue 1, quem não conhece ignora. O serviço lê só
  as tarefas da categoria (`where categoria_id ==`), não o catálogo inteiro.

Arquivos: `lib/calculations.ts` (`CATEGORIA_APOIO_OUTRO_SETOR`,
`percentualApoioOutroSetor`), `lib/resumoExecutivo.ts`,
`services/resumoExecutivoService.ts`, `app/(app)/dashboard/page.tsx`,
`lib/memoryStore.ts` (seed), `testes/resumo-executivo.test.ts`.

---

## 2026-10-20 — Tela do supervisor: "✓ Feita" / "✗ Não feita", e cartões mais baixos

Véspera do treinamento dos supervisores (21/10). O supervisor usava o
Acompanhamento do coordenador com restrições — e no celular pesava justamente
onde ele mais mexe: 23 de 29 tarefas exigem EPI, e cada uma abria um formulário
de 8 campos (status, horários, tempo, desvio…); a DT tem 395 blocos por dia num
rolar só; e a linguagem era de coordenador.

Agora, **só para o perfil supervisor** (a tela do coordenador não muda):
- **Dois botões por tarefa: "✓ Feita" e "✗ Não feita".** O "Não feita" pede só
  o motivo — um toque numa lista curta (funcionário faltou, cobriu outra
  tarefa, faltou material, local fechado, não deu tempo, outro) e um detalhe
  opcional. Nada de horários, tempo ou desvio.
- **O toque é a declaração de EPI** (decisão do dono): nas tarefas com EPI o
  botão é "✓ Feita · EPI", e o servidor grava os nomes dos EPIs **do cadastro
  da tarefa** — nunca uma lista vinda do cliente. Os EPIs aparecem escritos no
  cartão ("EPI: luvas…") e uma linha no topo diz que o toque é a declaração —
  tela de toque não mostra dica (revisão de segurança). Sem a declaração, o
  atalho segue sem afirmar EPI. `POST /api/execucoes/conforme` ganhou
  `declaro_epi` (vale para quem registra o realizado; a tela só o oferece ao
  supervisor). O detalhe do "Não feita" avisa: saúde e atestado vão pelas
  Ausências, não ali.
- **Filtro por funcionário** e **"só o que falta marcar"** ligado por padrão: o
  que já foi marcado sai da frente.
- Textos simples ("Confirmar o dia", "marque o que foi feito e o que não foi"),
  sem "Exportar CSV"; o "Fechar o dia" avisa que fecha **a sede inteira**, não
  só quem está filtrado. Corrigir o próprio toque: o botão contrário continua
  ali (feita ↔ não feita); o que outra pessoa marcou, só o coordenador muda.

**Cartões mais baixos, para todos no celular:** duas linhas (horário e pessoa;
tarefa e local) com os botões à direita, no lugar da faixa de botão inteira
embaixo — de ~4 para ~8 tarefas por tela.

Visto na tela (celular, banco em memória, logado como supervisor): "✓ Feita ·
EPI" gravou "Luvas nitrílicas" e a tarefa saiu da lista; "✗ Não feita" com
"Faltou material" gravou o motivo; o filtro deixou só os 6 blocos de uma pessoa.

Auditoria (REPROVADO) — corrigido e visto na tela:
- **O filtro de pessoa sobrevivia à troca de dia/sede**: com alguém de folga
  filtrado, a lista dizia "Tudo marcado por aqui" com centenas de blocos sem
  marcação, e o seletor mostrava "Todos". Agora o filtro só vale se a pessoa
  tem blocos no dia (`listaDoSupervisor`, com teste).
- **No computador a lista saía duas vezes** (um `display:grid` inline vencia o
  `.so-mobile`, desde antes): agora só a tabela.
- **O cartão marcado sumia e o de baixo subia para baixo do dedo** — um segundo
  toque declarava EPI na tarefa errada. O que é marcado na visita fica no
  lugar com o selo novo; o aviso flutua embaixo (em portal — a animação da
  página prendia o `fixed`) e o de sucesso some sozinho.
- O cartão mostra "Marque depois das HH:MM" quando o botão está desligado, a
  tela se atualiza a cada minuto, a linha de EPI aparece também ao corrigir
  uma "não feita", e o andar volta ao lado do local.

`app/(app)/acompanhamento/page.tsx`, `app/api/execucoes/conforme/route.ts`,
`services/execucoesService.ts` (`episDaTarefa`), `lib/agenda.ts`
(`listaDoSupervisor`), `app/globals.css`. Testes em
`testes/supervisor-rotas.test.ts` (sem declarar → 422; declarando → grava os
nomes do cadastro e ignora a lista do corpo; corrigir "não feita" → mesmo
registro com os EPIs; sede alheia → 403) e `testes/nova-tarefa-rapida.test.ts`
(a lista do supervisor), 5 mutantes mortos. `seguranca`: LIBERA COM RESSALVAS
(aplicadas). Auditor, segunda rodada: APROVADO COM RESSALVAS, também
aplicadas — só os avisos curtos somem sozinhos (o resumo do fechamento do dia
fica), o botão que some deixa o lugar reservado para o outro não escorregar
para baixo do dedo, a lista se limpa ao trocar de dia ou sede, e o aviso fecha
com um toque. 493 testes, `tsc` 0, build 0.

---

## 2026-10-20 — "+ Nova tarefa" na Rotina, e "+ novo local" dentro do cadastro de tarefa

Pedido do dono, a partir da reunião de 19/10: quem monta o dia descobria na
agenda que a tarefa não existia ("plantão do esporte") e tinha de largar a
agenda, ir a Estrutura › Locais, depois a Tarefas, e voltar.

- **Rotina:** botão fixo **"+ Nova tarefa"** na paleta; com a busca sem
  resultado aparece também **"+ Criar 'texto buscado'"**, já com o nome. O
  formulário curto pede nome, local, tempo e categoria — e o local, se faltar,
  nasce ali mesmo ("+ novo local": nome, andar, tipo; a sede é a da agenda). A
  tarefa nasce diária, de tempo fixo e prioridade média, e aparece na paleta
  pronta para arrastar. O resto (regra de cálculo, frequência, requisitos,
  janela) segue em Estrutura › Tarefas.
- **Estrutura › Tarefas:** o campo Local ganhou **"+ novo"** (sede, nome,
  andar, tipo, metragem), no mesmo mecanismo do "+ nova categoria"; o local
  criado já fica escolhido.

**Exceção à doutrina, decidida pelo dono.** `docs/00-doutrina.md` diz que
ferramenta de implantação não mora no fluxo da Agenda e, se voltar por demanda
observada, traz um gatilho programável de aposentadoria. Ofereci o atalho só
quando a busca não acha (o gatilho natural); o dono escolheu **botão fixo**.
Fica registrado aqui para ninguém removê-lo achando que é engano. O portão:
elimina sair da agenda para três telas; é implantação no meio da operação (a
exceção); o caminho básico não muda; só quem escreve no planejado vê o botão
(supervisor e gerência não).

Visto na tela com banco em memória: "Plantão do esporte" + local novo "Quadra
coberta" criados pela paleta, na sede da agenda, e a tarefa já na paleta; em
Tarefas, "Sala de judô" criada pelo "+ novo" e já escolhida no formulário.

Auditoria (APROVADO COM RESSALVAS) — três caminhos davam **cadastro
duplicado**, todos corrigidos e vistos na tela:
- **Falha no meio:** local criado e a tarefa falha → o local sumia do select e
  a pessoa o criava de novo. Agora ele fica escolhido na lista e o pai já
  revalida (simulado com a rede falhando no envio da tarefa: um "Ginásio" só).
- **Coordenador com sede extra** em Estrutura › Tarefas só via os locais da
  principal, e o "+ novo" o levava a duplicar os da outra. A lista agora traz
  as sedes que ele opera.
- **"+ Criar 'busca'"** aparecia quando um filtro escondia uma tarefa que
  existe. Agora só quando a busca não casa com nenhuma tarefa, nem inativa.
- E: a gerência (visualizador) via o botão e levava 403 — agora só quem
  escreve; logo após trocar de sede, a lista do formulário mostrava os locais
  da anterior — agora filtra pela sede da agenda.

`components/agenda/NovaTarefaRapida.tsx` (novo), `components/agenda/TaskPalette.tsx`,
`lib/agenda.ts` (`locaisDoFormulario`, `buscaCasaAlgumaTarefa`),
`app/(app)/rotinas/page.tsx`, `app/(app)/tarefas/page.tsx`. Sem regra de
servidor nova: usa `POST /api/locais` e `POST /api/tarefas`, com as permissões
de sempre. Testes: `testes/nova-tarefa-rapida.test.ts`. 488 testes, `tsc` 0,
build 0.

---

## 2026-10-20 — Leituras do Firestore: a Agenda para de carregar 31 dias à toa, e o Acompanhamento conta em vez de ler

Segundo passo do levantamento de leituras (Firebase no plano pago).

- **Agenda.** Os 31 dias de rotinas carregados a cada abertura — e de novo a
  cada troca de data — só servem a dois casos: a "periódica vencida" (tarefa
  semanal sem dia marcado, quinzenal ou mensal) e o "repetir o dia anterior"
  (dia vazio e sede sem rota padrão). Contado na produção: **todas as 1.229
  tarefas são diárias**, ou seja, a leitura não servia a nada. Agora o
  histórico só é buscado com periódica sem dia fixo (`coberturaPorHistorico`,
  a mesma regra que o painel usa), e o "repetir" — o caso comum de abrir um dia
  futuro vazio — vem de `/api/rotinas/ultimo-dia`, que conta dia a dia para
  trás e para no primeiro com blocos (ordenar por data decrescente pediria
  índice novo publicado; conferido na produção). E só para quem pode repetir:
  o supervisor não busca. Na sede grande rodando todo dia eram ~10 mil leituras
  por abertura. Visto na tela: a Agenda abre pedindo só as rotinas do dia, e o
  dia futuro vazio oferece "Repetir o dia anterior (20/10 · 44 tarefas)".
- **Acompanhamento.** O aviso "dias anteriores com tarefas sem registro"
  carregava 7 dias de rotinas para contar. Agora conta no servidor
  (`/api/rotinas/pendentes`): 2 contagens por dia, ~14 leituras no lugar de
  ~2.800. `DataSource.contar` novo nas quatro implementações (`count()` no
  Firestore), provado no contrato também contra o emulador (50 testes). Só
  igualdades nas condições — conferido na produção que o Firestore resolve sem
  índice composto. Visto na tela: o aviso aparece com o dia e a quantidade.

De passagem, a contagem na produção mostrou a DT com 395 blocos de 19/10 ainda
"planejados", sem registro de realizado.

`lib/calculations.ts`, `app/(app)/rotinas/useRotinaData.ts`,
`components/agenda/PendenciasPanel.tsx`, `app/(app)/acompanhamento/page.tsx`,
`app/api/rotinas/pendentes/route.ts`, `app/api/rotinas/ultimo-dia/route.ts`,
`services/rotinasService.ts`, `lib/datasource.ts` e as quatro implementações.
Testes em `testes/historico-leituras.test.ts` (inclusive o escopo do supervisor
nas duas rotas novas) e no contrato. Auditor: APROVADO COM RESSALVAS
(aplicadas). `seguranca`: LIBERA — e as duas observações opcionais entraram: o
"último dia" só responde a quem escreve no planejado, e data inválida
(`2026-13-45`) volta vazia sem gastar contagem. 484 testes, `tsc` 0, build 0.

---

## 2026-10-20 — Leituras do Firestore: o Histórico e os catálogos param de ler à toa

O Firebase passou para o plano **Blaze** (pago por uso) depois que a cota
grátis derrubou o banco na demonstração de 19/10. Levantamento contado no banco
de produção (`count()`, só leitura) — leituras por abertura de tela:

| Tela | Hoje | Com a sede rodando todo dia |
|---|---|---|
| Histórico (admin/gerência) | ~6.100 | cresce sem parar |
| Agenda | 400–900 | ~10.000 (31 dias de rotinas; recarrega a cada troca de data) |
| Acompanhamento | ~500 | ~3.200 (7 dias só para contar pendências) |
| Painéis em "todas as sedes" | ~2.200 + período | idem |

Feito agora (os rápidos):
- **Histórico**: pede ao banco os 500 mais recentes já ordenados, em vez de ler
  os 30 dias (~6.100) e cortar. `DataSource.consultar` ganhou `ordenarPor` /
  `decrescente` / `limite` nas quatro implementações, provado no contrato
  **também contra o Firestore** (emulador na 8085: 48 testes). O filtro por
  tabela fica como estava — ordenar ali exige índice composto publicado.
- **Catálogos** (requisitos, tipos de local, categorias): com o dado em cache,
  trocar de tela não busca de novo. Quem cria ou edita já atualiza o cache.
  **Sedes ficaram de fora**: a lista muda com quem está logado, e a auditoria
  mostrou que o próximo da mesma aba herdaria a do anterior (no treinamento,
  alternando coordenador e supervisor). E o cache do SWR passou a ser **por
  sessão, por construção** (`provider` novo + `key` da sessão no `AppShell`) —
  em vez de depender de cada tela de login lembrar de limpar. Visto na tela:
  administrador sai, supervisor entra na mesma aba sem recarregar, e vê só a
  sede dele.
- Revisão de segurança (LIBERA COM RESSALVAS), resolvidas: o `limite` do
  Histórico vira sempre inteiro positivo (negativo dava erro no Firestore e
  outro resultado na memória); o login com Google sempre pergunta a conta
  (em computador compartilhado entrava sozinho com a do Google anterior).
- **Central**: lê tarefas, locais e parâmetros uma vez por montagem (entrada da
  troca por prioridade).

Fica para o próximo passo (pede desenho): a **Agenda** buscar só o histórico das
tarefas periódicas (as diárias não precisam), e o **Acompanhamento** contar os
dias pendentes com `count()`.

`lib/datasource.ts`, `lib/firebaseClient.ts`, `lib/memoryStore.ts`,
`lib/googleSheetsClient.ts`, `lib/historico.ts`, `app/api/historico/route.ts`,
`components/AppShell.tsx`, `lib/firebaseWeb.ts`. Testes:
`testes/historico-leituras.test.ts` e um caso novo no contrato do `DataSource`.
Revisões: auditor (achados anteriores fechados; regressão das sedes corrigida),
`seguranca` LIBERA COM RESSALVAS (resolvidas). 478 testes, `tsc` 0, build 0.

---

## 2026-10-19 — Troca por prioridade: quem falta é coberto por quem está em tarefa menos importante

Pedido da reunião de coordenadores de hoje: as equipes rodam perto de 100%, e
quando alguém falta a Central quase nunca achava horário livre — mandava para a
Agenda, onde o coordenador procurava na mão quem estava numa sala dispensável,
arrastava e o motivo se perdia.

**Agora**, sem horário livre, a Central propõe a troca em um clique: *"“Sala 3”
(alta) era de A, que faltou. B assume e deixa “Escada” (baixa) para outro dia"*.
Ao confirmar, a tarefa passa para B e o que B fazia ali vira **remanejado**, com
o motivo escrito sozinho no realizado ("Cedida para cobrir…") — é o "por que não
foi feito" que os coordenadores pediram.

Decisões do dono:
- a cedida fica **remanejada** — e remanejada passou a **liberar o horário** e
  sair da ocupação, como a cancelada (`ocupaHorario`). Antes ela seguia
  ocupando, e quem cedia aparecia fazendo duas coisas na mesma hora;
- cede qualquer prioridade **menor**, **baixa antes de média**; nunca por
  igual; crítica e bloco já realizado nunca;
- a prioridade é **derivada** do tipo do local (banheiro/copa/consultório alta;
  escada/área externa/almoxarifado/auditório baixa; o resto média), e alta/baixa
  escrita na tarefa vence. "Média" vale como "não informado" porque é o que a
  importação grava em tudo. A lista de tarefas mostra a prioridade efetiva.

Pelo portão da doutrina: elimina o remanejamento manual na Agenda e o registro
do motivo; é operação (a exceção da Central); só aparece quando há tarefa de
prioridade menor no horário; o caminho básico não muda.

Visto na tela com banco em memória: cobrir 55 min pode ceder um bloco longo
inteiro (a coleta de 3 h) — e o tempo liberado a Central já usa na proposta
seguinte, para cobrir as próximas tarefas de quem faltou. Partir o bloco cedido
ficou para depois, se a operação pedir.

Corrigido de passagem: o "Confirmar" da Central recalculava a sede principal
mesmo quando a tela mostrava outra (quem opera várias sedes recebia "a situação
mudou"); agora vai a mesma sede da consulta.

Revisão de segurança (LIBERA COM RESSALVAS), todas resolvidas:
- remanejada que volta a "planejada" confere conflito de novo (antes só a
  cancelada conferia, e a pessoa ficava com duas tarefas no mesmo horário);
- só cede tarefa que **ainda não começou** — ceder a das 07:00 às 10:00 gravaria
  "remanejada" no que talvez tenha sido feito;
- se mover a tarefa falhar, as cedidas **voltam** (o realizado some e o status
  anterior volta);
- tarefa que não se acha nunca é cedida; `sede` do corpo só entra se for texto.

Auditoria (REPROVADO na primeira passada), corrigido:
- **A troca quase nunca aparecia no caso real.** A Central olhava sempre o
  primeiro bloco de quem faltou; com a falta percebida no meio do turno ele já
  tinha começado e nada podia ser cedido. Agora ela tenta os blocos que ainda
  não terminaram, em ordem (até 5), e para no primeiro com solução. Visto na
  tela: às 10:00 ela pulou a manhã e propôs a troca das 10:15.
- **Remanejada liberar o horário virou regra única**, aplicada em todas as
  portas que contam ocupação ou mostram a tarefa: dashboard, panorama, semana,
  remanejo, ficha PDF e conferência (juntas, para casarem linha a linha) e
  duplicar. A cedida volta a ser cobrada em "Ficou de fora hoje" (visto na
  tela). As checagens de "já existe, não recria" continuam vendo **todos** os
  blocos — senão gerar de novo recriaria a cedida.
- Registrar o realizado numa cedida (pelo Acompanhamento) também confere
  conflito — era uma segunda porta que a trazia de volta por cima da outra.
  Tarefa de espera não conta como conflito, igual na Agenda.
- Efeito retroativo: nenhum. A produção tem **zero** registros "remanejada".
- Segunda passada (REPROVADO de novo): eu tinha trocado o filtro justamente na
  checagem de "já existe" da **geração do dia** — gerar de novo depois da troca
  recriava a cedida por cima. Voltou a ver todos os blocos, o que de quebra
  fecha um bug antigo: regerar desfazia um **cancelamento** vindo da rota. E a
  Central lê tarefas, locais e parâmetros uma vez por montagem, não a cada
  bloco tentado.
- Salvar como modelo um dia com remanejamento é **recusado** (levaria a troca
  para a rota e perderia a cedida). Duplicar um dia com troca ainda leva a
  tarefa movida junto — o sistema não guarda de quem ela era; o dia seguinte se
  gera pela rota padrão.

`lib/calculations.ts` (`ocupaHorario`, `nivelPrioridade`), `services/centralDiaService.ts`,
`services/execucoesService.ts`, `services/rotinasService.ts`,
`services/modelosService.ts`, `services/fichaPdf.ts`, `components/CentralDoDia.tsx`,
telas de tarefas, dashboard, panorama, semana, remanejo, conferir e pendências.
22 testes novos (`testes/troca-prioridade*.test.ts`, com permissão e escopo do
"Confirmar"), 23 mutantes — 22 mortos, o 23º é atalho de leitura e não regra.
Revisões: `seguranca` LIBERA; auditor REPROVADO duas vezes, tudo corrigido.

---

## 2026-10-19 — "Supervisor" vira "Coordenador", e nasce o Supervisor de chão

Pedido do dono: *"Supervisor vira coordenador e criar outro chamado Supervisor.
Ele só terá acesso a visualizar a rota e marcar as tarefas como feita ou não."*

### Os perfis agora

| Perfil | O que faz | Sedes |
|---|---|---|
| Administrador | tudo | todas |
| **Coordenador** (o antigo supervisor) | monta rotas, cadastros, parâmetros editáveis | as dele (ou todas, com "geral") |
| **Supervisor** (novo) | vê a rota e marca feita / não feita, fecha o dia | **só as dele — nunca "todas"** |
| Gerência (visualizador) | só lê | todas |

O renome é **de verdade**, no código e no banco: manter `supervisor` por dentro
significando coordenador seria armadilha para toda manutenção futura.
`editavel_por_supervisor` (coluna de parâmetros) ficou com o nome antigo — é
dado — e vale para o coordenador.

### Servidor
- `podeEscrever` = administrador | coordenador; **`podeRegistrarRealizado`** =
  esses + supervisor, usado nas três rotas do realizado (com `podeAlterarSede`).
- `acessaTodasAsSedes` virou **lista positiva**: perfil desconhecido no banco não
  vê sede nenhuma (antes `≠ supervisor` caía em "todas" — falha abrindo).
- Criar parâmetro barrava só a Gerência — o supervisor novo teria passado. Agora
  `!podeEscrever`.
- Cadastro de usuário: perfil precisa ser um dos quatro; supervisor não pode ter
  sede "geral".

### Telas (agente `front`)
O supervisor tem no menu só **Rotina do dia** e **Acompanhamento**; a agenda é
**só leitura** (uma flag, `somenteLeitura`): sem paleta, arrastar, gerar o dia,
editar, apagar nem imprimir ficha. Outra URL mostra "Esta tela não é do seu
perfil". Usuários: perfis novos, sedes adicionais para coordenador e supervisor.

### O que a revisão de segurança pegou (e foi corrigido)
- **O supervisor cancelaria tarefa pela rota do realizado** — e ela sumiria da
  ocupação e do Chromos: quem é medido apagando o medidor. Agora ele só registra
  conforme / com atraso / parcial / não realizada; status fora do enum é recusado
  para todos.
- O realizado aceitava **data diferente da rotina** e **bloco que ainda não
  aconteceu**. Agora a data é a da rotina e há a trava "ainda não terminou" (a
  mesma régua do fechar o dia); o registro é montado campo a campo. A trava vale
  só para o que afirma **feita** (conforme, com atraso, parcial): cancelar,
  remanejar ou "não realizada" com antecedência continua valendo — a primeira
  versão travava tudo e tirava do coordenador o remanejo antecipado.
- **Mínimo necessário (LGPD):** o supervisor recebe ausência sem tipo nem
  observação (não vê "atestado") e funcionário sem motivo de desligamento nem
  observações (o Desligar escreve o motivo lá).

### O que o auditor pegou (e foi corrigido)
- O supervisor **reabria** tarefa que o coordenador tinha cancelado ou
  remanejado, marcando "feita" por cima — e ela voltava à medição. A primeira
  correção entrou só numa das duas rotas do realizado (o "✓ Conforme" seguia
  desfazendo) e só olhava o registro de execução (cancelar direto na rotina
  escapava). Agora `registrarExecucao` **exige o perfil** (parâmetro
  obrigatório — esquecer vira erro de compilação) e deriva as restrições lá
  dentro; as três rotas do realizado, o fechar o dia inclusive, passam. A guarda
  olha o status da **rotina**, relido na hora de gravar. Na tela, linha
  cancelada/remanejada não tem botão para ele.
- **Máscara de dado pessoal em lista positiva** (`leituraCompleta`):
  administrador, coordenador e gerência leem tudo; qualquer outro perfil recebe
  sem motivo de desligamento, tipo de ausência e observações, e não imprime
  ficha. No realizado, o supervisor vê só as justificativas que ele escreveu (a
  do coordenador pode dizer "atestado").
- No supervisor a trava do horário vale para **todos** os status ("não
  realizada" de amanhã também é afirmação sem lastro); no coordenador, só para
  "feita".
- **Ficha em PDF**: escondida na tela, mas a rota imprimia. Agora 403.
- **Login com perfil fora da lista** (digitação, edição no Console) criava
  sessão. Agora o login, o Google e o primeiro acesso recusam.
- 35 mensagens de erro ainda diziam "Supervisores…" para o que agora é do
  coordenador.
- **Acompanhamento**: o supervisor não vê mais "Remanejada" nem "Cancelada" no
  registro, e o "✓ Conforme" fica desligado até o horário da tarefa passar.
- O script da migração foi versionado (`scripts/migrar-perfis-coordenador.mjs`)
  e a documentação de perfis (docs/01–04, CONTEXTO-IA) foi atualizada.

### ⚠ Migração e deploy — a ordem importa
Os usuários com perfil `supervisor` no banco (**10** hoje) passam a `coordenador`
por script, **só DEPOIS do deploy**: `node scripts/migrar-perfis-coordenador.mjs`
lista; com `--gravar`, faz backup (fora do repo), grava e relê. Ao contrário, o código antigo leria
"coordenador" como desconhecido e daria leitura de todas as sedes. Até a
migração, eles ficam com o perfil restrito (falha fechando). Rode a migração
**logo depois** do deploy e confira a lista: um supervisor de chão criado nesse
intervalo seria migrado junto. Quem estiver logado precisa sair e entrar para
pegar o perfil novo.

**Reverter o deploy só depois de** `node scripts/migrar-perfis-coordenador.mjs
--desfazer <backup> --gravar`: todo coordenador volta a "supervisor" e todo
supervisor de chão é desativado (o código antigo não sabe restringi-lo). O modo
recusa backup vazio ou que não confere com o banco. Se havia supervisor de chão,
troque também o `AUTH_SECRET` — desativar não derruba sessão aberta.

Testes de **rota** com sessão de supervisor (`testes/supervisor-rotas.test.ts`,
18 casos, com pessoa fictícia nos casos de LGPD — o repo é público) e 25
mutantes, um por correção, todos mortos (um 26º sobreviveu e revelou guarda
redundante, removida). Tela conferida com banco em memória, logado como
supervisor. 450 testes, `tsc` 0, build 0.

### Decisões do dono no fechamento
- O supervisor **corrige só o que ele mesmo lançou**: um "não realizada —
  funcionária ausente" do coordenador não vira "feita" por cima.
- A trava "ainda não terminou" segue valendo para o coordenador no "feita" e no
  "parcial" (as fichas de papel são conferidas depois do expediente).
- Contexto: o treinamento dos supervisores é na quarta, 21/10 — o perfil precisa
  estar no ar e a migração feita antes.

---

## 2026-10-16 — Vaga no SGCP: sedes conferidas uma a uma, e os motivos alinhados

O time do SGCP publicou a parte dele (`d105bcb`) e respondeu: a CESIU já existe
lá, e o cargo "ASG" e o setor "Infraestrutura" também. Conferido contra o
**cadastro de sedes do SGCP** (30 sedes, leitura só da coleção `sedes`):

- **CESIU ia ser recusada sempre.** O Orkestria mandava o código dela, `CES`, e lá
  ela é `CESIU` (nome e sigla) — não casava com nada. Agora vai `CESIU`.
- **Benfica ia para o RH errado.** O Orkestria mandava `BN`, que no SGCP é a
  BENFICA do **Colégio**; a do Orkestria é a da **Universidade** (o quadro de
  pessoal confirma). Agora vai `UBN` (UNIBENFICA). Como o SGCP passou a mostrar a
  vaga só para a unidade dela, a vaga sumiria da vista do RH certo.
- As outras 17 já casavam, inclusive a DT 2 indo como `DT`.

**Motivos:** o SGCP aceita uma lista fechada e troca o resto por "desligamento"
genérico. As duas listas foram juntadas: o Orkestria passou a oferecer também
**Término de experiência, Acordo e Aposentadoria**; o pedido ao SGCP é aceitar
também **Demissão sem justa causa** e **Transferência**. Justa causa continua
indo como "Desligamento".

426 testes, `tsc` 0, build 0. **Arquivos:** `lib/desligamento.ts`, `testes/desligar.test.ts`.

---

## 2026-10-14 — Auditoria de segurança: o que foi corrigido e o que ficou pendente

Uma auditoria de segurança (só leitura do repositório) deu **BLOQUEIA**. Cada
achado foi conferido no código antes de corrigir. O repositório é **público**.

**Corrigido:**
- **`.env.bak-sessao` com todos os segredos, fora do `.gitignore`** — nunca foi
  commitado (conferido no histórico) e era cópia exata do `.env`. Apagado; o
  `.gitignore` passou a `.env*` com exceção do `.env.example`.
- **Supervisor movia rotina para outra sede (ALTA).** `updateRotina` repassava o
  corpo do PUT inteiro — o `Pick` só existia no TypeScript — e a rota conferia a
  sede ATUAL, não a de destino. Agora há lista de campos editáveis (422 para o
  resto) e validação de valor (`status` da lista, formato de data/horário,
  duração numérica); bloco que sai de "cancelada" confere conflito. As rotas
  irmãs (ausências, qualificações, tarefas, tempos) foram revisadas: recalculam
  `sede_id` pelo funcionário/local depois do spread — sem escalada.
- **Next 16.3.0 com RCE publicada (ALTA).** `next` 16.4.0, `firebase` 12.19,
  `nodemailer` 10.1.1, override `@grpc/grpc-js ^1.14.6` (o do SDK web nem é
  importado). `npm audit` completo: **0**. `firebase-admin` segue no 13.x (ver
  CLAUDE.md). O portão (middleware) foi testado no 16.4: 307/401 como antes.
- **Login Google sem `email_verified` (MÉDIA).** Com o provedor e-mail/senha ligado,
  dava para criar conta com o e-mail de um administrador e entrar. Agora exige
  `email_verified` e `sign_in_provider === "google.com"` (`lib/loginGoogle.ts`).
- **Troca de senha sem a atual (BAIXA).** Pede a atual de quem já tem senha; quem
  entrou só pelo Google cria a primeira sem ela.
- **Cookie `secure`** sempre em produção; **headers** `X-Frame-Options: DENY`,
  `nosniff`, `Referrer-Policy` (sem CSP de propósito — o login Google usa popup
  e precisa ser testado de verdade antes); **`DATA_SOURCE`** ausente em produção é
  erro, e na Vercel só `firebase`/`sheets` (memória explícita continua para testar
  a tela localmente).

**A revisão do diff pendente (Desligar + SGCP) também pegou:** dado pessoal de
desligamento nas entradas novas deste diário (retirado), o PUT de funcionário
aceitando os campos de desligamento (agora 422), justa causa indo para o SGCP
(vai "Desligamento"), chamada ao SGCP sem exigir https/sem timeout (corrigido), e
no SGCP dois sistemas com o mesmo segredo (agora 503).

**Segunda rodada da revisão:** os `create*` montavam `{ id: novoId(), ...dados }`,
então um `id` no corpo do POST ganhava e o `criar` sobrescrevia um registro de
outra sede (a rota confere só a sede de destino). O `id` foi para **depois** do
spread nos 16 cadastros, com teste de regressão que cai sem a correção. A
terceira rodada achou a variante `idFixo` no POST de rotina (o corpo escolhia o
id do bloco): virou parâmetro interno de `createRotina`, que só a materialização
passa — o corpo do pedido não o alcança mais.

O que ainda está aberto da auditoria fica registrado no vault, não neste diário
público.

425 testes (Orkestria) e 12 (vagas do SGCP), `tsc` 0, build 0, 7 mutantes mortos
— um por correção.

---

## 2026-10-13 — Posto extinto, checkbox "Ativo" fora, e um desligamento no Pré Sul (4 → 3)

> Este diário é público (repositório aberto no GitHub) e aparece em `/da-ata`:
> **nome de quem foi desligado e motivo de desligamento não entram aqui**.

Pedido do dono: um ASG do Pré Sul saiu e o posto não será reposto — o Pré Sul
vai de 4 para 3, sem vaga. O desenho do Desligar guardava a rota de quem sai como
**posto vago** — certo quando alguém vem, errado quando o quadro **diminui**: a
rota ficaria para sempre no "Assume o posto de" como vaga que não existe.

### Posto extinto

Com a vaga desmarcada, o modal pergunta: **"O posto continua — a rota fica
guardada"** (padrão) ou **"O posto deixa de existir — o quadro diminui e a rota é
apagada"**. Extinto: a rota sai no mesmo lote do desligamento, o cadastro ganha
`posto_extinto` (não aparece como posto vago, e "Abrir vaga" some da linha e é
recusado no servidor). Posto extinto **com** vaga se contradiz e é recusado sem
gravar nada.

### Checkbox "Ativo" saiu do cadastro

Era o caminho antigo de saída, sem data, sem motivo e sem vaga. Cuidado que ele
escondia: era o checkbox que mandava `ativo: true` no cadastro novo — sem ele, a
pessoa recém-cadastrada nasceria sem `ativo` e sumiria das telas. O
`createFuncionario` agora grava `ativo: true` quando o campo não vem (o `tsc`
pegou a primeira versão, que punha o padrão antes do spread e era sobrescrito).

### O desligamento no Pré Sul, em produção

Escrita direta no Firestore, com a regra do serviço para posto extinto: data e
motivo gravados no cadastro, inativo, `posto_extinto`; saíram os **18 blocos
planejados de 09/10** e os **18 itens da rota**. Os blocos anteriores ficaram como
histórico. O Pré Sul passou a ter **3 pessoas ativas**. Como a rota foi apagada,
nem a versão hoje no ar (que ainda não olha quem saiu) gera bloco para o posto.

⚠ Parte das tarefas desse posto fica sem quem faça; elas continuam no cadastro
para encaixar à mão.

Backup local, fora do repositório (pasta Downloads da máquina de quem rodou).
**Medido na tela** (memória): sem "Ativo" no Editar; com a vaga marcada as opções
de posto não aparecem, desmarcada aparecem com "continua" marcado. 3 testes novos,
408 no total, `tsc` 0, build 0.

**Arquivos:** `services/funcionariosService.ts`, `app/(app)/funcionarios/page.tsx`,
`types/Funcionario.ts`, `lib/schema.ts`, `docs/02-modelo-de-dados.md`,
`testes/desligar.test.ts`.

---

## 2026-10-13 — Desligar: abrir a vaga passa a ser escolha

*"Tem que ter a opção de querer abrir a vaga ou não."* O modal de desligamento
ganhou a caixinha **"Abrir vaga de substituição no SGCP"**, marcada por padrão.
Desmarcada, o desligamento acontece igual (data, motivo, blocos, posto vago) e
nada vai ao SGCP; a linha fica com **"Abrir vaga"** para quem mudar de ideia. No
motivo "Abandono de emprego" a caixinha nem aparece — essa vaga é do Chromos.

No servidor é `abrirVaga: false` no corpo de `/desligar`; ausente continua
abrindo. **Medido na tela:** caixinha marcada ao abrir; some no abandono e volta
em "Transferência"; desmarcada, a resposta foi *"não foi pedida no desligamento"*
— e não "integração não configurada", o que prova que a escolha chegou ao
servidor. 1 teste novo (desliga sem vaga, sem chamar o SGCP, e abre depois pelo
botão), 405 no total, `tsc` 0, build 0.

**Arquivos:** `services/funcionariosService.ts`, `app/(app)/funcionarios/page.tsx`,
`testes/desligar.test.ts`.

---

## 2026-10-13 — "Excluir" virou "Desligar": data, motivo, posto vago e vaga no SGCP

Pedido do dono: *"Excluir vai virar desligar → com data e motivo → vai abrir uma
vaga ao SGCP"*.

### Por que o Excluir não servia

`deleteFuncionario` recusa quem tem rota ou histórico — ou seja, quase todo
mundo — e manda "Editar e desmarcar Ativo". Quem saía virava um checkbox: sem
data, sem motivo, sem ninguém avisado. E desmarcar escondia um furo: **a geração
do dia criava blocos para inativo**, porque nada em `projetarDiaDaRota` olhava
`ativo`. Em produção não doeu ainda (0 inativos em 122), mas o primeiro
desligamento ia mostrar.

### O que acontece ao desligar

No cadastro de funcionário o botão é **Desligar** (o Excluir sumiu dessa tela via
`permissao.excluir`), com modal de **data** e **motivo**:

- grava `desligado_em` e `motivo_desligamento` — a pessoa **não é apagada**;
- tira da agenda os blocos ainda **planejados** a partir da data; bloco com
  realizado fica (mesma regra do "Assume o posto de");
- a **rota padrão fica**: vira **posto vago**, e o "Assume o posto de" passa a
  listar "Fulana — posto vago desde dd/mm". Quando alguém assume, a substituição
  grava `substituido_por` no cadastro de quem saiu e o posto deixa de ser vago;
- **abre a vaga no SGCP** (`POST /api/vagas-externas`) com cargo do cadastro (ou
  ASG), setor Infraestrutura, sigla da sede, quem saiu, o motivo, o supervisor
  que pediu e, na descrição, **as tarefas da rota** — o que o Chromos queria ter
  na vaga. O código da vaga fica em `vaga_sgcp`.

**Data futura = aviso prévio**: a vaga abre já, a pessoa segue na agenda até a
véspera. Para não ensinar o desligamento a cada um dos mais de dez filtros por
`ativo` das telas, a listagem do serviço entrega `ativo = false` quando a data
chega (`comAtivoDoDia`), e só onde a data importa (geração, coluna da agenda,
sugestão da paleta) entra `noQuadro(f, data)`.

**Abandono de emprego não abre vaga daqui**: o Chromos já abre a dele depois de
15 dias de falta — abrir aqui também daria duas vagas para o mesmo posto.

**A vaga pode falhar e o desligamento não espera por ela.** SGCP fora do ar, sede
que não existe lá (a **CESIU** — decisão do dono: o RH cadastra no SGCP) ou
integração não configurada: o desligamento fica gravado, a tela diz por que a
vaga não abriu, e a linha ganha **"Abrir vaga"** para tentar de novo. É idempotente
nas duas pontas (`vaga_sgcp` aqui; id `orkestria_<funcionário>` lá).

A geração ganhou o motivo `fora_do_quadro` (desligado na data ou inativo), com a
frase "desligado(a) desde dd/mm — posto vago" no resultado do "Gerar o dia".

### No SGCP (outro repositório)

`api/vagas-externas.ts` aceitava só o Chromos. Agora **o token diz quem fala**:
`SGPC_VAGAS_TOKEN` é o do Chromos e `SGPC_VAGAS_TOKEN_ORKESTRIA` o do Orkestria,
e o corpo não pode alegar outro sistema (mutante "acreditar no corpo" morto). Id,
`origem` e textos por sistema. 3 testes novos, 455 na suíte do SGCP.

### Para funcionar em produção (falta configurar)

1. SGCP na Vercel: `SGPC_VAGAS_TOKEN_ORKESTRIA = <segredo>`;
2. Orkestria na Vercel: `SGCP_VAGAS_URL = https://<domínio do SGCP>/api/vagas-externas`
   e `SGCP_VAGAS_TOKEN = <o mesmo segredo>`;
3. RH cadastrar a CESIU nas sedes do SGCP.

Sem isso o Desligar funciona e só a vaga não abre — a tela diz.

**Medido na tela** (banco de memória, cadastro de teste): uma pessoa desligada
para 14/10 → aviso *"A vaga não foi aberta: A integração com o SGCP não está
configurada"*, selo **"DESLIGA EM 14/10/2026"**, botão **"Abrir vaga"**; agenda de
13/10 com as 4 colunas, de 14/10 com 3; no "+ Novo funcionário", o "Assume o posto
de" oferece *"<nome> — posto vago desde 14/10/2026"*. `tsc` 0, build 0, 404 testes
(18 novos), 3 mutantes mortos (bloco realizado saindo; o próprio dia ainda contando;
abandono abrindo vaga).

**Arquivos:** `lib/desligamento.ts`, `lib/projecaoDia.ts`, `services/funcionariosService.ts`,
`services/modelosService.ts`, `app/api/funcionarios/[id]/desligar/route.ts`,
`app/api/funcionarios/[id]/vaga/route.ts`, `app/(app)/funcionarios/page.tsx`,
`app/(app)/rotinas/page.tsx`, `components/agenda/TaskPalette.tsx`,
`components/CrudManager.tsx`, `types/Funcionario.ts`, `lib/schema.ts`,
`docs/02-modelo-de-dados.md`, `.env.example`, `testes/desligar.test.ts`.
SGCP: `api/vagas-externas.ts`, `api/vagas-externas.test.ts`.

---

## 2026-10-07 — DT 1 e DT 2 conferidas contra as planilhas; 8 buracos preenchidos na DT 2

Pergunta do dono: as rotas padrão estão iguais às planilhas? Confronto item a
item (início, duração e tarefa). **Sem mudança de código** — escrita direta no
Firestore, por isso esta entrada.

**DT 1 × Infantil (.ods): igual.** 395 de 396; a que falta é a da Jeysiane
15:00–15:00 (zero minuto), descartada de propósito em 15/09. O leitor de `.ods`
de 15/09 tinha sumido do scratchpad e foi reescrito; reproduz a importação
(390 + 6 devolvidas à rota − 1 descartada = 395).

**DT 2 × "DT2.xlsx": 260 de 284 antes do conserto.** 18 das 26 pessoas idênticas.
O resto:

1. **8 tarefas de "apoio/suporte durante o intervalo dos alunos" faltavam** — a
   importação de junho as descartou pela palavra "intervalo" na descrição, o mesmo
   defeito do Infantil. Na agenda viravam **tempo ocioso** (o print do dono mostrava
   os buracos na Aliciane e na Aline). **Preenchidos** por decisão do dono:
   Aliciane 08:45 e 15:00, Luzirene 09:00 e 15:00, Verônica 08:50, Renata 08:45,
   Tailane 08:45, Aline 09:00 — 6 tarefas novas (uma por local, categoria c8) e 8
   itens. O script recusava gravar se algum buraco não estivesse vazio (item da rota,
   intervalo ou fora do expediente). DT 2: 192 → 198 tarefas, 277 → 285 itens.
   Os intervalos dessas pessoas estavam certos — a hachura clara na agenda era só
   tempo vago.
2. **16 durações em que a planilha se contradiz** (13 da Luziane, 3 do Jean): a
   coluna TEMPO não bate com início/fim, e a importação seguiu o TEMPO. Decisão do
   dono: **vale o horário, igual no Benfica**. Aplicado nos 16 itens e no
   `tempo_base_min` das 12 tarefas de uso único (o "Apoio Cantina" da Luziane, 2×
   com durações diferentes, mudou só nos itens). A rota pelo TEMPO deixava a
   Luziane com 4 sobreposições e o "Recolher garrafas" das 11:20 invadindo o
   almoço — pelo horário a escada fecha sem nenhuma. O script simulou o dia antes
   de gravar e barrava só conflito NOVO: as sobreposições do Jean às 07:05 e 15:35
   são da própria planilha (duas linhas no mesmo horário) e seguem do mesmo
   tamanho. Backup em `Downloads/backup-duracoes-dt2-2026-10-07T17-49-13-435Z.json`.
   **Depois disso: DT 2 × planilha = 284 de 284.**
3. **1 item só na rota**: Fernanda/Zenir (07:00–17:00) às 06:05, 55 min, "Limpeza
   das salas de aula do 2º andar" — antes da entrada dela e sem linha na planilha.
   **Removido** por decisão do dono (a tarefa fica no cadastro). A rota da DT 2
   ficou com 284 itens, exatamente os da planilha. ⚠ O bloco de 07/10 gerado
   desse item continua na agenda (planejada) — gerar o dia não apaga.
   Backup em `Downloads/backup-item-0605-dt2-2026-10-07T17-52-37-068Z.json`.

Restam duas sobreposições antigas, ambas da importação de junho e espelho da
planilha: Aliciane às 14:15 (garrafas × WC do camarim) e Aline às 07:05 (WCs da
quadra × garrafas). Os dias já gerados recebem os 8 itens no próximo "Gerar o dia".
Backup em `Downloads/backup-buracos-dt2-2026-10-07T17-46-13-560Z.json`.

---

## 2026-10-07 — As 26 pessoas da Dionísio Torres original foram para a DT 2

Pergunta do dono: a "Rota de Trabalho DT2.xlsx" e a do Infantil (.ods) foram
importadas? **Sem mudança de código** — entrada de registro, porque a escrita
foi direta no Firestore e não passa pela auditoria.

- **Infantil (.ods): sim**, desde 15/09, na DT 1 (37 pessoas, 395 itens).
- **"DT2.xlsx": o conteúdo já estava no sistema, mas na sede errada.** As 26 abas
  são as 26 pessoas importadas em **24/06** — a "Dionísio Torres" de antes do
  Infantil. Pelo nome do CABEÇALHO, as 26 batem uma a uma. A DT 2 estava vazia
  desde que foi criada em 15/09 "para a próxima planilha".

Decisão do dono: *"são da DT2, pode mover"*. A tela recusa trocar de sede quem
tem vínculo (`FUNCIONARIO_SEDE_COM_VINCULOS` — "migração assistida"), então foi
por script, com inventário antes:

| | Foi para a DT 2 | Ficou na DT 1 | Compartilhado |
|---|---|---|---|
| Pessoas | 26 | 37 | — |
| Tarefas | 192 | 195 | **0** |
| Locais | 21 | 189 | **0** |
| Itens de rota | 277 | 395 | — |
| Blocos de agenda | 1.670 (24/06 → hoje) | 395 | — |

A separação era limpa: nenhuma tarefa ou local usado pelos dois grupos, e 0
realizados, ausências, qualificações, tempos pessoais ou eventuais das 26. Os
blocos antigos (junho a agosto) foram junto — o bloco tem de estar na sede da
tarefa e do local dele, senão a regra de hierarquia quebra.

Para nada mudar de comportamento:
- `bloco_agenda_min=15`, que a DT 1 tinha por sede, foi **copiado para a DT 2**;
- a **Larissa** (única supervisora com a DT 1 no escopo) ganhou a DT 2 em
  `sedes_extra`. **Ela precisa sair e entrar de novo** — o escopo vai na sessão.

**Conferido lendo de volta:** nas duas sedes, 0 item de rota, 0 bloco e 0 tarefa
apontando para fora da própria sede. Blocos de hoje: 277 na DT 2, 395 na DT 1.
Backup em `Downloads/backup-mover-dt2-2026-10-07T17-01-20-351Z.json`.

Os homônimos de 15/09 se dividiram: Renata e Aline agora têm uma em cada sede;
Fernanda/Zenir ×2 e A Definir ×2 continuam juntos, na DT 2.

**Ficou em aberto, sem resposta ainda** (nada foi mexido nisso):
- **6 abas com nome diferente do cabeçalho**: Alessandra/Veronica A., Suyane/
  Virginia, Mariza/Tailane, Erica/Aliciane, "Portaria… VIT"/Jean, "Zenir e
  Fernanda"/Fernanda/Zenir. O sistema segue com o nome do cabeçalho. Se for troca
  de pessoa, o caminho é "assume o posto de";
- **rotas com 1–2 tarefas a mais na planilha** (Naiane, Benedita, Verônica,
  Luzirene, Renata, Aline) — falta comparar item a item.

---

## 2026-10-06 — Resumo executivo para o Chromos, e a régua de ocupação vira uma só

O Chromos (hub da Infraestrutura) pediu duas leituras do Orkestria com um token
só (`ORKESTRIA_TOKEN`), no estilo do resumo executivo do Serv3: as tarefas de uma
pessoa por **matrícula** e os números da operação por sede. Saiu a segunda; a
primeira está travada por falta de dado.

### `GET /api/chromos/resumo?de=AAAA-MM&ate=AAAA-MM`

`Authorization: Bearer <ORKESTRIA_TOKEN>`. Sem a variável: **503** (fechado,
nunca aberto). Token errado ou ausente: **401**. `de > ate`, formato inválido ou
só uma ponta: **400**. Sem `de`/`ate`: mês corrente em Fortaleza. Cache de 5 min.
O `middleware.ts` passou a deixar `/api/chromos/` entrar sem cookie — o portão é o
token, conferido na rota (hash + `timingSafeEqual`).

Ajustes ao que o Chromos propôs, porque é o que existe de fato:
- `ocupacaoMediaPct` é a **média das ocupações individuais** (o que as telas
  sempre mostraram), não horas ÷ horas;
- `diasFechados` virou **`diasConferidos`** — aqui "dia fechado" é sede que não abre
  (feriado). Conferido = dia da sede em que todo bloco tem realizado;
- entraram `execucoesParciais`, `execucoesOutras` (remanejada/cancelada) e
  **`execucoesSemRegistro`**: as seis contas somam sempre `execucoesPrevistas`;
- `codigo` da sede vai junto do nome (o Serv3 identifica a sede pelo código).

Ocupação por **pessoa** (sede dela); execução por **bloco** (sede do bloco — o
remanejo conta onde o trabalho foi feito). `porGrupo` e `geral` calculados sobre o
conjunto, nunca somando linhas.

### A régua estava copiada em duas telas

Dashboard e Panorama faziam a mesma conta de ocupação cada um do seu jeito
escrito à mão. Com um terceiro consumidor, cópia vira número diferente para a
mesma pergunta. Agora é `ocupacaoPorPessoa` + `resumoDeOcupacao` em
`lib/calculations.ts`, usadas pelas duas telas **e** pelo resumo.

**Medido:** na mesma sede e período (memória, DT set–out), Dashboard 96% · 1h20 ·
0 sobrecarga · 44 blocos; rota 95.9 · 1.3 h · 0 · 44. Panorama renderiza igual, sem
erro de console. **No Firestore real** (servidor local lendo produção, só leitura):
200, 6 sedes, a soma das execuções fecha com as previstas.

Números de set–out/2026: 50 pessoas, ocupação média 97.7%, 12 em sobrecarga (CESIU
3 de 3, Sul 1 8 de 11); **4.120 blocos previstos, 116 com realizado, 1 dia conferido**.

### Grupos e a operação real

`grupo` da sede é código (UNI, RAL, RDT, RPQ, RSU) → Universidade / Colégio. Dois
estavam fora do padrão e foram corrigidos **em produção** por decisão do dono:
CESIU `"Aldeota"` → `UNI`, Dionísio Torres 2 `""` → `RDT` (muda também o
agrupamento do Panorama).

⚠ **O realizado ainda é teste**: 116 registros em 3 dias (Sul 1 09/09, Pré Sul 22 e
23/09), todos "conforme", 81 deles do fechar-o-dia em um clique. O planejamento é
real desde setembro em CESIU, Sul 1, Sul 2, PQL 1, PQL 2 e Pré Sul.

### Matrícula: o campo nasceu, o dado não

O Orkestria **não guardava matrícula** — só id interno e nome, e há 9 nomes
repetidos entre os ativos. O que existia era texto na observação de 37 pessoas da
DT, com "001" em 13 delas. Criado `funcionarios.matricula` (opcional, no fim do
SCHEMA, no formulário de cadastro, em `docs/02`). Testado na tela: salvo "77" e
lido de volta. **A rota `tarefas-da-pessoa` só será construída quando o RH mandar
a planilha** nome + sede → matrícula; antes disso ela responderia `null` para todos.

### Ambiente

O `.env` voltou ao original (`DATA_SOURCE=firebase`), que estava em
`.env.bak-sessao` desde 17/09 — uma sessão trocou para memória e não destrocou.
Acrescentado `ORKESTRIA_TOKEN` local; em produção, ele precisa ser criado na Vercel.

15 testes novos (386 no total), 2 mutantes mortos (média do grupo pelas linhas;
um status sumindo da soma). Um teste meu nasceu cego: `execucoesOutras` era o
**resto** da conta, então a soma fechava por construção — passou a ser contado.

**Arquivos:** `lib/resumoExecutivo.ts`, `services/resumoExecutivoService.ts`,
`app/api/chromos/resumo/route.ts`, `middleware.ts`, `lib/calculations.ts`,
`app/(app)/dashboard/page.tsx`, `app/(app)/panorama/page.tsx`,
`app/(app)/funcionarios/page.tsx`, `types/Funcionario.ts`, `lib/schema.ts`,
`docs/02-modelo-de-dados.md`, `.env.example`, `testes/resumo-executivo.test.ts`.

---

## 2026-09-28 — CESIU: o que não cabe vai para depois da saída, e a ficha diz o que foi feito

Relato do dono: a equipe da CESIU tem mais tarefa do que jornada. Ela **desvia da
rota** para cobrir colega ou atender emergência, às vezes pulando item, às vezes
ficando depois do horário, e a planilha registra o excedente como uma lista sem
horário **depois da linha `SAIDA`**. Decisão dele, "por enquanto": *"tacar tudo
depois do horário e na ficha ele fala o que fez"*. **Sem mudança de código** —
entrada de registro, porque a escrita foi direta no Firestore.

### Por que não precisou de código

Três peças já existentes fazem a ideia funcionar sozinhas:
- a geração **não valida antes de criar** (`projetarDiaDaRota` não olha jornada);
  cria tudo e confere depois;
- bloco que **começa** na saída ou depois é `FORA_DO_EXPEDIENTE`, que a conferência
  do dia deixa de fora de propósito (`NAO_REPORTADOS` em `lib/validacaoDoDia.ts` —
  o comentário de lá já citava "27 blocos propositais da CESIU"). Na agenda ele
  ganha as listras e conta no "· N passam da saída" da coluna;
- a ficha imprime todo bloco não cancelado, com a caixa "Feito".

O único cuidado: nenhum item pode **cruzar** a saída — esse é `PASSA_DA_SAIDA`, que
é reportado. A rota de cada um termina exatamente na saída e os itens novos
começam nela: 0 cruzamentos.

### O que entrou

34 itens na `Rota padrão`, na ordem da planilha "utopia(2)", em sequência a partir
da saída, com o tempo já cadastrado de cada tarefa (a planilha não dá horário):

| | Saída | Depois da saída | Vai até | Ocupação |
|---|---|---|---|---|
| Gleydison | 17:00 | 8 | 18:40 | 99% → **119%** |
| Eveline | 18:00 | 14 | 20:50 | 98% → **131%** |
| Jeová | 21:00 | 12 | 23:15 | 97% → **126%** |

- **Segunda passada** (o lugar já está na rota da pessoa de manhã) reaproveita a
  mesma tarefa: os Consultórios 01–04, Ultrassom 02 e Vestiário da Eveline, os
  Consultórios 18/19 do Gleydison, o 36 do Jeová;
- Consultório 18/19 da Eveline e do Jeová tinham 3 tarefas cadastradas cada e a
  planilha não diz a atividade: ficou a que a sede **já usa na rota** ali
  ("Limpeza consultórios", a do Gleydison);
- 1 linha repetida do Jeová ("Recepção Principal (Area de atendimento)") entra uma vez;
- as linhas de recado ("Funcionário também efetua a limpeza da mangueira às terças
  e sextas…") não viraram item.

⚠ **A CESIU passa a aparecer em sobrecarga (119–131%)** — decisão aceita pelo dono:
é a demanda que existe e não cabe, e é o número que a importação da CESIU sempre
quis mostrar.
⚠ **A lista comum está nas três fichas** (Servidor, bebedouros, corredores,
recepções, Cons. 18/19), como na planilha. Se dois marcarem o mesmo item, conta
duas vezes.

**Conferido lendo de volta:** 125 → 159 itens; 0 órfãos, 0 no intervalo, 0
cruzando a saída. A única sobreposição é a de 5 min do Gleydison às 09:05, já
registrada em 17/09. **Não foi conferido na tela nem numa ficha impressa** — as
três afirmações acima vêm da leitura do código. Os 125 blocos de hoje (28/09)
já estavam gerados; os 34 novos entram quando alguém clicar "Gerar o dia"
(a geração é idempotente e só acrescenta o que falta).
Backup em `Downloads/backup-cesiu-possaida-2026-09-28T19-03-12-784Z.json`.

**O que ficou para depois** (discutido, não feito): cobertura com troca na Central
("cobre X no lugar de Y" quando ninguém está livre — hoje ela só propõe troca
100% segura, que na CESIU nunca existe) e um bloco de desvio/hora extra na ficha.
Serviços eventuais: **0 registros** em produção, em todas as sedes; realizado da
CESIU: 0.

---

## 2026-09-28 — Benfica conferido contra a planilha: já estava lá, 3 correções

Pedido: *"importar essa planilha do benfica ao orkestria"* ("Rota de Trabalho
asg- Benfica(1)", 4 abas). **Sem mudança de código** — entrada de registro,
porque a escrita foi direta no Firestore e não passa pela auditoria.

**O Benfica já estava importado desde 24/06**, desta mesma planilha: 4 pessoas,
62 itens, 55 tarefas. Reimportar teria duplicado tudo. Comparei item a item —
**60 de 63 batiam** — e, por decisão do dono, apliquei só a diferença:

| | Antes | Agora |
|---|---|---|
| Maria — intervalo | 16:00–**17:15** | 16:00–**17:00** |
| Maria — "Levar lanche dos professores e garrafas" | não existia | **17:00–17:15** (tarefa `christus_ben_t56`) |
| Tamires — Sala dos professores 15:35 | 20 min (sobrepunha a das 15:50) | **15 min** |
| Rejenildo — salas 104 a 106, 21:40 | 30 min (dia acabava 22:10) | **45 min**, até 22:25 |

**Por que o almoço da Maria tinha 1h15:** em junho os intervalos do Benfica foram
*inferidos pelas lacunas da rota*, e a linha do lanche não tinha entrado — a
lacuna de 75 min virou almoço. A planilha diz `Intervalo - 16h00min às 17h00min`.

**Onde a coluna D e o horário discordam, mandou o horário.** A importação de junho
usou a D (duração); a D errada gerava a sobreposição da Tamires e o buraco de
20 min no fim do Rejenildo. Nos dois casos, corrigidos **item da rota E
`tempo_base_min` da tarefa** — as duas tarefas são de uso único, e o
`createRotina` usa o tempo da tarefa, não a duração do item, para regra fixa.

⚠ **Sobrou 1 sobreposição de 5 min, da planilha:** Maria, "Hospital simulado"
13:35–14:45 e "Recepção odontologia" começando 14:40. Já existia em produção;
deixada como está, como na CESIU — corrigir seria inventar horário.

Ficou como estava, e fica anotado: **as 56 tarefas do Benfica moram num local
só, "Geral"** (as sedes importadas depois têm um local por lugar, com metragem).
Separar foi oferecido e não escolhido agora.

**Conferido lendo de volta:** planilha × produção item a item, 63 = 63; 0
órfãos, 0 fora do turno, 0 em intervalo. Ocupação 98% / 98% / 98% / 99%. Não
havia blocos gerados depois de julho, então nada de agenda precisou ser mexido.
Backup em `Downloads/backup-benfica-2026-09-28T18-48-55-554Z.json`.

---

## 2026-09-17 — CESIU atualizada pela planilha "utopia(2)"

Relato do dono: *"o Gleydson entra 7 e sai 17h, no sistema tá 6h30 16h30"*.

**Não era erro de digitação no cadastro.** O sistema estava fiel à planilha
anterior, cujo cabeçalho dizia `ENTRADA 6:30 / SAIDA 16:30`. A planilha nova
corrige o horário **e reescreve a rota dele**: das 45 tarefas novas, só **2**
coincidem com as 36 antigas.

Por isso trocar só o campo seria pior que não mexer: a rota gravada começava
06:40, e com a jornada em 07:00 os itens de 06:40, 06:50 e 06:55 passariam a
cair fora do expediente — que desde 15/09 **bloqueia**. A geração pularia os
três todo dia, em silêncio.

| | Antes | Agora |
|---|---|---|
| Gleydison | 33 itens, 06:30–16:30 | **45 itens, 07:00–17:00** |
| Eveline | 42 itens | **38 itens** |
| Jeová | 42 itens | 42 — **idêntico**, nada mudou |

Total: 117 → **125 itens**, +2 locais, +25 tarefas, 32 itens antigos apagados
(85 reaproveitaram o id, então os vínculos de proveniência sobrevivem).

A planilha (2) consertou sozinha os dois defeitos que obrigaram a cortar linhas
na (1): o `Consultório 12` com fim antes do início e as seis tarefas da Eveline
dentro do almoço. **Nenhuma linha precisou ser descartada desta vez.**

⚠ **Sobrou uma sobreposição de 5 min** no Gleydison: a linha 12 termina 09:10 e
a 13 começa 09:05. Importada como está, de propósito — corrigir seria inventar
horário. A geração vai pular um dos dois blocos e dizer qual.

**Os 117 blocos de hoje foram apagados** (todos ainda "planejada", nenhum à mão,
nenhum com realizado). **A geração NÃO foi refeita por script**: não há `tsx`
no projeto para rodar o serviço de fora, e reimplementar a materialização aqui
seria a regra em dois lugares. O dia se gera num clique na tela, pelo serviço de
verdade — que é também o único lugar onde aquela sobreposição é pega e mostrada.

**Conferido lendo de volta:** 0 órfãos, 0 fora do turno, 0 em intervalo. Ocupação
99% / 98% / 98%. Backup em `Downloads/backup-cesiu2-2026-09-17T13-30-14-708Z.json`.

---

## 2026-09-15 — Passar da saída também pergunta

*"Faz o mesmo para quando passa da saída."* Nasceu o código `PASSA_DA_SAIDA`,
autorizável como os outros três.

**Isto reverte uma decisão anterior**, que estava escrita só num comentário:
*"a tarefa não pode INICIAR fora do expediente, mas PODE terminar depois da
saída — a decisão da ata é 'pode terminar, não iniciar fora'"*. Passava calado, e
o card só ganhava as listras. Agora para e pergunta: hora extra é decisão de quem
assina, não silêncio do software.

**Medi antes de mexer**, porque erro novo faz a geração PULAR o item: dos **1.555
itens de rota em produção, zero** terminam depois da saída — nenhuma sede
perde bloco na geração. Existem 196 blocos já gravados assim; validação só roda
em criação/edição, então eles ficam onde estão e só perguntam se alguém os
mover.

A regra é `else if` do `FORA_DO_EXPEDIENTE` de propósito: quem começa depois da
saída satisfaz as duas condições, e duas mensagens para o mesmo bloco é ruído na
caixa de autorização.

**Um teste meu nasceu cego.** O caso "uma mensagem, não duas" usava início às
05:00 — que termina 05:23, antes das 16:00 —, então as duas condições nunca eram
verdadeiras juntas e trocar `else if` por `if` não o derrubava. Só apareceu no
teste de mutação. Corrigido para 16:30, e agora o mutante morre.

Outro achado: **nenhum teste cobria a regra antiga**. Ela vivia no comentário e
mais nada — mudá-la não quebrou nada porque não havia o que quebrar.

**Medido na tela:** bloco em 15:50 com 40 min abre *"Tarefa termina 16:30,
depois da saída de Aurilene (16:00)"*; autorizado, fica com as listras. O bloco
que termina **em 16:00 em ponto** não é marcado. 5 testes novos (14 no arquivo),
3 mutantes mortos, 371 no total.

**Arquivos:** `lib/validations.ts`, `testes/autorizar-conflito.test.ts`.

---

## 2026-09-15 — Fora do expediente passou a perguntar em vez de barrar

*"O sistema mostra erro quando quer colocar uma tarefa fora do horário, eu acho
que tem que aparecer um modal avisando, e se a pessoa quiser autorizar."*

`FORA_DO_EXPEDIENTE` entrou na lista dos erros autorizáveis, junto com
`INTERVALO` e `SOBREPOSICAO`. Cobrir turno vago e emendar hora extra são
decisões do supervisor, não do software — e a autorização continua ficando
registrada ("autorizado manualmente" na mensagem e no histórico).

Continuam bloqueando de vez os erros que **autorizar não resolve**: restrição de
gênero, requisito faltando ou vencido, tarefa sem tempo previsto, funcionário
sem jornada e janela de horário. Autorizar não dá treinamento a ninguém.

### O risco não era o código novo, era onde ele mora

A lista estava em **dois lugares**: `CODIGOS_AUTORIZAVEIS` no `rotinasService` e
uma cópia escrita à mão no `page.tsx` (`a.codigo === "INTERVALO" || ...`). Mexer
num só produz o pior defeito possível: **uma tela que pergunta "autoriza?" e um
servidor que recusa assim mesmo** — ou o inverso, erro seco sem caixa nenhuma.

Agora a lista mora em `lib/validations.ts`, que é onde a doutrina do projeto já
mandava (função pura usada no cliente E no servidor), com `podeAutorizar()`.
E existe um teste que **varre `app/`, `components/` e `services/` procurando
qualquer comparação literal com esses códigos** — se alguém reescrever a lista
numa tela, a suíte cai.

**Medido na tela:** editar um bloco da Aurilene (06:00–16:00) para 05:00 abre
*"Autorizar conflito manualmente? — ⚠ Tarefa inicia fora do expediente de
Aurilene (06:00–16:00)"*; autorizando, o card vai para **05:00–05:20** e a tarja
fica *"(autorizado manualmente)"*. 9 testes novos, 2 mutantes mortos (tirar o
código da lista; reintroduzir a cópia na tela). 366 testes.

**Arquivos:** `lib/validations.ts`, `services/rotinasService.ts`,
`app/(app)/rotinas/page.tsx`, `testes/autorizar-conflito.test.ts`.

---

## 2026-09-15 — Infantil DT importado na DT 1 (37 pessoas)

Planilha `.ods` do Colégio Christus Infantil DT.01, 37 abas. **Sem mudança de
código** — entrada de registro, porque a escrita foi direta no Firestore.

Não há odfpy, pandas nem LibreOffice nesta máquina, então o leitor de `.ods`
foi escrito na mão (é um ZIP com `content.xml`). Duas armadilhas do formato:
`table:number-columns-repeated` (célula vazia repetida 200× é UMA tag — sem
expandir, tudo desloca) e hora que não está no texto e sim em
`office:time-value="PT07H00M00S"`.

**Antes:** Dionísio Torres com 26 pessoas e 277 itens.
**Depois:** "Dionísio Torres 1" com **63 pessoas, 210 locais, 387 tarefas e 672
itens**. Criada a "Dionísio Torres 2" vazia, para a próxima planilha.

### O defeito que quase entrou

Em **18 das 37 abas o nome da aba e o do cabeçalho são pessoas diferentes** —
sete abas dizem "BRENDA DE SOUSA". A matrícula não desempata: `001` aparece 13
vezes. Decisão do dono: importar tudo assim mesmo. **Usei o nome da ABA** e
guardei o do cabeçalho na observação de cada um dos 18, com um ⚠ pedindo para
conferir de quem é a rota.

Isso contradiz a resposta anterior de que as 11 abas com rota idêntica seriam
reais ("cada uma numa sala"): as seis iguais têm também o mesmo cabeçalho e a
mesma matrícula, o que é cópia não terminada. Ficou registrado e o dono seguiu.

### Três erros meus no caminho, que valem a nota

1. **Nomes** — o regex pegou `1 º HORÁRIO` em vez de `002: NEURICE BORGES`, e a
   planilha saiu com 37 pessoas chamadas "º HORÁRIO".
2. **Aba deslocada** — a da Francisca começa na coluna B; sem medir o
   deslocamento, ela era lida como vazia.
3. **Heredoc comeu a barra** — `\b` no regex virou o caractere backspace
   (`\x08`), e TODAS as 108 pausas viraram tarefa. O plano tinha 497 itens em
   vez de 395 e ninguém teria intervalo. É a terceira vez que esta armadilha
   morde; script com regex vai pela ferramenta de escrita, não por heredoc.

### Defeitos da planilha tratados

- **1 intervalo descartado**: "Intervalo almoço 01:10–14:40" da Antonia Bernadete
  (13h30 de almoço). Provavelmente 13:10, mas adivinhar não é meu papel — ela
  ficou **sem almoço**, para a coordenação corrigir;
- **6 linhas voltaram a ser tarefa**: "Limpeza de sala no momento do intervalo"
  estava classificada como pausa;
- 1 linha descartada (JEYSIANE, 15:00–15:00);
- **20 abas com rota fora do turno declarado** — onde cabeçalho e linhas
  discordam, mandam as linhas, e a jornada foi gravada pela rota real.

**Conferido lendo de volta:** os 395 itens importados geram sem um bloqueio
sequer. Os 15 problemas que a varredura da sede acusa (3 fora do turno, 3 em
intervalo, 9 sobreposições) são todos de gente que **já estava lá antes**:
Luziane, Fernanda/Zenir, Jean, Aliciane, Virginia.

⚠ **Nomes repetidos na DT 1**: Renata ×2, Aline ×2, Fernanda/Zenir ×2 e
"A Definir" ×2. A agenda mostra duas colunas com o mesmo rótulo.
⚠ **63 colunas num dia só** — era o risco avisado ao propor sede separada.

Cópia do estado anterior em `Downloads/backup-dt-2026-09-15T20-03-13-205Z.json`.

---

## 2026-09-15 — A rota é do posto, não da pessoa

*"Jorge assumiu o lugar do Assis em 15/09: a partir do dia 15 aparece Jorge no
lugar do Assis, e antes do dia 15 é o Assis."*

O caminho barato seria **renomear** o cadastro — um registro só, zero código. Ele
está descartado por um motivo que vale escrever: o bloco guarda o **id** do
funcionário e a tela lê o nome desse id na hora de desenhar. Renomear reescreve
o passado, e o dia 12/09, já realizado e confirmado, passaria a dizer que quem
trabalhou foi o Jorge. "Antes do dia 15 é o Assis" **só** sai com dois cadastros
e uma data de corte.

`substituirNoPosto(novo, antigo, aPartirDe)` faz três coisas: copia os itens da
rota padrão do antigo para o novo (e apaga os do antigo — deixar nos dois geraria
o dia em dobro), passa para o novo os blocos **a partir da data que ainda estão
só planejados**, e inativa o antigo com a observação de quem o substituiu.

**O que nunca se move: bloco com realizado registrado.** Mesmo caindo depois da
data — alguém pode ter trabalhado na manhã do próprio dia da troca, e isso é
histórico dele.

Na tela: dois campos no cadastro de funcionário, "Assume o posto de" e "A partir
de", que só aparecem **ao criar** e **quando há alguém naquela sede** para
substituir (`__novo` no formulário + `mostrarSe`). Editar alguém que já está na
casa não mostra nada disso.

Portão da doutrina, incluindo onde ele não encaixa: elimina recriar 20–50 itens
de rota na mão; é operação; **não reduz os cinco minutos** — é raro e caro, não
diário, e fingir o contrário seria trapaça; some quando a sede não tem outro
funcionário; o caminho básico segue completo sem preencher nada; e não dá para
derivar — só uma pessoa sabe quem substituiu quem.

**Medido na tela:** cadastrado "Jorge" assumindo o posto da Aurilene em 15/09 →
os 19 blocos dela no dia passaram para ele, a Aurilene ficou inativa com
*"Substituído por Jorge em 2026-09-15"*, e a coluna da agenda agora diz **Jorge**.
7 testes novos, 3 mutantes mortos (transferir sem olhar a data; mover o que já
foi realizado; não apagar a rota do antigo). 357 testes no total.

**Arquivos:** `services/funcionariosService.ts`, `app/api/funcionarios/route.ts`,
`app/(app)/funcionarios/page.tsx`, `components/CrudManager.tsx`,
`testes/substituir-no-posto.test.ts`.

---

## 2026-09-15 — Seletor de sede nos cadastros, e "Editar" no balãozinho

Dois pedidos do dono, um deles um bug que estava cegando quase todo mundo.

### As telas de cadastro mostravam só a sede principal

`CrudManager` pedia `/api/funcionarios` **sem `?sede=`**. O servidor nunca
agrega (é regra de arquitetura: uma sede por vez, um `where` só), então caía em
`sessao.sede_id`. Quem opera várias sedes via apenas a primeira — e quem tinha a
principal vazia abria a tela em branco.

Medido em produção: **6 dos 7 supervisores são multi-sede**. A Larissa opera 12
sedes e via 1. O Geovane tem a Parquelândia 3 (vazia) como principal e operava
PQL1 e PQL2 — para ele as listas abriam **sem nada**, que foi o relato.

O servidor já aceitava `?sede=` nas três rotas e `/api/sedes` já devolvia o
escopo inteiro (o comentário de lá até dizia que era "para o seletor de quem
opera mais de uma"). Faltava o seletor. Agora `CrudManager` tem `porSede`,
ligado em funcionários, locais e tarefas. Some sozinho para quem tem uma sede
só; administrador continua abrindo em "Todas as sedes".

### "Editar" no lugar de "Fechar"

O balãozinho do card ganhou **×** no canto e trocou "Fechar" por **Editar**, que
muda **hora e duração ali mesmo** — o caminho sem arrastar que faltava (foi no
arrasto que o teste de usabilidade travou 20 min).

Uma chamada só ao servidor, não `redimensionar` seguido de `mover`: em duas, a
segunda valida contra o estado da primeira ainda não confirmado e a pessoa leva
**duas** caixas de conflito para uma edição. `updateRotina` já aceitava os dois
campos juntos.

Card que junta blocos iguais e seguidos não abre a edição (mexer só no primeiro
desmancharia a junção em silêncio) — o botão fica apagado com a explicação.

**Medido na tela:** seletor filtrando (Aldeota vazia → estado vazio; Dionísio →
os 4); edição de 07:00–07:20/20min para 07:30/45min → 422, caixa "Autorizar
conflito manualmente?" com a sobreposição certa, autorizado → card em
**07:30–08:15, 45min**. `tsc` 0, build 0, 350 testes.

**Arquivos:** `components/CrudManager.tsx`, `components/agenda/BalaoDetalhe.tsx`,
`components/agenda/AgendaGrid.tsx`, `app/(app)/rotinas/page.tsx`, e as três telas
de cadastro.

---

## 2026-09-15 — Pré Sul criado do zero (equipe do Murilo)

Planilha "Rota de Trabalho Asg - Pré Sul", aba do Murilo — **Murilo é o
supervisor**, não funcionário; a aba traz a equipe dele. **Sem mudança de
código**: entrada de registro, porque a escrita foi direta no Firestore e não
passa pela auditoria.

A sede `christus_psul` estava **zerada**. Foram criados: 4 funcionários
(Luziana 06:30–13:15 · Thaila 07:00–17:00 · Emanuel 09:00–19:00 · Cibelly
06:30–16:30, todos `seg_sex`), 54 locais, 56 tarefas e 73 itens de `Rota padrão`.

Formato diferente da CESIU: a coluna "SETOR" traz **verbo + lugar** ("MOPEAR O WC
FEMININO DO IDIOMAS"). O nome da tarefa é a frase inteira (é o que aparece no
card e o que o supervisor reconhece) e o local é a frase sem o verbo. Em três
frases não deu para separar e o local ficou com a frase toda — estão marcadas
nas observações.

Dois defeitos da planilha corrigidos na leitura:
- **`INVERVALO`** (L60 do Emanuel, 12:00–13:30) — almoço escrito errado. Sem
  tratar, virava tarefa e ele ficava sem almoço;
- os 24 "recados" misturados às tarefas ("se for seu dia…", "participa dos
  simulados aos sábados") viraram **observação do funcionário**, não rotina.

**Conferido lendo de volta:** 0 órfãos, 0 fora do turno, 0 em intervalo, 0
sobreposições. Ocupação: **100% nos quatro** — a rota preenche a jornada
líquida inteira, sem folga.

⚠ Aberto para o RH: **Luziana faz 6h45 com uma pausa de 15 min**, sem intervalo
de 1h. Está assim na planilha; foi importado como está, com aviso ao dono.

Falta a outra aba ("LOCAÇÕES COLABORADORES", 5 pessoas com rota + Tiago e Tiago
Nascimento sem nenhuma), que tem layout diferente.

---

## 2026-09-15 — Rota padrão da CESIU trocada em produção

Planilha nova ("Rota de Trabalho ASG- CESIU Rota Diaria utopia"), 3 abas. **Não
houve mudança de código**: esta entrada existe porque a gravação foi direta no
Firestore e **não passa pelo decorator de auditoria** — sem ela, não há registro
nenhum de que isto aconteceu.

**Antes:** 304 itens em 2 camadas (`Rota padrão` 152 + `Padrão - Terça` 152).
**Depois:** 117 itens numa camada só — Gleydison 33 · Eveline 42 · Jeová 42.
Também: +3 locais, +7 tarefas; intervalos de Gleydison e Eveline reduzidos ao
almoço, por decisão do dono ("a planilha manda").

Decisões que foram do dono, não minhas:
- **almoço da Eveline preservado** — a escada dela é contínua das 08:00 às 18:00,
  sem um buraco; "a planilha manda" ao pé da letra apagaria o intervalo dela.
  Ficaram de fora as 6 tarefas que caíam no 13:00–14:30;
- as 3 linhas do Gleydison com horário voltando no tempo (Consultório 12 em
  11:55–11:35) ficaram de fora, para a supervisão corrigir;
- as 19 linhas sem horário **não couberam** (a escada dos três acaba exatamente
  no fim do turno), mas os locais/tarefas foram cadastrados.

**Conferido lendo de volta:** 0 órfãos, 0 fora do turno, 0 em intervalo, 0
sobreposições — os 117 geram limpos. Ocupação resultante: 97% / 100% / 98%,
ou seja, a rota nova não deixa folga nenhuma.

Cópia do estado anterior em `Downloads/backup-cesiu-2026-09-15T17-17-09-132Z.json`
(é o único caminho de volta da camada `Padrão - Terça`).

---

## 2026-09-15 — O tutorial parou de emboscar

Queixa do dono: *"parece que se eu saio e volto para a tela, ele sempre reseta e
fica spammando"*. Reproduzido na tela, eram **dois** defeitos:

1. **Sair do tutorial não virava dado.** A recusa vivia num `useRef`; um F5 e a
   mesma etapa voltava em `PASSO 1 DE 3`, com `concluidas: []`. Para sempre —
   quem nunca terminava uma etapa levava o mesmo holofote todo dia.
2. **Cada volta à tela abria a etapa seguinte.** Com `montar-dia` concluída,
   recarregar `/rotinas` abria `ensinar-rota` sozinho. A Rotina do Dia hospeda
   **cinco** etapas: cinco emboscadas na tela onde a supervisora passa o dia.

O comentário no topo do componente já dizia "uma etapa por visita" — a regra foi
escrita para quem visita a tela uma vez, não para quem entra e sai dela vinte
vezes.

Agora: `deveAbrirSozinho` acrescenta "**cada tela se apresenta uma vez só**",
lido dos dados que já existem (alguma etapa desta rota concluída ⇒ a tela já deu
a sua aula) — sem coluna nova. E "Sair do tutorial" passa a gravar
`acao: "pular"`, que é o que o botão sempre prometeu.

O caminho de volta continua inteiro: ❔ Ajuda e a trilha da Central abrem
qualquer etapa por pedido explícito, **inclusive para quem pulou** — verificado
com estado `pulado` abrindo `gerar-o-dia` em `PASSO 1 DE 6`.

**Medido na tela:** sair + F5 → sem holofote (antes: passo 1 de novo);
`montar-dia` concluída + `/rotinas` → sem holofote (antes: `PASSO 1 DE 6`);
`/locais`, tela nunca ensinada → `PASSO 1 DE 4`, como deve. Dois mutantes
mortos em `deveAbrirSozinho` (ignorar a tela; trocar o `&&` por `||`).

**Arquivos:** `lib/tutorial/estado.ts`, `components/tutorial/Tutorial.tsx`,
`testes/tutorial-abre-sozinho.test.ts`.

---

## 2026-09-15 — A paleta parava de comer a agenda tarde demais

Teste de usabilidade com uma pessoa que não conhece o sistema: das 7 missões,
falhou **uma** — arrastar uma tarefa da lista para a agenda. Onze tentativas,
vinte minutos. Ela achou sozinha o "gerar o dia em 1 clique" (aquele que um
usuário jurou ao diretor que não existia) e travou no gesto mais básico da tela.

Causa: `.linha-rotina` empilhava a partir de **1000px**. Empilhada, a lista de
33 tarefas ocupa a tela toda e a agenda vai para o rodapé — não dá para arrastar
de uma ponta à outra quando as duas nunca aparecem juntas. Ela descobriu na
marra o truque de digitar na busca para a lista encolher.

A linha virou **grade de 3 colunas** (`260px | minmax(0,1fr) | 280px`) e desmonta
em duas etapas, na ordem certa: em **1180px** sai o **resumo** (é leitura, serve
igual embaixo) e paleta+agenda continuam lado a lado; só em **760px** a paleta
sobe, e lá ela fica presa no topo e curta (`42vh`) para a grade seguir visível
durante o arrasto.

**Medido na tela:** a 980px — largura que antes empilhava — paleta em `x=20` e
agenda em `x=294`, mesma linha. A 700px, com a página rolada, paleta e agenda
visíveis ao mesmo tempo (336px e 640px de altura visível).

De quebra, `testes/rotina-invariantes.test.ts` amanheceu vermelho por conta
própria: a data estava fixa em `"2026-09-15"` e o calendário a alcançou — o seed
monta a agenda de hoje, então os quatro testes bateram no `christus_r2` das
07:00. Passou a ser `hojeISO() + 7`.

**Arquivos:** `app/globals.css`, `testes/rotina-invariantes.test.ts`.

---

## 2026-09-02 — Desfazer a semana, ao lado do gerar

Eu tinha entregado o "gerar a semana" avisando que o desfazer continuava por
dia — semana errada custava cinco idas ao dia. Pedido: *"faz o desfazer da
semana também"*. É a mesma forma do outro lado: `limparPeriodo` é um laço sobre
`limparDia`, e a rota `/api/rotinas/limpar` passou a aceitar `datas: []`.

As travas ficam onde estavam, no serviço de um dia: **bloco com realizado
registrado nunca sai**, e o escopo `"geradas"` não toca no que foi montado à
mão. Repeti-las no laço seria a chance de divergirem.

O `↺ Desfazer a semana` aparece na visão semanal ao lado do gerar, e **só quando
a semana tem algo** — no vazio não há o que desfazer.

**Verificado na tela, e o resultado prova as travas:** gerada a semana (176
blocos em 4 dias), o desfazer removeu os 176 e **manteve os 44 de 02/09**, com a
mensagem *"02/09: 44 bloco(s) montado(s) à mão foram preservados"* — são os
blocos do seed, criados fora da geração, que o escopo "geradas" não alcança. A
grade voltou a "vazio" em todos os dias menos esse.

### Testes

Quatro casos novos em `testes/limpar-dia.test.ts`, sobre o que só aparece no
plural: a soma por dia, a contagem de **dias mexidos** (dia vazio não conta) e a
**data em cada linha** do relatório. Duas mutações provam que mordem.

**Arquivos:** `services/rotinasService.ts`, `app/api/rotinas/limpar/route.ts`,
`app/(app)/rotinas/page.tsx`, `testes/limpar-dia.test.ts`.
`tsc` 0 · build 0 · 344 testes 0 · console limpo.

---

## 2026-09-02 — Gerar a SEMANA inteira, cada dia com a rota que vale nele

Pergunta do dono: *"se eu gravar uma rota para cada dia da semana, tem como
gerar a semana de uma vez igual o dia?"*. Medindo, a resposta era metade sim:

- **A parte difícil já existia.** `projetarDiaDaRota` calcula o dia da semana
  **da data** e filtra as camadas por `dias_semana` — inclusive a regra de
  "substitui o dia". Então gravar uma rota por dia da semana já funcionava, e o
  "Gerar o dia" escolhia a certa sozinho.
- **O que faltava era o "de uma vez".** `POST /api/rotinas/gerar` só aceitava
  uma data.

E havia uma armadilha à espreita: o "⧉ Preencher dias" *parece* resolver, mas
aplica **uma rota escolhida** em todas as datas — mandaria a rota de segunda
para a terça inteira.

### Onde ficou

Na **visão semanal**, escolha do dono: *"tem a visão semanal, coloca lá o botão
de gerar semana"*. É a tela em que a semana está à vista e onde dá para conferir
o resultado sem trocar de data sete vezes — melhor que as duas opções que eu
tinha proposto (mais uma origem no modal, ou mais um botão na barra do dia).

`⚡ Gerar a semana da rota padrão` aparece só quando a sede tem rota padrão, pede
confirmação (são até 7 dias e o desfazer é por dia) e devolve um relatório
somado, com a data em cada detalhe.

`gerarPeriodoDaRotaPadrao` é um laço sobre a geração de um dia — sequencial de
propósito, porque cada dia lê os blocos existentes para não duplicar. "Sem rota
padrão" responde **uma vez**, em vez de repetir a mesma frase sete vezes.

A rota da API passou a aceitar `datas: []` além de `data` — mesma operação, mesma
permissão, um endpoint só.

### Um defeito que eu ia deixar passar

`mutateRotinas` revalida só o **dia**; a grade semanal lê de outro SWR. Sem
revalidar os dois, a pessoa geraria 176 blocos e a tela continuaria vazia.
`mutateSemana` foi exposto e as duas revalidam juntas.

### Testes

`testes/gerar-semana.test.ts` — 6 casos, e o que eles protegem é a diferença que
motivou tudo: **gerar o período não é aplicar um modelo no período**. Duas
mutações provam que mordem (ignorar o dia da semana; parar de somar os dias).

**Verificado na tela:** com uma rota padrão de todo dia, o botão gerou
**seg–sex com 44 blocos cada**, deixou **sábado e domingo vazios** (a escala
seg–sex faz a geração pular folga), não duplicou o dia que já tinha 44, e a
grade semanal atualizou sozinha. Segunda passada: **0 geradas**, total parado em
220. `tsc` 0 · build 0 · 340 testes 0.

**Arquivos:** `services/modelosService.ts`, `app/api/rotinas/gerar/route.ts`,
`app/(app)/rotinas/page.tsx`, `app/(app)/rotinas/useRotinaData.ts`,
`testes/gerar-semana.test.ts`.

---

## 2026-09-02 — Marcas do tutorial zeradas em produção (2 usuários)

Pergunta: *"consegue resetar para quem já tinha pulado?"*. Medi antes de
responder, e o pressuposto não batia: **ninguém tinha pulado**. Os dois usuários
de produção estavam com `tutorial_estado=ativo`. E, se alguém tivesse pulado, já
conseguiria voltar sozinho — o botão "Começar o passo a passo →" da trilha faz
esse reset desde antes.

O que existia de verdade era outra coisa: **Thaís com 8 etapas marcadas como
feitas e Guilherme com 3 — todas do formato antigo**, quando a trilha mandava
cadastrar de verdade. "Ensinar a rota" que ela concluiu tinha 3 passos; hoje tem
6. As marcas diziam que ela viu coisas que não existem mais.

Autorizado nomeando os dois, zerei `tutorial_concluido` e deixei
`tutorial_estado=ativo`. Prévia antes, aplicação depois, conferência lendo o
banco: os dois voltaram a `concluidas=""`. **Nenhum dado operacional foi tocado**
— só esses dois campos, nesses dois documentos.

⚠️ A escrita foi direta pelo `firebase-admin`, então **não passou pelo decorator
de auditoria e não aparece na tela de Histórico**. É manutenção, fora dos
caminhos da aplicação; fica registrado aqui para não virar mistério depois.

### O tutorial percorrido como SUPERVISOR

Eu tinha registrado como não verificado: tudo rodara como administrador. Pedido
o teste, criei uma supervisora no banco de memória pelo caminho real do produto
— cadastro, código de primeiro acesso, senha — e percorri **as 12 etapas com a
sessão dela**.

**Resultado: 12 de 12 concluídas, nenhum passo caiu em "Pular este passo".** O
❔ Ajuda apareceu nas seis telas de cadastro, o "+ Novo" existe em todas elas, e
os sete alvos da agenda (paleta, ocupação, preencher dias, fichas, confirmar,
data, ensinar rota) estão todos lá para o perfil supervisor.

**Nada foi criado nem alterado:** 4 locais, 33 tarefas, 4 funcionários, 0
qualificações, 0 ausências, 0 eventuais — iguais ao início; **0 modelos** salvos
pela etapa "Ensinar a rota"; **0 blocos** gerados pela etapa "Gerar o dia".

Ao fim, a trilha dela mostra "Sua trilha · concluída", 12 itens clicáveis para
rever e sem o botão morto de "Começar o passo a passo".

Único erro no console em toda a varredura: **404 em `/favicon.ico`** — o projeto
não tem favicon. É cosmético e anterior a tudo isto; não foi tocado.

---

## 2026-09-02 — A trilha da Central vira escolha: rever ou pular para qualquer etapa

Pergunta do dono: *"e se eu já fiz um tutorial, agora é liberado eu escolher na
tela inicial qual eu quero rever, ou iniciar a partir dele? antes não deixava eu
clicar"*. Não deixava mesmo, e era em dois eixos:

- só a etapa **atual** era `<Link>`; concluídas e futuras eram `<span>` morto;
- e mesmo a atual só virava link com o passo a passo **ligado** — quem tinha
  pulado o convite via a trilha inteira sem um clique possível.

Agora **as 12 são clicáveis**, em qualquer estado. As concluídas ganham
"Rever · " na legenda; o pré-requisito aparece em todas, para a escolha ser
informada antes do clique em vez de virar surpresa depois. Clicar numa etapa cujo
pré-requisito ainda não existe continua sem quebrar: o holofote diz o motivo e
oferece seguir.

**Verificado na tela**, com 3 etapas concluídas: as 12 têm link; rever "Onde
ficam os locais" abre no passo 1; pular para "Imprimir as fichas" (futura) abre;
e com o estado **`pulado`** os 12 links continuam lá e abrem — o pedido explícito
passa por cima do passo a passo desligado. `tsc` 0 · build 0 · 334 testes 0 ·
console limpo.

**Arquivos:** `components/tutorial/TrilhaProgresso.tsx`.

### Adendo do mesmo dia: a trilha fica depois de concluída

Eu tinha mantido o sumiço ao concluir as 12, pela regra de não deixar mobília
permanente na tela mais visitada, e ofereci a troca. Resposta: *"deixa a trilha
lá mesmo depois de concluir"*. Está certo, e a minha regra é que estava velha:
as etapas viraram clicáveis para revisão **hoje**, e esconder o quadro
justamente quando ele deixa de ser "o que falta" e vira **índice de consulta**
tirava a única lista completa que existe.

Concluída, ela troca de papel: cabeçalho vira "Sua trilha · concluída", cada
etapa mostra "Rever ·", e o rodapé para de prometer passo a passo — o botão
"Começar o passo a passo" some, porque sem próxima etapa ele não faria nada.

**Verificado com as 12 concluídas:** trilha visível, 12 itens, 12 links, sem
botão morto, e rever "Gerar o dia em 1 clique" abre no passo 1.

---

## 2026-09-02 — O botão de Ajuda em todas as telas que têm tutorial

Pedido: *"põe o botão de ajuda nas outras telas também"*. O que estava preso à
agenda virou `components/tutorial/BotaoAjuda.tsx`: descobre a tela sozinho pelo
`usePathname` e pergunta à trilha quais etapas moram nela.

**Uma linha no `CrudManager` deu o botão a todas as telas de cadastro de uma
vez** — as 15 telas passam pelo mesmo componente. E ele **some sozinho onde não
há o que ensinar**: sem etapa na trilha e sem legenda própria, não renderiza
nada. Botão que abre lista vazia é pior que botão ausente, e a doutrina não deixa
a operação crescer sem contrapartida.

O `AjudaAgenda` encolheu para o que é só dele — a legenda de cores, arrastar e
painéis — servida como `children` do botão genérico.

**Onde ficou:** Locais, Tarefas, Equipe, Qualificações, Ausências, Eventuais e a
agenda. **Onde não ficou, de propósito:** Sedes, Categorias, Requisitos e as
demais telas sem etapa; e a **Central**, que já mostra a trilha inteira — dois
caminhos para a mesma coisa na mesma tela seria porta repetida.

**Verificado na tela**, rota a rota: botão presente em /tarefas, /funcionarios,
/qualificacoes, /ausencias, /eventuais; **ausente** em /sedes, /categorias e
/requisitos. Em /locais, o cartão "Onde ficam os locais · 4 passos" abre o
tutorial no passo 1. Na agenda continua **um** botão, com os 5 tutoriais e a
legenda embaixo. `tsc` 0 · build 0 · 334 testes 0 · console limpo.

---

## 2026-09-02 — Botão de Ajuda na agenda escolhe o tutorial; "Ensinar a rota" também só aponta

Dois pedidos: *"é olha onde fica, e deixa BEM didático"* para o passo que ainda
salvava a rota padrão, e *"coloca um botão de Ajuda nessa tela de Rotina do Dia
que abre qual tutorial a pessoa quer"*.

### "Ensinar a rota" agora só aponta — e ensina mais

Era o último passo do passeio com efeito real: clicava no botão que **salva a
rota padrão da sede**. Virou leitura, e a etapa passou de 3 para 6 passos, com o
que o clique único não dizia:

- **É este o botão** — onde fica e que ele some depois de a rota ser ensinada;
- **Antes de clicar, confira o dia** — o sistema guarda o que está na tela, então
  ensine num dia normal, não num dia de faltas nem pela metade;
- **Sábado e segunda podem ter rota própria** — rotas se somam;
- **E quando a rotina mudar?** — não existe "editar a rota": vale o último dia
  ensinado.

### A Ajuda da agenda

O botão "❔ Como usar" já existia com a legenda da tela; virou **"❔ Ajuda"** e
ganhou no topo *"Quer que eu te mostre?"* — os cinco passeios da tela, cada um
com o nome, o ganho, o número de passos e, quando há, **o pré-requisito dito
antes de abrir** (para ninguém começar um tutorial que trava no primeiro passo).
A lista sai de `etapasDaRota("/rotinas")`: etapa nova na trilha aparece aqui
sozinha. **Não é botão novo** — a tela não pode ganhar um controle a cada dúvida.

Pedido do modo Semana leva junto para o modo Dia: todos os alvos (paleta,
ocupação, barra de ações) são da visão de dia, e sem isso o passeio abriria
apontando para o vazio.

### O defeito que a Ajuda revelou

Terminado um passeio, escolher outro na lista **não abria nada**. Era a minha
correção de mais cedo: `rotaEncerrada` guardava só a rota, e a escolha na Ajuda é
navegação de cliente — a rota não muda, então continuava "encerrada". Agora
guarda `{rota, id}`: recusa só a MESMA etapa que acabou de encerrar, que era o
laço original. Verificado na tela: terminar "Montar o dia" e pedir "Imprimir as
fichas" abre; terminar "fichas" não a reabre sozinha.

**Arquivos:** `lib/tutorial/trilha.ts`, `components/agenda/AjudaAgenda.tsx`,
`components/tutorial/Tutorial.tsx`, `app/(app)/rotinas/page.tsx`.

**Verificado:** etapa "Ensinar a rota" percorrida — 6 passos, nenhum perdido, o
botão apenas iluminado, **0 modelos criados**. `tsc` 0 · build 0 · 334 testes 0 ·
console limpo.

---

## 2026-09-02 — Tutorial percorrido inteiro: 12 etapas, 40 passos, 2 defeitos

Pedido: *"agora testa o tutorial inteiro do começo ao fim"*. Percorri as 12
etapas com um piloto que lê o balão, decide a ação e registra o que viu —
descobrindo o alvo de cada passo de clique ao **casar o estilo inline do anel**
com o retângulo de cada `[data-tour]` (a geometria medida no painel oculto não
serve; o inline é o que o componente calcula).

**Resultado:** as 12 etapas correram até o fim, e os contadores no fim são
idênticos aos do início — 4 locais, 33 tarefas, 4 funcionários, 0 qualificações,
0 ausências, 0 eventuais, 0 modelos. **O passeio não cria nada.** Console limpo.

### Os dois defeitos que apareceram

**1. Dois passos da mesma etapa pediam estados opostos.** Em "Gerar o dia em 1
clique", o passo 3 aponta o `gerar-dia`, que só existe no dia **vazio**; o passo
4 apontava o `desfazer-geracao`, que só existe no dia **cheio**. Não havia
estado em que os dois coubessem: o passo 4 caía sempre em "este passo ainda não
dá para fazer". Como o passeio não gera nada, o botão legitimamente não está na
tela — então ele passou a ser **contado, não apontado** (passo sem alvo, balão
centralizado).

**2. O `precisa` da etapa "Ensinar a rota" dava o motivo errado.** Dizia só "um
dia com tarefas montadas na agenda", mas o botão também some quando a sede **já
tem** rota padrão. Quem já ensinou via a mensagem falando de um pré-requisito
que ela tinha. Agora diz as duas condições.

De passagem, o comentário no topo do `trilha.ts` ainda dizia *"a pessoa termina
a trilha com a sede montada de verdade, não com um passeio assistido"* — o
oposto do que o tutorial virou hoje. Reescrito.

### O que a primeira volta NÃO provou

O piloto rápido (250ms por passo) clicava "Entendi" **antes** dos 2s que o
holofote leva para desistir de um alvo — então um passo de leitura com alvo
ausente passaria batido. Refiz com 2,3s e, para os demais, conferi a presença de
cada alvo direto na tela em que ele deve estar, abrindo o modal quando era o
caso. **Os 17 alvos existem no estado que a sua etapa exige.**

**Arquivos:** `lib/tutorial/trilha.ts`.

**Verificado:** `tsc` 0 · build 0 · 334 testes 0 · console sem erro.

---

## 2026-09-02 — "Olha onde fica": o passeio também não gera o dia

Eu tinha deixado uma exceção no passeio: o passo do **"⚡ Gerar o dia"** ainda
exigia o clique de verdade. Perguntei e a resposta foi curta — *"olha onde
fica"*. Está certo: o tutorial não pode criar 44 blocos numa data real só por
estar rodando. O passo virou `leitura` — aponta o botão, explica o que ele faz,
"Entendi →".

### O que isso apagou

Com esse último passo convertido, **nenhum passo da trilha espera resultado de
operação** — e a máquina de `avancarEm: "sucesso"`, criada hoje de manhã, ficou
sem um único usuário. Saiu inteira no mesmo dia em que entrou:

- o modo `"sucesso"` e o campo `evento` do tipo `PassoTutorial`;
- as constantes `EVENTO_SALVOU` e `EVENTO_DIA_GERADO`;
- o `dispatchEvent` no `CrudManager` e o do `gerarDia` em `rotinas/page.tsx`;
- o ouvinte e o rodapé "↑ Continua quando o cadastro for salvo" no `Holofote`.

Ficou o comentário no `AvancarEm` dizendo que existiram e por que saíram — o
defeito que os motivou (tutorial marcando etapa como concluída sem nada salvo)
hoje é impossível por outro caminho: o passeio não manda salvar, e há teste para
isso.

**Arquivos:** `lib/tutorial/trilha.ts`, `components/tutorial/Holofote.tsx`,
`components/CrudManager.tsx`, `app/(app)/rotinas/page.tsx`,
`testes/trilha.test.ts`.

**Verificado na tela:** o passo 3 mostra "É este o botão de um clique" com
"Entendi →" e o dia 30/09 continua com **0 blocos** depois da etapa inteira.
`tsc` 0 · build 0 · 334 testes 0.

---

## 2026-09-02 — O tutorial vira passeio guiado: abre o modal, explica, fecha

Decisão do dono, vendo o formulário de funcionários travado no "Preencha este
campo": *"não precisa preencher nada, é mostrar aonde clicar para ir para cada
tela, abre o modal, explica o modal, e fecha o modal"*.

Faz sentido: exigir cadastro real trava justamente quem está **conhecendo** o
sistema e ainda não tem a lista da sede na mão. Cadastro assistido virou
passeio guiado.

### O que mudou

Os seis passos que apontavam para `crud-salvar` foram substituídos por um passo
"Pode fechar" apontando para o **Cancelar** (alvo novo `crud-cancelar`). Nenhum
passo do passeio pede dado. Os textos de abertura agora dizem "é só para olhar,
não precisa preencher".

Os `ganho` das etapas foram reescritos junto, porque prometiam o que o passeio
não entrega mais: "Cadastrar os locais — o sistema passa a saber onde a sua
equipe trabalha" virou "Onde ficam os locais — você sabe onde e como cadastrar
os lugares da sua sede". Deixar a promessa antiga seria a mesma mentira que
consertamos hoje de manhã, só que na outra ponta.

O passo do **"⚡ Gerar o dia"** continua exigindo a ação de verdade: é um clique,
sem digitar nada, é a demonstração do recurso, e o passo seguinte ensina a
desfazer.

### Dois defeitos que a invariante achou sozinha

O teste "todo modal que o passeio abre, ele fecha" reprovou duas etapas que eu
não tinha olhado: **ausências** e **eventuais** abriam o formulário e nunca
mandavam fechar — a pessoa ficava com o modal aberto e o tutorial encerrado.

E o teste "todo alvo da trilha existe em alguma tela" achou um alvo **órfão**:
`campo-intervalo_min`, de quando o intervalo era um número de minutos. O campo
virou o editor de faixas (`intervalos`) e ninguém atualizou o roteiro: o passo
sobre intervalos caía em "Pular este passo" e **a lição simplesmente não era
dada** — em silêncio, porque o tutorial "continuava funcionando". Dos 17 alvos,
era o único quebrado.

**Arquivos:** `lib/tutorial/trilha.ts`, `components/CrudManager.tsx` (alvo
`crud-cancelar`), `testes/trilha.test.ts`.

**Verificado na tela** (`DATA_SOURCE=memory`): equipe e locais percorridas do
início ao fim — abre, explica, fecha — com **zero registros criados** (4
funcionários e 4 locais, os do seed) e as duas etapas concluídas. Console limpo.
`tsc` 0 · build 0 · 333 testes 0 · a mutação que repõe o alvo órfão quebra o
teste e nomeia o culpado.

---

## 2026-09-02 — A trilha passa a ensinar o "gerar o dia em 1 clique"

Relato do dono: *"o usuário me meteu pro diretor que não tinha como gerar rotinas
em 1 click"*. Tinha — o botão **⚡ Gerar o dia da rota padrão** existe, com
`data-tour="gerar-dia"` no código desde sempre. O que não existia era alguém
mostrar: **nenhum passo da trilha apontava para ele.**

A etapa "Ensinar a rota da sede" prometia no seu próprio `ganho` que *"a partir
daqui, montar o dia vira um clique"* — e ensinava só a **salvar** a rota. O
clique que usa a rota nunca aparecia. Quem terminava a trilha inteira não via o
recurso principal do produto.

### A etapa nova: "Gerar o dia em 1 clique"

Seis passos, na ordem em que a pessoa age:

1. **É aqui que o cadastro se paga** — o porquê, antes do como.
2. **Escolha o dia** (alvo: o campo de data) — explica que o botão só aparece em
   dia vazio, para não passar por cima de um dia já montado.
3. **O clique** (alvo: `gerar-dia`) — o que o sistema faz: monta a agenda
   inteira, pula férias/folga/falta e diz o que ficou de fora.
4. **Gerou sem querer? Desfaz** (alvo novo `desfazer-geracao`).
5. **A semana inteira** (alvo: `duplicar-modelos`) — agora "Preencher dias".
6. **O ciclo, em uma frase** — monta uma vez → ensina → um clique nos demais.

O nome na trilha é metade do conserto: quem só passa os olhos na lista da Central
já lê que o recurso existe.

O passo 3 usa `avancarEm: "sucesso"` com o evento `orkestria:dia-gerado`,
disparado **só no ramo em que o dia foi montado** — clicar em Gerar numa sede sem
rota padrão, ou num dia em que a sede não opera, é clique sem geração, e o
tutorial não pode dar por ensinado. Mesma lição da correção de hoje mais cedo.

### De passagem

A altura do balão do holofote era um `210` fixo. O texto mais longo desta etapa
(270px) o empurrava para fora da tela. Agora é **medida** com um `ref`, com trava
para nunca sair do viewport — o texto pode crescer sem quebrar a posição.

**Arquivos:** `lib/tutorial/trilha.ts`, `components/tutorial/Holofote.tsx`,
`components/agenda/FiltersBar.tsx` (alvo `campo-data`),
`components/agenda/BarraPassosDoDia.tsx` (alvo `desfazer-geracao`),
`app/(app)/rotinas/page.tsx` (evento), `testes/trilha.test.ts`.

**Verificado na tela** (viewport real de 1280×800 — com o painel oculto a
geometria mede zero e não vale nada): os 6 passos correm do início ao fim,
o clique gerou **44 blocos** em 23/09 e só então o tutorial passou ao passo 4;
a etapa fecha como `["gerar-o-dia"]`. `tsc` 0 · build 0 · 333 testes 0.

Três invariantes novas em `testes/trilha.test.ts` guardam a falta: existe passo
apontando para `gerar-dia`, ele avança em `sucesso` com o evento certo, e a
etapa declara o `precisa`. Duas mutações provam que mordem.

---

## 2026-09-02 — O tutorial dava etapa por concluída sem nada ter sido salvo

Relato: *"tutorial bugado, ele pede para salvar, mas daí dá erro, pq não tem
nada preenchido e não segue para o próximo passo"*. Reproduzido na tela, e era
pior do que o relato.

### Os três defeitos

**1. A trilha nunca pedia para preencher.** Na etapa "Cadastrar os locais", o
passo 3 só *explicava* o que é metragem e oferecia "Entendi →"; o passo 4 dizia
"Clique em Salvar". Seguindo à risca, a pessoa clicava em Salvar com o
formulário vazio e o navegador respondia **"Selecione um item da lista."**

**2. O tutorial avançava no CLIQUE, não no RESULTADO.** O `Holofote` escutava o
clique no alvo e avançava 260 ms depois, desse certo ou não. Sendo o passo
final, a etapa era **gravada como concluída**. Medido: `etapasConcluidas:
["locais"]` com `totalDeLocais: 4` — os mesmos 4 do seed, nenhum criado. A
trilha exibia "Cadastrar os locais ✓", que era mentira. Valia para **quatro
etapas**: locais, tarefas, equipe e qualificações.

**3. E ainda voltava ao passo 1.** Quem abria pela trilha (`?tutorial=locais`)
terminava a etapa e o link, ainda na URL, reabria a mesma etapa do zero. É a
outra metade do "não segue para o próximo passo".

### A correção

- Novo `avancarEm: "sucesso"`: o passo espera o evento `orkestria:crud-salvou`,
  disparado pelo `CrudManager` **depois do `await`** da gravação — o que importa
  é ter gravado, não ter clicado. O balão passa a dizer "↑ Continua quando o
  cadastro for salvo".
- Os quatro passos viraram "Preencha e salve" e **pedem os campos com asterisco**
  antes de mandar clicar.
- `rotaEncerrada` passou a valer também para o pedido explícito da trilha.

### Testes

`testes/trilha.test.ts` — 5 invariantes, a primeira sendo "todo passo que aponta
para `crud-salvar` avança em `sucesso`". Duas mutações provam que mordem: voltar
um passo para `"clique"` e tirar o "preencha" do texto quebram um teste cada.

**Arquivos:** `lib/tutorial/trilha.ts`, `components/tutorial/Holofote.tsx`,
`components/tutorial/Tutorial.tsx`, `components/CrudManager.tsx`,
`testes/trilha.test.ts`.

**Verificado na tela** (`DATA_SOURCE=memory`): salvar vazio → continua no passo
4, formulário aberto, `etapasConcluidas: []`; preencher e salvar → local criado
(4 → 5), etapa concluída **com verdade**, e segue para a etapa seguinte em vez
de voltar ao passo 1. `tsc` 0 · build 0 · 330 testes 0 · console limpo.

---

## 2026-08-31 — O período vira opcional (e o botão passa a dizer a data, não a contagem)

Pergunta do dono, olhando a tela nova: *"e se não tiver período? deixa
opcional"*. Estava certo — a origem mais comum é **este dia**, e sem período o
botão principal ficava morto, sem dizer o que faltava.

### A regra, dita em voz alta na tela

- **Uma data só preenchida** vale por um dia (não exige mais o par de/até).
- **Nenhuma data**: copiar o dia vai para o **próximo dia marcado nos chips** —
  com Seg–Sex, a sexta copia para a **segunda**, não para o sábado; aplicar uma
  rota entra no dia que está na tela (o comportamento de sempre).
- **Nenhum dia da semana marcado**: botão desligado, com "Marque ao menos um dia
  da semana".

O botão passou a nomear o destino em vez de contar: `⧉ Copiar para 01/09/2026`
quando é um dia, `⧉ Copiar para 5 dias` quando são vários. Ninguém clica sem
saber onde as tarefas vão cair.

`proximoDiaMarcado` foi morar em `lib/dateUtils.ts`, não no componente: é a regra
que decide **em que data o dia inteiro aterrissa**, e regra assim tem teste. São
7 casos, e três mutações provam que eles mordem (não incrementar antes de
comparar, laço curto demais, e o próprio dia como destino). **A terceira mutação
saiu cega** e ensinou algo: a trava de data inválida que eu havia escrito era
código morto — `getDay()` de data inválida é `NaN`, nenhum `has(NaN)` casa, e o
laço já devolvia `""`. A trava saiu; os testes que fixam o comportamento ficaram.

### O bug que só a tela mostrou

Com período informado que **não rende data nenhuma** (12–13/09 com Seg–Sex
marcados), a tela dizia em vermelho "nenhuma data no período" **e o botão,
habilitado, se oferecia para copiar para 02/09** — uma data que ninguém pediu. O
destino padrão estava vazando para um caso que não era o dele. É a mesma família
do mês: a regra vale para um ramo e eu esqueci a guarda do outro. `tsc`, build e
325 testes passavam com o defeito em pé.

**Arquivos:** `components/agenda/ModalPlanejamento.tsx`, `lib/dateUtils.ts`,
`testes/datas.test.ts`.

**Verificado na tela:** sexta 04/09 → botão "Copiar para 07/09/2026" (segunda);
só "De" preenchido → um dia; sem chip marcado → desligado com o motivo; período
sem data → desligado e o aviso concorda; clique real sem período → **44 tarefas
em 01/09 e zero em 02/09**. `tsc` 0 · build 0 · 325 testes 0 · console limpo.

---

## 2026-08-31 — O modal de planejamento vira duas telas, uma por vez

Relato do dono, na mesma mensagem do desfazer: *"o modal de criar rotas padrões,
eu acho muito confuso"*. Era uma caixa só, chamada **"Duplicar dia e modelos de
rotina"** — o "e" do título já era a confissão. Cinco defeitos concretos:

1. O **"1 · Período de destino"** governava o *duplicar* e o *aplicar*, mas não
   tinha efeito nenhum sobre o *salvar* (que sempre salva o dia atual). A
   numeração 1→2→3 prometia uma sequência que não existia.
2. **Salvar** (dia → modelo) e **aplicar** (modelo → dia) são operações inversas
   e dividiam a mesma seção.
3. As caixinhas "rota padrão" e "modelo de evento" são opções do *salvar*, mas
   apareciam logo acima do *aplicar* — lendo de cima para baixo, pareciam dele.
4. O **✕ de excluir** ficava pendurado no seletor do *aplicar*: ação destrutiva
   presa a um controle de propósito oposto.
5. **"Rota padrão"** — o conceito que a pessoa usa todo dia — era uma caixinha
   três níveis fundo, dentro de uma seção chamada "Modelos".

### A percepção que permitiu encolher

**Duplicar o dia e aplicar um modelo são a MESMA operação com origens
diferentes**: pôr tarefas em um período. Eram dois botões e dois blocos; viraram
um. Com isso a divisão por intenção fica natural:

- **Preencher dias** — de onde (este dia | uma rota salva) → para quais dias →
  um botão. O rótulo diz o que vai acontecer: `⧉ Copiar para 5 dia(s)`, ou
  `Aplicar em 31/08/2026` quando não há período (o comportamento antigo, agora
  dito em voz alta).
- **Rotas salvas** — a biblioteca: salvar este dia com nome, marcar padrão (e em
  que dias vale) ou evento, e apagar **na linha da própria rota**. Sem período,
  porque período não se aplica a guardar.

Uma tela por vez, com link entre elas: a barra continua com **um** botão, agora
`⧉ Preencher dias` (era `⧉ Duplicar e modelos`). Placar: 3 passos numerados e 4
botões numa caixa → 2 telas com 1 verbo cada. Pela doutrina, **encolhe**.

O alvo do tutorial é `data-tour="duplicar-modelos"` e continua funcionando — o
comentário do `trilha.ts` que manda mirar em marcador, nunca em texto de botão,
ganhou a terceira prova em um mês.

**Arquivos:** `components/agenda/ModalPlanejamento.tsx` (reescrito),
`components/agenda/FiltersBar.tsx`, `lib/tutorial/trilha.ts`.

**Verificado na tela** (`DATA_SOURCE=memory`), não só no verde: origem "deste
dia" + 21–25/09 → **220 tarefas copiadas** (44 × 5), sábado 26 intacto (o filtro
de dia da semana valeu); origem = rota sem período → botão diz "Aplicar em
31/08/2026"; salvar com "rota padrão" → linha na lista mostra "★ rota padrão ·
todo dia · 06:05–17:00" e a origem mostra "★"; ✕ na linha pede confirmação e
apaga a rota certa. `tsc` 0 · build 0 · 318 testes 0 · console sem erro.

---

## 2026-08-31 — Desfazer a geração do dia (e o modal que dizia a frase do dono anterior)

Relato do dono: *"cliquei em gerar a rota padrão sem querer, podia ter a opção
de limpar o dia"*. Gerar cria dezenas de blocos num clique; desfazer significava
apagar um a um, no × de cada card. O caminho de ida existia e o de volta não.

### O que entrou

Botão **"↺ Desfazer a geração"** na barra do dia, visível só quando o dia tem
blocos. Ele chama `limparDia`, que apaga em lote com **duas travas**:

1. **Bloco com realizado registrado nunca sai** — o realizado é evidência do que
   aconteceu, e nenhum escopo o remove, nem o `"todas"`.
2. **O escopo `"geradas"` só toca no que a máquina criou** — reconhecido pelo id
   determinístico (`ri_…` da rota padrão, `m_…` de gerar/duplicar/importar). O
   que a pessoa arrastou à mão tem id aleatório e fica onde está.

A mensagem devolve os três números (removidos, preservados por realizado,
preservados por serem manuais) para não dizer "pronto" escondendo o que ficou.

### O defeito que só apareceu rodando a tela

Reusei o modal de confirmação da autorização de conflito e **herdei o texto
dele**: numa exclusão em massa a tela perguntava *"Autorizar conflito
manualmente?"*, falava em "esta alocação" e o botão dizia **"Autorizar mesmo
assim"**. Passou em `tsc`, no build e nos 318 testes — nenhum deles lê texto de
tela. Só apareceu com a tela aberta, no `DATA_SOURCE=memory`.

O modal agora recebe `TextoConfirmacao` (título, intro, nota, rótulo do botão),
com o texto do conflito como padrão. É a mesma família de erro do mês: **a peça
reusada carrega a frase do primeiro dono**.

### Testes

`testes/limpar-dia.test.ts` — 7 casos, todos sobre as travas e o relatório, não
sobre a remoção em si. Validados por mutação: apagar bloco com realizado, deixar
o escopo `"geradas"` levar o manual e não reconhecer o id `ri_` — as três
quebram testes.

**Arquivos:** `services/rotinasService.ts` (`limparDia`),
`app/api/rotinas/limpar/route.ts`, `app/(app)/rotinas/page.tsx`,
`components/agenda/BarraPassosDoDia.tsx`, `components/agenda/ModaisRotina.tsx`,
`testes/limpar-dia.test.ts`.

**Verificado:** `tsc` 0 · build 0 · 318 testes 0 · na tela, 44 blocos gerados em
16/09 → "Remover os blocos" → 0, com a mensagem "44 bloco(s) removido(s)".

---

## 2026-08-24 — O supervisor passa a cadastrar no catálogo (e o botão que dava 403 na única usuária)

Pergunta do dono: *"só adm pode cadastrar as coisas? supervisor deveria poder
também não?"*. A medição respondeu melhor que qualquer argumento:

> O sistema tem **2 usuários**: o administrador e a **supervisora Thaís**, que
> opera 6 sedes, entre elas a CESIU. **É ela quem está no piloto.**

Ou seja: os três catálogos globais eram só de administrador, e o atalho
"+ novo" que entreguei uma hora antes — feito para poupar passos — **dava 403
justamente para a única pessoa que usa o sistema**. Botão que promete e recusa
é pior que botão ausente.

### A regra nova segue o risco, não o cargo

- **Criar** é aditivo: acrescenta uma opção e não mexe em nenhum registro
  existente. Passou a valer para supervisor.
- **Editar** item compartilhado alcança as **18 sedes** — subir o fator do
  "banheiro" reprecifica a rede inteira. Segue de administrador, **exceto o que
  o próprio supervisor criou** (`podeEditarItemDoCatalogo`), senão quem errasse
  o nome não poderia corrigir.
- **Excluir** já era bloqueado com item em uso.
- **Recalibrar** categoria (multiplica o tempo de todas as tarefas dela, em
  todas as sedes) e **criar usuário** seguem de administrador.

Os itens semeados (12 tipos, 8 categorias, 17 requisitos) têm outro autor e
continuam intocáveis para o supervisor — a regra cai sozinha em cima deles.

### A tela parou de mentir

`SessaoContexto` novo: até hoje só o `AppShell` conhecia o perfil, então o
`CrudManager` mostrava "Editar"/"Excluir" para todo mundo e quem não podia
levava **403 no clique**. Agora a linha de item compartilhado mostra
**"compartilhado"** em vez dos botões, e o "+ novo" some para quem não pode
criar. É a mesma regra que a coluna "Supervisor edita?" dos parâmetros ganhou de
manhã — terceira vez hoje que o defeito é *a tela oferecer o que o servidor
recusa*.

### Verificado como supervisora, não só no teste

Criei a usuária pelo fluxo real (cadastro → código → primeiro acesso) no modo
memória e exercitei as seis portas:

| | |
|---|---|
| criar tipo de local | **201** |
| editar o que ela criou | **200** |
| editar "banheiro" (semeado, 19 locais) | **403** |
| excluir "banheiro" | **403** |
| recalibrar categoria | **403** |
| criar usuário | **403** |

E na tela: "+ Novo tipo" visível, os 12 semeados como **"compartilhado"**, o dela
com **Editar/Excluir**, e o menu mostrando Tipos de local · Categorias ·
Requisitos — sem Usuários.

### Uma mutação cega, e o buraco que ela apontou

Tirar o `Boolean(item?.criado_por) &&` da regra **não derrubou teste nenhum** —
porque nos meus casos o vazio nunca casava com um e-mail real. O guard existe
para outra coisa: **sessão sem e-mail** com **item sem autor**, onde
`undefined === undefined` daria `true` e abriria o catálogo inteiro. Escrevi o
caso; agora a mutação cai.

311 testes. `tsc`, testes e build conferidos por código de saída.

**Sem escrita em produção** — a mudança é de código; a Thaís passa a poder
cadastrar assim que o deploy subir.

**Arquivos:** `lib/permissions.ts`, `components/SessaoContexto.tsx` (novo),
`components/{AppShell,CrudManager}.tsx`, `app/api/{tipos-local,categorias,requisitos}/`,
`services/{tiposLocal,categorias,requisitos}Service.ts`,
`app/(app)/{tipos-local,categorias,requisitos,locais,tarefas,qualificacoes}/page.tsx`,
`testes/permissoes.test.ts`.

---

## 2026-08-24 — Criar catálogo sem sair do formulário (e a primeira vez que eu abri a tela)

Ideia do dono do produto: *"a pessoa ta cadastrando um local, ela tem que sair do
modal, ir para tipo de local, cadastrar para voltar lá — podia ter um atalho para
cadastrar na hora ali"*. **Apaga passos**, então passa no portão direto.

### Onde vale, e onde não

Varri os **37 selects** das telas de cadastro. A maioria aponta para enum fixo
(turno, escala, prioridade). Os que apontam para **outro cadastro** e valem
atalho são os de **catálogo pequeno** — nome mais um ou dois campos:

| tela | campo | catálogo |
|---|---|---|
| Locais | tipo de local | `tipos_local` |
| Tarefas | categoria | `categorias` |
| Qualificações | requisito | `requisitos` |

Ficaram **de fora** os que apontam para sede, funcionário, local e tarefa:
cadastros com decisões próprias, onde criar "na hora" seria pior que sair — um
mini-formulário de sede com metade dos campos convida a cadastro pela metade.

### Como foi feito

`CampoForm.criarInline` (título, endpoint, campos, `paraOpcao`, `aoCriado`).
O botão **"+ novo"** aparece ao lado do select, abre um modal por cima, e ao
gravar a opção **já fica escolhida** — quem criou, criou para usar.

A decisão que evita o defeito da sessão: o mini-formulário usa o **mesmo
componente de campos** do formulário grande (`CamposDoFormulario`, extraído do
CrudManager). Renderizar campo em dois lugares diferentes é a receita de eles
divergirem — aconteceu seis vezes hoje em outras formas.

### O bug que **só apareceu rodando**

A opção recém-criada entrava **duas vezes** no select: uma pela ponte local
(`criadosAgora`, que existe porque a revalidação do SWR demora um instante e sem
ela a pessoa cria e **não vê**) e outra pela lista já revalidada. Medido na tela:
o select foi de **13 para 15** opções ao criar uma. A ponte agora descarta o que
já chegou na lista de verdade.

### E o principal: eu finalmente abri a tela

Passei o dia entregando UI sem nunca ter visto — editor de intervalos, tela de
tipos de local, este atalho — sempre com a ressalva *"a tela pede sessão e a
senha não passa por aqui"*. **Estava errado**: o `.env` tem `DEV_ADMIN_EMAIL` e
`DEV_ADMIN_SENHA`, que existem exatamente para isto, e `DATA_SOURCE=memory` roda
sem tocar em produção — mais seguro, não menos.

Exercitado de ponta a ponta: preencher o local, clicar **+ novo**, criar
"Vestiário" com fator 1,5, ver o mini-modal fechar com o tipo **selecionado**, os
campos que eu já tinha preenchido **intactos**, salvar, e a linha aparecer como
`Vestiário da equipe · Vestiário · 20 m² · densa ×1,5 *` — o asterisco provando que
o fator veio **herdado do tipo criado na hora**.

Uma pegadinha do ambiente, que o próprio diário já avisava: o preview roda
`next start` (build de produção), então edição de código **não aparece** sem
rebuild + reinício. Minha primeira "verificação da correção" testou o binário
velho e o bug parecia continuar.

301 testes, `tsc` e build conferidos por **código de saída**.

**Arquivos:** `components/CrudManager.tsx`, `app/(app)/locais/page.tsx`,
`app/(app)/tarefas/page.tsx`, `app/(app)/qualificacoes/page.tsx`.

---

## 2026-08-24 — Deploy recusado: `tipo_local` continuou união fechada, e o meu grep escondeu

O commit anterior **quebrou o build na Vercel**. Dois erros, e o segundo é pior.

### O defeito

`Local.tipo_local` era a união fechada `TipoLocal` (`"sala" | "banheiro" | …`).
Fiz o tipo virar catálogo cadastrável e **esqueci o próprio campo**: um tipo
criado pela operação não cabe numa união escrita por mim. Virou `string` (o id
do catálogo); `TipoLocal` continua existindo como as chaves de
`FATOR_POR_TIPO_LOCAL`, a rede dos 12 tipos antigos.

Foi o teste novo que denunciou — ele usa `"laboratorio"` e `"quadra"`, que é
justamente o caso que o catálogo existe para permitir. O teste estava certo; o
tipo é que não tinha sido aberto.

### O erro de processo, que é o que importa

Eu conferi o build com:

```
npm run build 2>&1 | grep -E "Compiled|Error" | head -2
```

O Next **compila primeiro e roda o TypeScript depois**. O erro sai como
`error TS2322` (minúsculo) e `Failed to type check` — **nenhum dos dois casa com
`Error`** —, e o `head -2` cortava o resto. Ou seja: o build local falhou
exatamente igual ao da Vercel, e eu li a linha `✓ Compiled successfully` que vem
**antes** e declarei limpo.

O detector era meu, e só achava o que eu tinha previsto. Passei a conferir por
**código de saída**:

```
npm run build > /tmp/b.log 2>&1; echo $?
```

E é a **quarta ocorrência** dessa família na sessão — as outras três estão na
entrada de 20/08 (`--reporter=basic` que não existia, o emulador de outro
projeto, o `sed` que não casou por causa do escape do `&&`). Anotado na memória
do projeto com a regra explícita: **conferir por código de saída, nunca por
`grep` de palavra escolhida por mim**.

301 testes, `tsc` limpo e build com saída 0 — os três conferidos sem filtro.

**Arquivos:** `types/Local.ts`.

---

## 2026-08-24 — Tipo de local virou catálogo, e quem cria informa o fator

Pedido do dono do produto, feito três vezes: *"seria bom poder criar no próprio
modal"* → *"eu ainda acho que deveria poder cadastrar e a pessoa coloca"* →
*"agora as pessoas podem criar o tipo de local?"*. Eu tinha resistido duas
vezes; a terceira é decisão dele, e estava certa.

### Por que a minha resistência não se sustentava

Aleguei que `tipo_local` é a chave de onde sai a intensidade de limpeza, e que
tipo criado sem fator cairia em **1,0 em silêncio**. Verdade no desenho — e
**vazio na prática**, porque medindo se descobre que as **427 tarefas da
produção são `fixo`** e a intensidade só incide em `por_m2`/`por_unidade`. Eu
argumentei antes de medir, duas vezes.

E o desenho responde à objeção de qualquer forma: **quem cria informa o fator**,
que é a mesma decisão que a ata de 17/07 tomou ("o tipo de uso puxa o fator"),
agora na mão de quem conhece a sede.

### O que entrou

- **Tabela `tipos_local`** (id, nome, `fator_intensidade`, descricao, ativo):
  catálogo global no padrão de `categorias` — só administrador escreve, qualquer
  sessão lê, porque o cadastro de Locais precisa da lista.
- **Tela `Estrutura › Tipos de local`**, com a intensidade em escala nomeada
  (leve 0,8 · normal 1,0 · puxado 1,3 · denso 1,5) e a conta ao vivo embaixo:
  *"uma tarefa de 20 min por m² neste tipo passa a 26 min (+30%)"*.
- **Excluir tipo com locais vinculados é bloqueado** — deixaria a intensidade
  deles sem origem. O caminho é inativar, que tira da lista e preserva quem usa.
- **Fator fora de 0,1–5 é recusado**: 0 zeraria o tempo, 50 multiplicaria por
  cinquenta — quase certamente engano de digitação.
- Os **12 tipos antigos viraram registros com os ids de sempre**, então nenhum
  dos 110 locais precisou de migração.

### A parte que dá trabalho: o fator precisa chegar em quem calcula

`fatorIntensidadeLocal(local, fatorDoTipo?)` resolve nesta ordem: fator digitado
no local → fator do tipo no catálogo → `FATOR_POR_TIPO_LOCAL` (rede dos 12
antigos) → 1,0. A rede importa: sem ela, um ponto de cálculo que esqueça de
carregar o catálogo erraria até nos tipos conhecidos.

O mapa foi passado pelos **7 pontos** que calculam tempo — `rotinasService` e
`modelosService` no servidor (que gravam o número) e `rotinas`, `tarefas`,
`TaskPalette`, `SugestoesAjuste` e `locais` no cliente. **Foi de propósito não
deixar nenhum de fora**: cliente e servidor divergirem no mesmo número é
exatamente o defeito que apareceu duas vezes hoje.

### Produção

12 tipos semeados em `tipos_local`, com os ids e fatores de sempre — conferido
antes: **nenhum tipo usado por local ficaria sem entrada no catálogo**. Uso
atual: consultorio 42 · outros 21 · banheiro 19 · sala 18 · recepcao 3 ·
area_externa 3 · copa 2 · area_comum 2; corredor, escada, auditório e
almoxarifado seguem em zero.

301 testes (eram 290). Quatro mutações pegas, entre elas a que faz o catálogo ser
ignorado — a objeção original virou teste.

**Não verificado no navegador** (a tela pede sessão): a tela nova e o select
alimentado pelo catálogo têm tipo, build e teste, mas ninguém os abriu.

**Arquivos:** `types/TipoLocalCatalogo.ts`, `services/tiposLocalService.ts`,
`app/api/tipos-local/`, `app/(app)/tipos-local/page.tsx`, `lib/schema.ts`,
`lib/calculations.ts`, `lib/memoryStore.ts`, `app/(app)/locais/page.tsx`,
`app/(app)/tarefas/page.tsx`, `app/(app)/dashboard/page.tsx`,
`app/(app)/rotinas/{page,useRotinaData}.tsx`, `components/AppShell.tsx`,
`components/agenda/TaskPalette.tsx`, `components/SugestoesAjuste.tsx`,
`services/{rotinas,modelos}Service.ts`, `testes/tipos-local.test.ts`, `docs/02`.

---

## 2026-08-24 — Mais 32 locais classificados, e a descoberta que muda a pergunta

### A segunda leva

32 locais saíram de "outros" pelo nome: 17 sala, 7 banheiro, 3 recepção, 2 área
externa, 2 consultório, 1 copa. Impacto medido tarefa a tarefa antes de gravar:
**0 locais com tempo calculado alterado** — o motivo aparece embaixo.

Dois achados de dado no caminho: **"Consulótio 09 (LEAC)"** (erro de digitação da
planilha) entrou como consultório, e **"Verificar todos os banheiros"** é nome de
**tarefa** que virou local no importador — classificado como banheiro por ora,
mas o certo é não existir.

Ficam 21 em "outros", e nenhum deles é ambiente: andares (1º a 10º), "Geral",
"Volante", "Quadras", "Idiomas", "Coleta Residuos", "Pintura", "6 bebedouros".

`locais` agora: consultorio 42 · outros 21 · banheiro 19 · sala 18 · recepcao 3 ·
area_externa 3 · copa 2 · area_comum 2.

### A descoberta

Perguntando *"eles limpam objetos como bebedouros, não apenas locais"*, fui medir
— e o número recontextualiza a discussão inteira de `tipo_local`:

> **As 427 tarefas da produção são `regra_calculo: fixo`. Todas.**
> Zero usam `por_m2`. Zero usam `por_unidade`.

Como a intensidade do ambiente **só incide em `por_m2`/`por_unidade`** (refino de
17/06, para não inflar tarefa que não depende de metragem), o `tipo_local` hoje
**não afeta nenhum cálculo do sistema**. É rótulo puro.

Isso derruba a minha própria objeção de duas entradas atrás — *"tipo criado na
hora cairia em 1,0 em silêncio"* — porque **ninguém sente 1,0 hoje**. O risco que
eu levantei é real no desenho e **vazio na prática**, e eu deveria ter medido
antes de argumentar.

E `por_unidade` — o mecanismo que o sistema **já tem** para "limpar N objetos",
com quantidade × tempo base — nunca foi usado: **0 de 427**. "6 bebedouros" é o
único objeto virado local, veio da coluna SETOR da planilha, tem m² = 0 e uma
tarefa de tempo fixo.

Sem mudança de código. 32 registros em `historico`.

---

## 2026-08-24 — Os 40 consultórios saíram de "outros" (correção de dado, neutra no cálculo)

Aplicada a classificação em lote proposta na entrada abaixo.

- **40 locais** da CESIU passaram de `outros` para `consultorio`.
- **1 ficou de fora de propósito**: "Corredor Consultórios" — o nome casa com o
  padrão, mas consultório não é o substantivo principal ali. O script separa quem
  começa com corredor/hall/banheiro/área/entrada e não toca.
- **0 locais tiveram o fator efetivo alterado**, e isso foi **provado, não
  afirmado**: o script compara o fator antes e depois de cada local e **para**
  antes de gravar se algum mudar. Três dos 40 têm `fator_intensidade` próprio
  (0,9), que vence o tipo de qualquer jeito.

`locais` por tipo agora: outros 53 · **consultorio 40** · banheiro 12 ·
area_comum 2 · copa 1 · sala 1 · area_externa 1.

Sobram 53 em "outros", e a maior parte cabe em tipo que **já existe** (12 salas,
5 banheiros, 4 recepções). Esses ficam parados de propósito: banheiro vale
**1,5**, então classificar mudaria tempo calculado de verdade e precisa de
conferência da operação antes. Os outros 22 são andares, "Geral" e "Volante" —
que talvez nem sejam locais.

Sem mudança de código. 40 registros em `historico` com o tipo anterior.

---

## 2026-08-24 — Consultório entra na lista de tipos; criar tipo livre, não

Pergunta do dono olhando o cadastro de Locais: *"não tem como cadastrar tipo de
local? seria bom poder criar no próprio modal"*.

### O que a produção diz

**93 dos 110 locais estão em "outros"** (85%). Agrupando pelo nome:

| | |
|---|---|
| **41** | consultório |
| 12 | sala / coordenação / ADM |
| 5 | banheiro / WC |
| 4 | recepção |
| 3 | dispensação / farmácia |
| 22 | sem padrão (andares, "Geral", "Volante") |

E **5 dos 11 tipos oferecidos nunca foram usados**: corredor, escada, recepção,
auditório, almoxarifado. Ou seja: **falta não é de opção**, é de classificação — o
importador jogou tudo em "outros" e ninguém voltou. A exceção real é uma só:
**consultório não existia**, porque a lista nasceu pensando em escola, e a CESIU
é clínica.

### O que entrou

`consultorio`, com fator **1,0** — igual ao de "outros", onde os 41 estão hoje.
Assim classificar **não muda nenhum tempo calculado**: a mudança nomeia o que é
sem remexer em número, e calibrar para cima fica como decisão da operação.

### O que **não** entrou, e por quê

Criar tipo livremente no modal parece um select a mais e não é: `tipo_local` é
**chave da tabela `FATOR_POR_TIPO_LOCAL`**, que dá a intensidade de limpeza
quando o cadastro não traz fator próprio. Tipo criado na hora **não tem fator** e
cairia em 1,0 **em silêncio** — um campo com cara de configurar o cálculo, que
não configura. E a exceção já tem caminho: `fator_intensidade` por local, usado
por 21 dos 110.

Fazer direito significa transformar o tipo em **catálogo com fator** (como
`categorias` já é para tarefas): tabela, tela, permissão e migração do enum. É
trabalho real e esbarra numa decisão que a **ata de 17/07 já parqueou** — a
formalização metodológica dos fatores de intensidade, item do Murilo. Fica
proposto, não feito.

### Proteção que faltava

A tabela de fatores é `Record<TipoLocal, number>`, então **tipo sem fator já era
erro de compilação** — e agora também tem teste, porque a tabela poderia ganhar
chave a mais sem ninguém notar. Mutando (removendo `consultorio` da tabela), o
`tsc` reclama e 2 testes caem.

290 testes (eram 287).

**Arquivos:** `types/comum.ts`, `lib/calculations.ts`,
`app/(app)/locais/page.tsx`, `testes/calculos.test.ts`.

---

## 2026-08-24 — O editor reordenava as linhas debaixo do dedo de quem digita

Reportado da tela, dois minutos depois de eu subir o editor: *"muito ruim por os
horários. eu errei 1 e mudou todos? não posso fazer em qualquer ordem?"*.

### A causa

Eu derivei as linhas da tela de `listarIntervalos`, que é a função do
**cálculo** — e ela faz duas coisas certas para somar e cruéis para digitar:
**ordena por horário** e **descarta par incompleto**. Como o componente
recalculava a lista a cada tecla:

- trocar um horário **reordenava as linhas** no meio da edição — mexer em uma
  parecia mexer em todas;
- limpar um campo para redigitar virava `09:00-`, que não passa no filtro, e a
  **linha inteira sumia da tela**.

### O conserto

`paresCrus` / `serializarPares` (novos, puros): o que está escrito, na ordem em
que está, sem validar e sem ordenar. O editor passou a ter **estado próprio**,
semeado do valor e ressemeado só quando o modal abre em outro registro — não a
cada tecla. **Ordem importa no cálculo, nunca na digitação**: quem ordena é quem
soma, e a validação de sobreposição ordena antes de comparar, então digitar fora
de ordem continua sendo pego.

Linha nova passou a nascer **vazia** em vez de `12:00–13:00`: preencher é menos
trabalho que apagar um palpite errado, e evita salvar um intervalo que ninguém
pediu.

### Padrão, de novo

**Sexta vez na sessão**, e a mais direta: reusei a função certa no lugar errado.
`listarIntervalos` normaliza para calcular; a tela precisa do texto cru. Uma
função boa aplicada na camada errada é tão defeito quanto uma função errada — e
nenhum teste da função pegaria, porque ela estava certa.

Um dos testes novos estava errado, não o código: comparei o objeto inteiro de
`sincronizarTrio` entre duas ordens, e `intervalos` **preserva o que foi
digitado** de propósito. Corrigido para comparar só os campos derivados.

287 testes (eram 281). Mutando `paresCrus` de volta para ordenar e filtrar,
3 caem.

**Arquivos:** `lib/intervalos.ts`, `components/CrudManager.tsx`,
`testes/intervalos.test.ts`.

---

## 2026-08-24 — Apagar todos os intervalos precisa apagar de verdade

Furo no conserto de meia hora atrás, achado antes de o dono esbarrar nele.

`csvDoTrio` existe para o cadastro antigo (que só tem o trio) não perder o
intervalo ao ser salvo pelo formulário novo. Mas ele confundia **duas coisas
diferentes**: *"o campo não veio"* e *"o campo veio vazio"*. Na segunda — a
pessoa remove todas as linhas na tela e salva — o serviço caía no trio antigo e
**ressuscitava o intervalo recém-apagado**, calado. Remover ficaria impossível.

Agora `mudancas.intervalos !== undefined` separa os dois casos, e quando a lista
fica vazia o trio zera junto — senão sobraria o par velho no registro e ele
voltaria no salvamento seguinte pela mesma porta.

É a quinta vez na sessão que o defeito está na **composição** e não na peça:
`csvDoTrio` isolado responde certo nos dois casos; quem confundia era o serviço
ao chamar. O teste novo exercita a resolução (registro + o que veio da tela),
não a função sozinha.

281 testes (eram 277).

**Arquivos:** `services/funcionariosService.ts`, `testes/intervalos.test.ts`.

---

## 2026-08-24 — O que a planilha da CESIU diz sobre intervalo, e o silêncio do sábado

Duas perguntas do dono, das que se respondem medindo.

### "Não tem na planilha os intervalos?"

Tem, e são **um por pessoa**:

| aba | linha | tempo |
|---|---|---|
| Glaydson | `INTERVALO 12:00 ÀS 13:30` | **1h30** |
| Eveline | `INTERVALO 13:00 ÀS 14:30` | **1h30** |
| Jeová | `INTERVALO 17:00 ÀS 18:00` | 1h00 |

Nenhum lanche, e **nenhuma menção a sábado** — é uma "Rota Diária", de dia útil.
Ou seja: o cadastro (1h30) está fiel à planilha, e as **2h** digitadas hoje são
informação nova, que a planilha não contém. O sábado 07:00–11:00 também não vem
dela: foi cadastrado hoje pela coordenação (a importação gravou `seg_sex`).

### "E se tiver intervalo no sábado?"

Hoje **não dá**: `jornadaDoDia` zera o intervalo no sábado com horário próprio
(`intervalo_min: 0`, `intervalos: ""`), por decisão registrada no comentário.

Medido antes de opinar: **3 pessoas trabalham sábado, todas 07:00–11:00 — 4h
cravadas**, faixa em que a CLT não exige intervalo (de 4h a 6h são 15 min; acima
de 6h, uma hora). A lacuna é real e está **vazia**. Construir `intervalos_sabado`
agora seria acrescentar campo sem nenhum dado pedindo — exatamente o que a
doutrina desta manhã manda não fazer. Fica à espera de uma sede com sábado maior.

O que **entrou** foi o sistema parar de somar calado:

- **Sábado pela metade agora é recusado.** `jornadaDoDia` só aplica o horário de
  sábado quando os **dois** campos existem; com um só preenchido, ela caía no
  horário do dia útil **em silêncio** — o sábado passaria a valer 8h30 sem
  ninguém pedir. Hoje 0 cadastros estão nesse estado; o caminho é que existia.
- **Saída antes da entrada no sábado** também é recusada.
- **Sábado acima de 4h vira alerta** (não erro): *"o sistema não desconta
  intervalo neste dia, então a jornada líquida do sábado sai cheia"*. É a
  limitação falando por si, em vez de virar número errado.

277 testes (eram 271). A mutação da trava do sábado incompleto derruba 1.

**Arquivos:** `lib/validations.ts`, `testes/intervalos.test.ts`.

---

## 2026-08-24 — A mesma informação em dois campos, e o formulário editava o que perde

Reportado da tela: *"pq ta dando 46h30?"* — Gleydison e Eveline apareciam com
**46h30** de carga semanal, acima das 44h. A conta estava certa (10h de
expediente − 1h30 de intervalo = 8h30/dia × 5 + 4h de sábado). O que estava
errado veio depois: o coordenador abriu o cadastro, trocou o intervalo para
**2h**, salvou — e **o número não se mexeu**.

### A causa

O intervalo mora em **dois lugares**: `intervalos` (CSV de pares, que suporta
lanche + almoço + lanche) e o trio `intervalo_inicio` / `intervalo_fim` /
`intervalo_min`. `minutosIntervalo` lê o **CSV quando ele existe** e só cai no
trio quando está vazio — e o formulário de Funcionários editava **apenas o
trio**. A edição não dava erro e não tinha efeito.

Na DT era o outro lado da mesma moeda: a tela mostrava o par `11:30–13:00` (1h30)
ao lado de um campo "120 min" — **dois controles da mesma tela discordando**,
porque o par mostra o almoço e o total soma os três intervalos. Os lanches
existiam no dado e eram **invisíveis no cadastro**, o que gerou a pergunta
seguinte do dono: *"e os lanches, não deveria ser possível cadastrar também?"*.

### O conserto

`lib/intervalos.ts` (novo, puro): `intervalos` passa a ser a **única** coisa que
se edita, e o trio antigo vira **derivado** dele (`sincronizarTrio`) — o par fica
com o maior intervalo, o total com a soma. Registro velho que só tem o trio
ganha o caminho de volta (`csvDoTrio`), senão abrir e salvar pelo formulário
novo **apagaria o intervalo da pessoa**.

O formulário trocou três campos por **um editor de lista**: linhas de início/fim
com "+ Adicionar intervalo" e remoção — dá para cadastrar lanche, que era o
pedido. Embaixo, a conta ao vivo (*"3 intervalos · 2h descontadas da jornada ·
jornada líquida 8h"*), no mesmo padrão que resolveu a dúvida do "quantas
unidades" na tela de Tarefas.

Validação entrou em `validarFuncionario`, que cliente e servidor compartilham:
formato, fim depois do início, sem sobreposição, dentro do expediente e sem
consumir a jornada inteira. **Encostar não é sobrepor** — tem teste.

### A carga semanal deixou de ser muda

O sistema calculava **46h30** e escrevia em negrito, sem dizer nada. Passa de
44h agora ganha um selo com o excedente e o motivo no título. Mesma regra da
régua de ocupação de hoje cedo: número que serve para medir não pode ficar
calado. A lista também ganhou coluna de **Intervalos**, porque o que sai da
jornada estava invisível ali.

### Errata da minha própria medição

Eu disse **"31 dos 38 funcionários com os dois campos em desacordo"**. O número
está certo mas a leitura não: em 29 deles o **`intervalo_min` já batia** com o
CSV; o que divergia era o *par*, que por construção não consegue representar três
intervalos. Ou seja: era o formulário incapaz de **mostrar** a verdade, não o
dado errado. Precisam de escrita só **2** — Gleydison e Eveline, onde a edição do
coordenador ficou no trio e nunca chegou ao CSV.

**Nada foi gravado na produção.** Esses dois casos são pergunta de fato, não de
sistema: ressincronizar pelo CSV **descartaria** a edição do coordenador e
devolveria 46h30; honrar a edição assume que o intervalo real é de 2h. Com o
conserto no ar, ele digita o correto na tela e a gravação sincroniza tudo.

### O que **não** foi verificado

O editor novo não foi exercitado no navegador — a tela exige sessão e a senha
não passa por aqui. Tem tipo, build e 24 testes de unidade; **não tem prova de
que a lista renderiza e salva na tela**. É o próximo a conferir.

271 testes (eram 244). Quatro mutações pegas.

**Arquivos:** `lib/intervalos.ts` (novo), `lib/validations.ts`,
`services/funcionariosService.ts`, `components/CrudManager.tsx`,
`app/(app)/funcionarios/page.tsx`, `testes/intervalos.test.ts` (novo).

---

## 2026-08-24 — O passo do vazio agora olha os FINS, não só os inícios

Reportado da tela, depois do conserto anterior: *"ele dá certo, mas é muito ruim
de conseguir, o ponteiro do mouse tem que ficar logo abaixo da tarefa 1"*.

**Causa — defeito da deritação que eu escrevi hoje de manhã.** `passoDoVazio`
derivava o passo apenas dos **inícios** do dia. No dia 25/08 do Gleydison havia
duas tarefas, 06:30–06:35 e 07:00–07:05: os dois inícios são múltiplos de 30, e
o passo derivado saiu **30 min**. Resultado: na escala de 2,4 px/min, o único
alvo para "começar às 06:35" eram os ~14px da tolerância do ímã — errando, caía
em 06:30 (em cima da tarefa, abrindo o modal de conflito) ou em 07:00. Um
**precipício**, sem meio-termo.

Os fins do mesmo dia são 06:35 e 07:05. Contando-os, o passo derivado vira
**5 min**: errar a mira passa a dar 06:40, que é inofensivo e ajustável.

O raciocínio que faltou: o fim de uma tarefa **é** um horário que o dia usa — e
é exatamente o horário de "começar logo depois", o gesto mais comum da tela.
Derivar de um conjunto que exclui justamente o que se quer poder reproduzir era
o erro.

### A brecha estrutural, e o que fiz com ela

Mutei a fiação (`AgendaGrid` voltando a passar só os inícios): **os 25 testes de
`encaixe` continuaram verdes**. A função estava certa; quem chamava entregava
metade do dado — e teste unitário nenhum pegaria isso. É a **quarta** vez nesta
sessão que o defeito mora na composição e não na peça.

Então `passoDoVazio` passou a receber `Faixa[]` (`{ini, fim}`) em vez de
`number[]`: **não existe mais a chamada que passa só os inícios** — vira erro de
compilação. Isso não impede escrever um `fim` errado de propósito (mutar
`fim: inicio_planejado` ainda passa nos testes e no `tsc`), mas troca um
**esquecimento** por uma **mentira explícita**, que é muito mais difícil de
cometer sem perceber.

244 testes. `bordasDeEncaixe` já recebia `Faixa[]`; agora as duas funções do
módulo falam a mesma língua.

**Arquivos:** `lib/encaixe.ts`, `components/agenda/AgendaGrid.tsx`,
`testes/encaixe.test.ts`.

---

## 2026-08-24 — "Ele fica falando que vai sobrescrever": eu tinha consertado só a metade do servidor

Reportado da tela: arrastar uma tarefa de 10 min para o vão das **06:30** do
Gleydison (CESIU) abria o modal de autorização dizendo que ia sobrescrever —
mesmo com os 10 minutos cabendo exatamente ali.

**Causa:** em 20/08 eu corrigi `fim_planejado = início + tempo VISUAL` para o
tempo previsto real — **só no servidor**. A validação imediata do cliente
(`validarLocalmente`, em `app/(app)/rotinas/page.tsx`) continuou somando o
visual. Na grade de 30 min da CESIU, uma tarefa de 10 virava 30, pisava na
tarefa das 06:40 e caía em `SOBREPOSICAO` **antes de a API ser chamada**. A
gravação certa do servidor nunca chegava a acontecer.

Valia para os dois caminhos: soltar da paleta **e** mover um card existente
(os dois passam pela mesma validação). O card já desenhava pela duração real,
o que fazia o sintoma parecer coisa do arrasto, e não do cálculo.

**Conserto:** a regra virou uma função com nome — `fimPlanejadoMin(inicioMin,
previsto)` em `lib/calculations.ts` — usada pelo cliente **e** pelo servidor,
nos quatro pontos (validação, card otimista do soltar, do mover e do
redimensionar). Uma soma solta em dois arquivos foi exatamente o que deixou os
dois lados divergirem; com nome e comentário, `+ visual` passa a ser um desvio
visível.

**Terceira vez nesta sessão que "consertei metade"** — antes foi o
`semUndefined` (entrou no `criar` dos dois bancos e no `atualizar` de um só) e
o "Entrada clinica" (corrigido no script de análise, não no conversor). O
padrão é sempre o mesmo: a regra existe em dois lugares e eu conserto o lugar
onde fui olhar.

**Testes:** 240 (eram 236). Os novos exercitam a **composição** — quem calcula
o fim junto com quem valida — e não cada peça isolada, porque isoladas as duas
já passavam. Mutando `fimPlanejadoMin` para voltar a arredondar no bloco, 3
testes caem.

**Arquivos:** `lib/calculations.ts`, `app/(app)/rotinas/page.tsx`,
`services/rotinasService.ts`, `testes/tarefa-curta.test.ts`.

---

## 2026-08-24 — Dois dias da CESIU ficaram com a importação velha (correção de dado, sem mudança de código)

Conferindo a agenda da CESIU contra o dado (a pergunta foi *"ta certo agora?"*),
achei que **18/08 e 20/08 não tinham sido reimportados** depois da correção do
conversor. Efeito prático: Gleydison aparecia com **115% na segunda e 121% na
terça**, mesma rota, sem explicação — o que enfraquece exatamente a prova que a
importação existe para dar.

- **2 blocos criados** — "Limpeza area externa @ Entrada clinica" 07:15–07:45 do
  Gleydison, nos dias 18 e 20 (a tarefa que o conversor engolia por casar com
  `^ENTRADA`).
- **6 blocos atualizados** — consultórios 21–26 do Jeová no dia 18, de 5 para
  10 min, resto da tabela de medianas anterior à correção.
- 16 operações num lote atômico, com `historico` no mesmo commit.

Os cinco dias (18, 19, 20, 21, 24) agora são idênticos: Gleydison 44 tarefas /
**121%**, Eveline 54 / **118%**, Jeová 54 / **109%**. Zero sobreposição e zero
invasão de intervalo em todos.

`execucoes_realizadas` da CESIU está vazia — nada disso era registro de operação
real, só artefato da primeira importação.

### Decisão: os 10 min de ENTRADA continuam vazios

A planilha declara a linha `ENTRADA` **com duração** (Gleydison 06:30–06:40,
Eveline 08:00–08:10; o Jeová tem 12:00–12:00 e o vão de 5 min dele é da
planilha mesmo). Importar como tarefa `presenca` subiria Gleydison para 123% e
Eveline para 120%. **O dono do produto decidiu deixar fora**: contar troca de
uniforme como serviço daria a quem recebe o relatório um argumento para
desqualificar o número inteiro. Fora do cálculo, os 10 min viram ociosidade
prevista — leitura mais conservadora e mais difícil de contestar.

**O vão de 10 min no começo do expediente da CESIU não é bug. Não "consertar".**

### Errata da entrada anterior

Eu havia dito que os vãos restantes eram "o que a planilha declara". **Não
eram.** O do Gleydison às 11:55 vem de três linhas quebradas (L25 diz
`11:55 → 11:35`, e L26/L27 voltam no tempo para horários já ocupados), e o do
Jeová às 15:50 vem de L30 (`16:00 → 14:40`). São consequência das tarefas
deslocadas para a fila — tratamento correto, mas não "declarado".

**Sem mudança de código.** Escrita direta na produção via script de manutenção,
com prévia campo a campo antes de aplicar (a prévia pegou um bug meu: eu
comparava também a chave `__id`, que difere por construção, e o script anunciou
**302** atualizações em vez de 6).

---

## 2026-08-24 — A régua saiu da mão de quem é medido, três chaves foram aposentadas e o passo do vazio virou dado

As três decisões que a varredura de parâmetros da entrada anterior deixou em
aberto. Nenhuma delas cria tela nova; duas apagam.

### 1. Os limites de ocupação só de administrador

`ocupacao_baixa` / `ocupacao_adequada` / `ocupacao_alta` estavam com
`editavel_por_supervisor = true` na produção. São a régua que diz que a CESIU
está em **121%**: bastava um supervisor subir `ocupacao_alta` para 200 e a
sobrecarga sumia da tela sem nada mudar no chão — e depois ninguém conseguiria
distinguir "a sede melhorou" de "alguém mexeu na régua", porque o histórico
guardaria só a mudança do número.

A trava é **de código** (`CHAVES_SO_ADMINISTRADOR` em `lib/permissions.ts`) e
não a flag do banco, de propósito: a flag é dado, e dado se edita na própria
tela de Parâmetros. A regra tem que morar onde a tela não alcança.

**O buraco maior estava na criação, não na edição.** Travar só o `PUT` seria
teatro: `POST /api/parametros` deixava o supervisor **criar** um
`ocupacao_alta` no escopo da própria sede, que sobrescreve o "geral" em
`resolverParametros`. As duas portas passaram a checar a mesma lista.

A coluna "Supervisor edita?" da tela agora mostra **"Só admin"** nessas três
chaves — antes mostraria "Sim" e o servidor recusaria, ou seja, a tela mentiria.

Na produção: `p2`, `p3` e `p4` com `editavel_por_supervisor: false`, para que
uma leitura direta da coleção diga a mesma coisa que o código.

### 2. Três chaves aposentadas

| chave | por quê |
|---|---|
| `tolerancia_sobrecarga_min` | valia **0** desde sempre e **nenhum cálculo a lia** — só existia no default e no seed |
| `folga_minima_percentual` | nunca esteve no banco de produção; default 0 |
| `deslocamento_min_por_tarefa` | idem; entrava na ocupação multiplicado por 0 |

A folga levou junto o painel **"Calibração da folga por sede"** do dashboard, que
existia só para sugerir um valor para ela. Medido antes de apagar:
`servicos_eventuais` tem **0 documentos** — a cadeia inteira (imprevisto → painel
→ parâmetro → marca de alvo na barra de ocupação) nunca produziu um número.

`resumoFuncionario` perdeu o campo `deslocamento_min`. Se o deslocamento voltar,
volta como **dado medido**, não como campo a preencher — está anotado assim em
`docs/08`.

`parametros` foi de **11 para 10 documentos** e de 8 para **7 chaves distintas**.
O documento apagado está inteiro no `historico` (`h_aposenta_p6`), com motivo.

### 3. O passo do vazio deixou de ser configurado

O ímã (entrada anterior) resolveu encostar uma tarefa em outra. O **vazio grande**
continuava preso ao `bloco_agenda_min`: na CESIU, que herdou 30 do "geral" porque
ninguém configurou nada, só dava para começar tarefa em `:00` e `:30` — numa rota
toda em múltiplos de 5.

`passoDoVazio` (`lib/encaixe.ts`) deriva o passo do **próprio dia na tela**: o mais
grosso entre 30/20/15/10/5 que ainda reproduz **todos** os inícios já planejados.
Dá 5 na CESIU, 15 na DT/Benfica/Eusébio, 30 numa sede que só planeja na hora
cheia. **Zero leitura extra** — os inícios já estavam em `rotinas`.

Dois limites, porque dado solto manda demais:

- a **escada** em vez do MDC cru — dois blocos em `06:47` e `07:01` dariam passo
  de 7 minutos, que ninguém reconheceria como jeito de planejar limpeza;
- o **teto no parâmetro** — derivar pode afinar o passo, nunca engrossá-lo, senão
  um dia com duas tarefas na hora cheia deixaria a grade mais grossa do que a
  sede pediu.

O `bloco_agenda_min` continua desenhando a linha da grade e o tamanho do card. Ele
sobrou como **teto**, não como decisão.

### Testes

236 passando (eram 220). As três mutações que importavam foram pegas: passo
sempre igual ao configurado, escada que ignora se o passo reproduz os inícios, e
`podeEditarParametro` sem a lista de chaves travadas. *(A primeira rodada da
mutação da escada deu "passou" — era o `sed` que não casou por causa do escape
do `&&`, não o teste. Refeito em Python: 4 testes caem.)*

**Arquivos:** `lib/permissions.ts`, `lib/encaixe.ts`, `lib/calculations.ts`,
`lib/memoryStore.ts`, `types/Parametro.ts`, `types/comum.ts`,
`app/api/parametros/route.ts`, `app/api/parametros/[id]/route.ts`,
`app/(app)/parametros/page.tsx`, `app/(app)/dashboard/page.tsx`,
`components/agenda/AgendaGrid.tsx`, `components/agenda/OccupancySummary.tsx`,
`components/CalibracaoFolga.tsx` (removido), `testes/permissoes.test.ts`,
`testes/encaixe.test.ts`, `docs/00-doutrina.md`, `docs/02`, `docs/03`, `docs/08`.

---

## 2026-08-20 — "Derivar antes de configurar" entrou na doutrina, e a varredura dos parâmetros

O dono do produto viu o que eu não vi: consertar o encaixe da agenda por
**parâmetro** teria "dificultado 20x". Virou regra e virou varredura.

### Na doutrina

Nova seção **"Derivar antes de configurar"** e uma **sexta pergunta no portão**:

> *Isto pode ser derivado do dado que já existe?* — Se puder, derive. Um
> parâmetro novo não é uma decisão adiada: é uma decisão **transferida** para
> quem tem menos contexto que o sistema, e repetida em cada sede.

O texto guarda o caso completo (o passo de 30 min da CESIU, os 80% de blocos
irreproduzíveis) e por que a saída óbvia era ruim em três frentes — inclusive a
que eu não tinha visto: **o número "certo" piorava outra coisa**. Com passo de 5,
a grade fica com 190 linhas e encostar uma tarefa na outra vira mira de 12px.

Também registra os três exemplos do mesmo movimento já no código
(`CAPACIDADE_TAREFAS` derivada da geometria, `FATOR_POR_TIPO_LOCAL` como padrão
com override, e o `bloco_agenda_min` depois do ímã) e a forma preferida quando a
configuração precisa existir: **derivado por padrão, configurável por exceção**.

### A varredura: 11 parâmetros, 8 chaves

O achado que eu não esperava:

**`bloco_agenda_min` é o ÚNICO parâmetro que alguém já mudou.** Três sedes têm
override (15 min); as outras sete chaves nunca saíram do valor `geral`. São
constantes fantasiadas de parâmetro — cada uma carregando o custo de existir na
tela sem nunca ter servido para nada.

| Chave | Valor | Overrides | Veredito |
|---|---|---|---|
| `bloco_agenda_min` | geral 30 · 3 sedes em 15 | **3** | Derivável dos dados (o MDC dos minutos de início da sede) |
| `ocupacao_baixa/adequada/alta` | 60 / 85 / 100 | 0 | **Juízo de gestão**, não derivável — mas ver abaixo |
| `desvio_justificativa_percentual` | 30 | 0 | Juízo. Manter |
| `tolerancia_sobrecarga_min` | **0** | 0 | Vale zero desde sempre; candidato a aposentadoria |
| `min_execucoes_ajuste` · `desvio_ajuste_percentual` | 3 · 15 | 0 | Estatística do ajuste automático — com **0 execuções** em produção, nunca rodou |
| `folga_minima_percentual` · `deslocamento_min_por_tarefa` | — | — | **Nem existem no banco**: só como padrão no código |

### O achado que vale decisão

**Todas as 8 chaves estão com `editavel_por_supervisor = SIM`** — inclusive
`ocupacao_alta`, que é o número que define o que **é** sobrecarga.

Ou seja: hoje, a pessoa cuja operação está sendo medida pode mover a régua que a
mede. Bastaria pôr `ocupacao_alta = 200` para os 121% da CESIU deixarem de ser
sobrecarga. Nada no sistema acusaria — é um parâmetro legítimo mudando de valor.

Isso não é hipótese ociosa: o propósito declarado da implantação da CESIU é
**comprovar sobrecarga**. Uma régua que o medido pode ajustar não comprova nada.

Por isso a doutrina ganhou também a pergunta final sobre configuração: **quem
pode mudar?** Número que mede a operação não pode ser editável por quem é medido.

**Não mexi em nenhum parâmetro** — é decisão de produto, e a lista está aqui para
ser decidida de uma vez.

### Arquivos

`docs/00-doutrina.md`

## 2026-08-20 — O arrasto virou ímã: o horário deixou de depender da grade

Pergunta do dono do produto, melhor que a minha resposta: *"isso não deveria ser
dinâmico? tipo quando eu coloco embaixo ele já se ajeita?"*

### O que havia

O horário do drop era **encaixe puro na grade**: `inicioGrade + slot ×
bloco_agenda_min`. Isso amarra o que se pode planejar ao passo configurado da
sede.

Medido na CESIU, cujo passo é herdado do `geral` (30 min) porque a sede não tem
parâmetro próprio:

```
minuto em que os 152 blocos começam:
:00=13  :05=8   :10=18  :15=10  :20=18  :25=9
:30=18  :35=11  :40=16  :45=10  :50=13  :55=8
```

A rota usa **todos os múltiplos de 5**. Com passo de 30, **só 31 dos 152 blocos
(20%) caíam num ponto que a agenda oferece** — dava para arrastar uma tarefa para
fora e não dava para arrastar de volta. Era isso que impedia soltar a tarefa
logo depois da "Pegar garrafas de café", que termina às 07:15.

### A regra nova

`lib/encaixe.ts`: o horário é **imantado**. Soltar perto de uma borda encaixa
nela; longe de tudo, cai na grade como antes.

São bordas só os pontos onde uma tarefa **pode começar sem pisar em ninguém**:

- o **fim** de um bloco já planejado — é o "coloquei embaixo da garrafa";
- o **fim** de uma pausa — voltar do almoço já emendando;
- a **entrada** da pessoa.

O **início** de um bloco existente não é ímã, de propósito: encaixar ali começaria
a tarefa exatamente quando outra começa, ou seja, sobreposição garantida.

Tolerância de **6 minutos** (~15px na escala normal): perto o bastante para o
gesto parecer proposital, longe o bastante para não capturar quem mirou no vazio.
Numa rota fina as bordas ficam a cada 5 min, então nunca falta ímã por perto.

### O efeito colateral bom

O `bloco_agenda_min` deixa de ser o que limita o planejamento — passa a ser só o
passo do vazio. A CESIU ainda ganharia com um parâmetro próprio de 5 min para
posicionamento livre em área aberta, mas **não é mais o que trava a operação**.

### Verificado, e o que NÃO foi

12 casos na função pura, incluindo o que motivou tudo (soltar às 07:16 → 07:15),
a fronteira exata da tolerância, e a regra de que início de bloco não imanta.
`tsc` limpo, build limpo, **220 testes**.

**Não exercitei o arrasto no navegador**: fazer isso exigiria digitar senha num
formulário, coisa que não faço. A ligação está checada por tipo e por construção
— a fórmula do topo da prévia é algebricamente a mesma de antes quando o minuto
cai num slot —, mas **o tato do ímã só quem usa julga**. Se 6 minutos agarrar de
menos ou de mais, é um número num arquivo.

### Arquivos

`lib/encaixe.ts` (novo), `testes/encaixe.test.ts` (novo),
`components/agenda/AgendaGrid.tsx`

## 2026-08-20 — O buraco das 07:15 na CESIU: uma tarefa que meu conversor engoliu

O dono do produto olhou a agenda e perguntou: *"tá certo esse buraco aqui?"*. Não
estava.

### O defeito

A linha 7 da aba do Gleydison é `"Entrada clinica"` — um **setor de verdade**
(limpeza de área externa, 07:15–07:45, 30 min). Meu conversor decidia o que era
marco de jornada pelo **nome**:

```python
re.match(r"^(ENTRADA|SAIDA|SAÍDA|INTERVALO)", s.upper())
```

"Entrada clinica" casa. A tarefa foi tratada como o cabeçalho do turno e **sumiu
da importação**, deixando 30 minutos vazios na agenda.

O critério certo nunca foi o nome: é a **coluna A**. Marco não tem funcionário;
tarefa tem. Só o Gleydison tinha uma linha com esse padrão.

### O que isso diz sobre como eu trabalhei

Eu **já tinha achado esse bug** durante a análise da planilha, e escrevi na hora:
*"'Entrada clinica' é tarefa, não marco — o filtro pegou pela palavra 'ENTRADA'.
Refazendo com o critério certo"*. Refiz **no script de análise**. O **conversor**,
que é quem gera o arquivo importado, ficou com o teste velho.

Consertei o diagnóstico e publiquei o gerador com o defeito. E o número que saiu
dali virou apresentação: 115%.

### O número muda

| | Publicado antes | Correto |
|---|---|---|
| **Gleydison** | 43 tarefas · 585 min · **115%** | **44 · 615 min · 121%** |
| Eveline | 54 · 600 min · 118% | inalterado |
| Jeová | 54 · 525 min · 109% | inalterado |

A ocupação dele estava **subestimada em 30 minutos**. Errou para menos — mas
errado é errado, e era o número que iria para a mesa.

### O conserto

Critério trocado no conversor (coluna A, não nome), arquivo regerado — **exatamente
uma linha a mais**, na posição do buraco, sem horário duplicado — e reimportado.

A idempotência da importação fez o trabalho: **1 local, 1 tarefa e 1 rotina
criados**; 86 locais, 90 tarefas e 151 rotinas reaproveitados. Rota padrão
regravada com 152 itens, senão o buraco voltaria no próximo dia gerado.

Conferido na base: `07:10–07:15 → 07:15–07:45 → 07:45–07:55`, encadeado.

### O que fica

Achei três bugs meus nesta sessão olhando dados; **este quem achou foi uma pessoa
olhando a tela**. Eu vejo números que fecham entre si — 43 tarefas somam 585
minutos, coerente — e não vejo que falta um pedaço da rotina de alguém. Vale como
regra: rota importada tem de ser **olhada** por quem conhece a operação, antes de
o número virar argumento.

### Arquivos

Nenhum no repositório — o conserto foi no conversor da planilha (fora do repo) e
nos dados de produção.

## 2026-08-20 — Fechar o dia ganhou teste: a metade do produto que nunca rodou

Em 7 semanas de piloto houve **0 execuções registradas**. O confronto previsto ×
realizado — a razão de o sistema existir — nunca foi exercido em produção. E a
função que faz isso tinha **zero testes**, apesar de já ter tido dois bugs.

Os dois foram achados **por medição, não por teste**, porque não havia teste:

1. `data >= hoje` juntava HOJE e FUTURO. Um dia futuro usava a hora de agora como
   limite e **confirmava como realizado o que ainda não tinha acontecido** — 37
   blocos futuros entraram assim.
2. A checagem de `status` vinha **antes** da contagem, então um bloco com desvio
   **sumia das somas**: elas não fechavam com o total do dia, e não havia como
   explicar a diferença.

### O teste que importa

`somaFecha()`: **confirmadas + já registradas + aguardando horário + sem
declaração === total de blocos do dia**. É a invariante que os dois bugs
violaram, e agora ela é checada em sete dos dez casos.

Os outros cobrem o que o piloto vai encontrar: dia passado confirma; dia futuro
**não confirma nada**; hoje confirma só o que já terminou; desvio já registrado é
contado e **não é sobrescrito** (o supervisor decide antes, o fechamento pega o
resto); tarefa que exige EPI **não entra sem declaração**, e com declaração grava
os **nomes** dos EPIs; rodar duas vezes não duplica; dia vazio não quebra.

### Validado por mutação

Teste que passa não prova que pega bug. Reintroduzi os dois defeitos históricos:

| Bug reintroduzido | Resultado |
|---|---|
| baseline | `exit 0` · 10 passam |
| `data >= hoje` | **`exit 1`** · cai "dia FUTURO não confirma nada" |
| status antes da contagem | **`exit 1`** · caem **três**, entre elas "as somas fecham" |

O segundo derrubar três é o sinal de que a invariante pega o defeito por mais de
um ângulo — inclusive pela idempotência, que quebra junto.

### Sobre a testabilidade

Estes são testes de **serviço**, não de função pura: chamam
`confirmarDiaComoPlanejado` de verdade, contra o banco de memória, sem
infraestrutura nenhuma. É a segunda leva desde que a auditoria derrubou a desculpa
de que `services/` não dava para testar.

`tsc` limpo, build limpo, **208 testes** (eram 198).

### Arquivos

`testes/fechamento-dia.test.ts` (novo)

## 2026-08-20 — Ficha paginada: a CESIU voltou a ter papel

A auditoria anterior descobriu que a ficha comporta 30 tarefas e que a CESIU tem
pessoas com 43 e 54 blocos — o conserto imediato foi **recusar** em vez de
imprimir errado, o que deixou aquela sede sem ficha em papel. Agora tem.

### A decisão de desenho

Cada página é **autossuficiente**: QR próprio, declaração de EPI própria, as duas
assinaturas. Poderia ser mais econômico pôr a declaração só na última folha, mas
no mundo real as folhas se separam e o leitor processa **uma imagem por vez** —
uma folha solta viraria registro sem EPI nenhum.

O QR de cada página leva **as tarefas daquela página** (`n` e os códigos), então o
leitor não precisou de mudança nenhuma: ele já usava o `n` do QR para a geometria.

E a lista de EPIs é a **daquela página**. Declarar os EPIs do dia inteiro numa
folha que só cobre a manhã faria a pessoa afirmar mais do que a folha registra.

`fatiarEmPaginas` ficou em `lib/fichaGeometria.ts`, junto da capacidade de que ela
depende — mesma fonte única que o gerador e o leitor já compartilham.

### Verificado gerando o PDF de verdade, e olhando a folha

Importei a rota real da CESIU e gerei as fichas:

```
Gleydison  43 blocos → 2 páginas
Eveline    54 blocos → 2 páginas
Jeová      54 blocos → 2 páginas
PDF: 6 páginas   (antes seriam 3, com o layout quebrado)
```

Abri o PDF em vez de confiar na contagem. A folha 1 do Gleydison traz "Página 1 de
2" no cabeçalho e termina em 15:30–16:10; a folha 2 começa em 16:10–16:20 — corte
exato, nada duplicado, nada perdido. As duas têm QR, fiduciais nos quatro cantos,
Observações e as duas linhas de assinatura.

A CESIU não tem EPI cadastrado nas tarefas, então o bloco de declaração não
aparece nela — o que é o certo, mas não prova a parte que mexi. Gerei também as
fichas da sede do seed, que tem EPI: a **Aurilene declara 4 EPIs e a Naiane 3**,
cada uma o que as tarefas dela exigem. É a prova de que a lista é por página, e
não o catálogo da sede.

### O que ficou de fora

A recusa continua no código como **rede**: com a paginação nenhuma folha passa da
capacidade, mas `desenhaFicha` segue recusando se receber mais. É uma página que
nunca deveria ser impressa — e prefiro que exista a descobrir de novo pelo papel
assinado.

`tsc` limpo, build limpo, **198 testes** (eram 194): o fatiador não perde nem
duplica tarefa para nenhum tamanho de dia até 120, e toda página resultante cabe.

### Arquivos

`lib/fichaGeometria.ts`, `services/fichaPdf.ts`, `testes/ficha-omr.test.ts`

## 2026-08-20 — Auditoria da ficha e do OMR: a ficha da CESIU sairia errada

A trilha que produz o **papel assinado** por funcionário e supervisor, e que não
tinha **teste nenhum**.

### O desenho está certo, e isso precisa ser dito

O OMR é **sugestão, não decisão**. A tela de conferência mostra cada marca com o
percentual de tinta, contorna de amarelo o que ficou na faixa duvidosa (5%–20%,
que atravessa o limiar de 12%) e deixa **todas as caixas editáveis**. O que é
gravado é o que a pessoa confirmou, não o que a máquina achou. Para um registro
com valor probatório, é a arquitetura certa.

O casamento também é sólido: desde o ORK2 o QR leva o **código de cada linha**
(`codigoLinha`, FNV-1a), então a marca casa por identidade e não por posição —
mudar a agenda depois de imprimir não desloca as marcas. E `parseQR` devolve
`null` para lixo em vez de adivinhar, o que evitaria gravar execução na pessoa ou
no dia errado.

### O achado: a ficha comporta 30 tarefas, e ninguém checava

A geometria já tinha quebrado uma vez — com ~22 tarefas a lista colidia com o
título dos EPIs, porque o topo do bloco era fixo em 350. O conserto tornou o topo
dinâmico, **e a colisão apenas se mudou para n=31**. Ninguém percebeu porque não
havia teste.

Medido:

| Tarefas | Última caixa | 1º EPI | |
|---|---|---|---|
| 27 | y=329,6 | 281,0 | ok |
| **31** | y=276,8 | 281,0 | **colide** |
| 43 | y=118,4 | 281,0 | colide |
| **54** | **y=−26,8** | 281,0 | colide · **abaixo da borda da página** |

**Isso vale para a CESIU, importada ontem**: Gleydison tem 43 blocos no dia,
Eveline e Jeová têm 54. Imprimir a ficha deles hoje produziria um papel em que as
marcas se sobrepõem à declaração de EPI e as últimas caixas **nem são impressas** —
e o leitor amostraria fora do cartão. Assinado assim mesmo.

### O conserto

`CAPACIDADE_TAREFAS` passou a ser **derivada da própria invariante**, com um laço
que acha o último `n` que não colide. Um número escrito à mão envelheceria de novo
no próximo ajuste de layout; este recalcula sozinho.

E o gerador **recusa em vez de imprimir errado**: acima da capacidade sai uma
página nomeando a pessoa, dizendo quantas tarefas ela tem, qual o limite, e o que
fazer (imprimir por turno ou usar o acompanhamento digital). Falha **só naquela
pessoa** — o resto da sede continua imprimindo.

### O que fica em aberto

**Paginação.** Recusar é o certo hoje; o certo de verdade é a ficha continuar na
página seguinte, com QR próprio por página. É trabalho de verdade e merece
decisão, não um encaixe.

**O QR não é autenticado** — `ORK3|sede|data|func|n|códigos` em texto puro. Ele
identifica a rotina, não prova origem. Num processo interno em que o supervisor é
quem escaneia, o risco é baixo; para valor probatório, é limitação a saber.

Segue valendo a pendência antiga: **os nomes dos EPIs não vão no QR**, e a
conferência os reconstrói dos requisitos atuais — se mudarem entre imprimir e
conferir, o gravado diverge do papel assinado. É a decisão com o Murilo.

### Verificado

17 casos novos: invariantes da geometria para **todo** `n` até a capacidade, prova
de que a capacidade é o máximo real (n+1 colide), `codigoLinha` sem colisão em
3.000 linhas, e `parseQR` recusando seis formas de lixo.

`tsc` limpo, build limpo, **194 testes** (eram 177).

### Arquivos

`lib/fichaGeometria.ts`, `services/fichaPdf.ts`, `testes/ficha-omr.test.ts` (novo)

## 2026-08-20 — Senha: mínimo de 10 e recusa de senha trivial

Itens 1 e 2 da auditoria anterior, aprovados pelo dono do produto. O item 3
(bloqueio após N tentativas) fica **de fora de propósito**: coordenadora trancada
às 7h da manhã é a exceção na hora ruim contra a qual a doutrina existe.

### O que mudou

- `MIN_SENHA`: **6 → 10**. Todas as telas leem a constante, então login e conta
  já dizem "ao menos 10" sem tocar em nenhum texto.
- `problemaNaSenha` recusa **senha só de números** e **um caractere repetido**.

A regra dos números tem número: medido em 20/08, uma verificação custa **56 ms**
de scrypt e o login não tem freio. Varrer todas as senhas de 6 dígitos leva 15,6 h
em série — **19 minutos com 50 requisições em paralelo**. E tamanho não salva:
`98765432109876` tem 14 dígitos e continua sendo um espaço pequeno para máquina,
por isso a regra não olha o comprimento.

### Ninguém foi trancado fora

Nada revalida senha no login — `verificarSenha` só compara. As duas pessoas com
conta em produção seguem entrando com a senha que têm, mesmo que tenha menos de
10 caracteres. A regra nova só vale **na hora de definir uma senha**.

O outro lado disso: **as senhas atuais continuam sendo o que eram**. Se alguma for
curta ou só numérica, o conserto é trocá-la — a regra sozinha não alcança o
passado.

### Verificado pela API de verdade

| Senha | Resultado |
|---|---|
| `123456` | recusa — curta |
| `1234567890` | **recusa — só números** |
| `98765432109876` | **recusa — tamanho não salva** |
| `aaaaaaaaaa` | recusa — caractere repetido |
| `SenhaBoa2026` | aceita |
| `1234senha56` | aceita |

E login com a senha antiga (curta): **OK**.

Um tropeço no caminho: a primeira sonda mandou `nova_senha` e a rota espera
`senha`, então tudo chegou vazio e **toda** senha foi recusada por tamanho —
inclusive uma de 12 caracteres. O defeito era da sonda, não do código. Vermelho
também precisa ser conferido antes de virar diagnóstico.

`tsc` limpo, build limpo, **177 testes** (eram 175).

### Arquivos

`lib/sessionConstants.ts`, `lib/senha.ts`, `testes/acesso.test.ts`

## 2026-08-20 — Auditoria de senha e código: o que está bom, e a conta que falta

Continuação da auditoria de autenticação. A entrada anterior consertou o cookie;
esta olha a credencial em si. **Sem mudança de código** — o que achei é decisão de
produto, e vai com número em vez de opinião.

Antes: a trava do `AUTH_SECRET` **foi publicada** (`334ff38`), depois de o dono do
produto confirmar que a variável existe na Vercel.

### O que está bom, e é bastante

- **scrypt com salt por senha**, comparação em tempo constante, e o buraco do
  `senha_hash = ":"` fechado **com o porquê escrito no código** — hash de 0 byte
  fazia `timingSafeEqual(vazio, vazio)` aceitar qualquer senha.
- **Código de primeiro acesso**: 9 caracteres de um alfabeto de 30 = **44 bits**,
  sorteados com rejeição para não enviesar pelo módulo (`byte % 30` direto faria
  os 16 primeiros saírem 12% mais). Alfabeto sem O/0, I/1/L e U, porque o código
  é ditado por telefone.
- **Uso único de verdade**: `definirSenhaUsuario` apaga o código junto, e
  `codigoConfere` recusa quem já tem senha. Expiração de 14 dias conferida, e
  falha fechando se a data estiver ausente ou ilegível.
- **Não vaza quais e-mails existem**: mensagem idêntica para e-mail inexistente,
  código errado, código vencido e conta que já tem senha. Está comentado no código
  como decisão, não por acaso.

### O que falta: nenhum freio de tentativas

`/api/auth/login` aceita tentativas ilimitadas. Não há contador, atraso nem
bloqueio — busquei por `rate limit`, `tentativas`, `lockout`, `throttle` e não
existe nada.

Medi o custo real de uma verificação nesta máquina: **56,3 ms** (scrypt). Daí sai
o tempo para varrer o espaço inteiro de uma senha de 6 caracteres, que é o mínimo
que o sistema aceita hoje (`MIN_SENHA = 6`):

| Senha de 6 | Combinações | Serial | Com 50 em paralelo |
|---|---|---|---|
| **só dígitos** | 1,0 × 10⁶ | 15,6 h | **19 minutos** |
| minúsculas | 3,1 × 10⁸ | 201 dias | 4 dias |
| alfanumérica | 5,7 × 10¹⁰ | 101 anos | 2 anos |
| alfanumérica de 10 | 8,4 × 10¹⁷ | — | — |

O risco não é abstrato: **uma senha numérica de 6 dígitos cai em 19 minutos**. E
como scrypt custa 56 ms de CPU, tentativa ilimitada também é conta na Vercel — o
atacante gasta uma requisição, nós gastamos processamento.

### As três saídas, com o custo de cada uma

1. **Recusar senha trivial** (só dígitos, um caractere repetido) ao definir. Mata
   a linha dos 19 minutos, não estende senha de ninguém, e só aparece na hora de
   escolher. É a mais barata.
2. **Subir `MIN_SENHA`** de 6 para 10. Leva o pior caso para 2 anos. Afeta só
   senha nova; ninguém é deslogado.
3. **Bloqueio após N tentativas.** É o padrão da indústria e o que eu **não**
   faria sem decisão sua: coordenadora trancada às 7h da manhã é exatamente a
   "exceção na hora ruim" contra a qual a doutrina existe.

Minha recomendação: **1 + 2**, e deixar o bloqueio de fora enquanto forem duas
pessoas usando o sistema.

### Arquivos

Nenhum. Diagnóstico.

## 2026-08-20 — Sessão: o segredo público e o token eterno

Auditoria da área de autenticação, que ainda não tinha sido olhada — e não tinha
**nenhum teste**. Dois defeitos, os dois na credencial que decide quem é
administrador.

### 1. O segredo de desenvolvimento em produção

```ts
function segredo(): string {
  return process.env.AUTH_SECRET ?? "segredo-dev-inseguro";
}
```

Sem `AUTH_SECRET`, todo cookie é assinado com uma string **que está escrita neste
repositório**, público no GitHub. Qualquer pessoa monta um payload com
`perfil: "administrador"`, assina com o valor que leu no código, e entra. Nada no
sistema acusa — a assinatura confere.

Agora **falha fechando**: em produção, segredo ausente ou igual ao de
desenvolvimento faz o sistema recusar assinar, com mensagem dizendo o que fazer.
Aplicação fora do ar é recuperável; sessão forjada não é nem detectável.

### 2. O token não expirava

`MAX_IDADE_S = 12h` era só o `maxAge` do cookie — **dica para o navegador**.
`verificarToken` nunca olhava data nenhuma. Um token copiado de um log, de uma
captura de tela ou de uma máquina compartilhada **valia para sempre**.

A validade passou para dentro do payload, que é assinado. Cookie emitido antes
disto não tem `exp` e é recusado: quem estiver com sessão aberta entra de novo uma
vez, e ninguém fica com token eterno.

### Os testes que não existiam

`testes/sessao.test.ts`, 8 casos, incluindo os que importam: **payload adulterado
para virar administrador não cola**; assinatura de outro segredo não cola; token
sem `exp` (o formato antigo) não cola; `exp` que não é número não cola; e em
produção o segredo de desenvolvimento é recusado.

### ⚠️ NÃO PUBLICADO — depende de conferência

O push publica automaticamente. Se `AUTH_SECRET` **não** estiver definida na
Vercel, esta trava derruba a aplicação no próximo deploy. Hoje ela não derruba
justamente porque cai no segredo público — que é o defeito.

Commitado local; publicar só depois de confirmar a variável no painel da Vercel.

`tsc` limpo, build limpo, **175 testes** (eram 167).

### Arquivos

`lib/session.ts`, `testes/sessao.test.ts` (novo), `testes/datasource-contrato.test.ts`
(comentário: a porta é 8085)

## 2026-08-20 — Errata do emulador: eu não tinha verificado o que disse ter verificado

A entrada anterior afirma que o contrato passou a rodar contra o Firestore com
`npm run emulador`. Os **190 testes são reais** e passaram contra um emulador
Firestore de verdade — mas **o emulador não era o que o comando sobe**.

### O que aconteceu

Subi o emulador em segundo plano, esperei a porta 8080 responder, rodei a suíte,
vi 190 verdes e declarei feito. **Não li o log.** Quando fui parar o processo,
achei emuladores de outro projeto rodando e, aí sim, abri o log:

```
!  firestore: Port 8080 is not open on 127.0.0.1, could not start Firestore Emulator.
Error: Could not start Firestore Emulator, port taken.
```

O meu nunca subiu. A 8080 já estava ocupada por um emulador de outro projeto, e a
suíte rodou dentro dele.

**Consequência técnica: nenhuma.** É Firestore de verdade, e o emulador isola por
`projectId` — meus documentos foram para o namespace `orkestria-emulador`, não
para os dados do outro projeto. Conferi as duas coleções nos dois namespaces:
**zero documentos deixados para trás**, porque o `afterAll` do contrato limpa o
que cria.

**Consequência prática: o comando que documentei nunca tinha sido exercido.**

### O conserto

- A porta do projeto passou de **8080 para 8085**. A 8080 é a padrão de todo
  mundo; usá-la garante colisão com qualquer outro projeto aberto na máquina — e
  a colisão falha **calada**, porque a suíte roda alegremente contra o emulador
  alheio.
- `CLAUDE.md` ganhou o aviso em destaque: **confira que o emulador subiu antes de
  confiar no resultado**, com esta história como exemplo.
- `.gitignore` passou a ignorar `firestore-debug.log` e companhia, que o emulador
  larga na raiz.

Refeito com a porta nova e **lendo o log desta vez**:

```
│ ✔  All emulators ready! It is now safe to connect your app. │
│ Firestore │ 127.0.0.1:8085 │

190 passed (190)
```

### O padrão, que já apareceu antes nesta semana

É a terceira vez: o teste de mutação com `--reporter=basic` que nunca rodava, a
suspeita do `fim_planejado` que eu quase reportei sem conferir, e agora isto.
**Verde não é evidência quando você não olhou de onde ele veio.** O anterior eu
peguei porque o baseline saiu vermelho e era impossível; este só peguei por
acaso, ao parar o processo.

`tsc` limpo, **167 testes** sem emulador, **190** com.

### Arquivos

`firebase.json`, `CLAUDE.md`, `.gitignore`

## 2026-08-20 — O contrato passou a rodar nos DOIS bancos: 190 testes

Desde que o contrato de `DataSource` foi escrito eu vinha repetindo a mesma
ressalva: *"os dois bancos concordam" está verificado de um lado só*. A perna do
Firestore ficava pulada por falta de emulador. Acabou.

### O que faltava, e não era muito

Java 21 já estava na máquina. Faltavam duas coisas: um `firebase.json` com a
configuração do emulador, e uma porta em `obterAppAdmin()`.

A porta é a parte que merece explicação. `obterAppAdmin()` exigia service account
sempre — mas **com `FIRESTORE_EMULATOR_HOST` definida o SDK manda TODO o tráfego
do Firestore para o emulador, qualquer que seja a credencial**. Exigir service
account nesse caso não protegia nada; só impedia o contrato de rodar contra o
Firestore de verdade, que é o único jeito de provar o que ele promete.

Não instalei `firebase-tools` como dependência: são ~100 MB para um comando que
roda de vez em quando. O `npm run emulador` usa `npx`, e o que ficou versionado é
a configuração.

### O resultado

```
npm test                                    167 testes, perna do Firestore pulada
FIRESTORE_EMULATOR_HOST=... npm test        190 testes, as duas pernas
```

**Os 23 casos do contrato passam idênticos nos dois bancos.** Inclui os cinco de
atomicidade — então `gravarLote` está verificado contra a semântica real do
Firestore, não contra a minha imitação em memória.

### Por que isso importa mais do que parece

Três bugs de produção desta semana nasceram do banco de memória ser **mais
permissivo** que o Firestore: `push` em vez de `set`, `undefined` aceito, e
`undefined` apagando valor no `atualizar`. O contrato existe para essa família não
voltar — e até hoje ele só provava metade. Agora prova inteiro.

A trava de segurança continua: sem a variável o adaptador do Firestore **nem é
construído**, então não há caminho para o teste escrever na base real; e se ela
apontar para host não-local, o contrato para de propósito.

Documentado em `CLAUDE.md`, na seção de comandos, com o passo a passo das duas
janelas.

`tsc` limpo, **167 testes** sem emulador, **190** com.

### Arquivos

`firebase.json` (novo), `lib/firebaseAdmin.ts`, `package.json`, `CLAUDE.md`

## 2026-08-20 — Três parâmetros ilegíveis para edição, e a porta fechada

Último item aberto da segunda auditoria.

### Errata da entrada anterior

Eu escrevi que os três `bloco_agenda_min` tinham o campo `id` **valendo a string
`"undefined"`**. Está errado, e a convenção deste arquivo é não editar entrada
antiga — então fica registrado aqui: o campo estava **ausente**
(`Object.hasOwn(dados, "id") === false`). Só descobri porque fui checar o tipo
antes de gravar; a interpolação em template mostra `undefined` para os dois casos
e eu tinha assumido o errado.

O sintoma é o mesmo — a tela lê `registro.id`, recebe `undefined`, a URL vira
`/api/parametros/undefined` e o erro é *"Registro undefined não encontrado"* —
mas a causa é outra: o documento foi gravado **sem o campo**, não com ele errado.

### O conserto

Campo `id` = id do documento, nos três. Dado + auditoria no **mesmo `WriteBatch`**,
usando o que foi construído hoje.

Verificado pelo caminho que estava quebrado, não pelo campo: pegar o parâmetro
como a **tela** pega (listar → usar o `.id`) e alcançar o documento como a **rota**
faz (`obter` por esse id).

```
nenhum parâmetro sem `id` na listagem — 0
todo id da listagem resolve o documento — 11/11
ids únicos — 11 distintos de 11
os valores não mudaram — ben=15 · dt=15 · eus=15 · geral=30
nenhum campo id ≠ id do documento em toda a base — 0
auditoria gravada — 3 registros
```

### A porta

Limpar não impede repetir. `exigirId()` em `lib/semUndefined.ts` recusa a escrita
sem `id` **nos dois bancos**, com mensagem que diz o que houve em vez do
`doc(undefined)` críptico do Firestore:

> *Registro de "parametros" sem id utilizável (recebido: undefined). O campo `id`
> é o id do documento — gravar sem ele deixa o registro ilegível para edição.*

Recusa também a string `"undefined"`, que era o meu palpite errado — se algum dia
aparecer, para também.

Um caso novo no contrato de DataSource cobre isso, então vale para memória e
Firestore.

`tsc` limpo, build limpo, **167 testes** (eram 166).

### Arquivos

`lib/semUndefined.ts`, `lib/firebaseClient.ts`, `lib/memoryStore.ts`,
`testes/datasource-contrato.test.ts`

## 2026-08-20 — Escrita em lote virou operação atômica, com a auditoria junto

O último item em aberto da auditoria, e o de maior consequência: **`Promise.all`
de escritas soltas deixa estado pela metade**. Não era hipótese — em 18/08 a
importação da CESIU parou com **86 locais criados e nenhuma tarefa**.

### O desenho

`DataSource` ganhou `gravarLote(operacoes)`. Um lote mistura tabelas de propósito,
porque é isso que permite gravar **o dado e o registro de auditoria no mesmo
commit** — que é, palavra por palavra, a "otimização futura correta" que o
comentário no topo do `lib/historico.ts` já previa desde que foi escrito.

Garantia por implementação, cada uma com o que realmente consegue dar:

| | Garantia |
|---|---|
| **Firestore** | `WriteBatch` — atômico de verdade, partido em pedaços de 500 escritas |
| **memória** | cópia antes, desfaz tudo se qualquer uma falhar |
| **Sheets** | **não é atômico** — a API não tem transação; grava em sequência e o comentário diz isso em vez de fingir |

O `HistoricoDataSource` monta os registros de auditoria e os anexa ao **mesmo**
lote. Antes, cada escrita gerava um log separado: se o log falhasse o dado ficava
sem rastro, e se o dado falhasse no meio os logs já gravados descreviam escritas
que não aconteceram.

### A verificação que fecha o caso

Testei contra o **Firestore de produção**, sem gravar nada (o commit nunca é
chamado):

```
1ª operação (válida) aceita
2ª operação REJEITADA ao montar: Cannot use "undefined" as a Firestore value…
(nenhum commit foi chamado — nada foi gravado)
```

É a **mesma mensagem** do incidente da CESIU. O `batch.set()` valida ao montar,
antes de qualquer escrita — então aquele caso, hoje, falharia com **zero
documentos gravados** em vez de 86 órfãos. Vale para qualquer tamanho de lote.

### Onde foi ligado

- **Importação**: as quatro escritas (locais, tarefas, funcionários, rotinas) eram
  quatro `emLotes` sequenciais. Agora são acumuladas e gravadas **numa operação
  só** — ou a sede inteira entra, ou não entra nada.
- **Geração do dia**: alinhamentos e criações num lote só. Gerar o dia é uma
  operação, não N; não fica metade alinhado e metade não.

### O limite, dito de frente

Dado + log dobram as escritas, e o teto do Firestore é 500 por lote — então a
atomicidade total vale até **~250 registros**. Um dia de Dionísio Torres (277
blocos) passa disso e vira dois pedaços atômicos entre si. Não fica documento pela
metade nunca, mas pode faltar um pedaço; como o id é determinístico, repetir
completa. O que **não** depende de tamanho é o caso da CESIU: erro de validação
estoura ao montar, e aí não escreve nada.

### Verificado

5 casos novos no contrato de DataSource (lote grava tudo; **uma operação inválida
não grava nada**; mistura tabelas; faz criar+atualizar+excluir junto; lote vazio
não quebra) — e eles rodam contra os dois bancos quando o emulador existir.
Importação ponta a ponta reconferida: **151, 43, 84, 194 — idêntico ao de antes**
do refactor.

`tsc` limpo, build limpo, **166 testes** (eram 161).

### Arquivos

`lib/datasource.ts`, `lib/firebaseClient.ts`, `lib/memoryStore.ts`,
`lib/googleSheetsClient.ts`, `lib/historico.ts`, `services/importacaoService.ts`,
`services/modelosService.ts`, `testes/datasource-contrato.test.ts`

## 2026-08-20 — Segunda auditoria: as 57 portas, a integridade dos dados, e a desculpa que caiu

Auditoria mais dura que a primeira, no espírito de "o que mata isso, e que
evidência eu tenho de que não pode acontecer?". Enumerei conjuntos **completos**
em vez de amostrar, e medi a base em vez de confiar no código.

### O que NÃO tem problema (e vale dizer)

- **57 rotas de API, nenhum buraco de autorização.** Enumerei todas, método a
  método. As que escrevem sem `podeEscrever` usam outra guarda correta
  (`podeGerenciarUsuarios`, `podeGerenciarCatalogo`, ou `perfil !== "administrador"`
  inline). As duas mais perigosas — `migrar-firebase` e `setup` — são admin **e**
  travadas por ambiente: a migração recusa quando `DATA_SOURCE=firebase`, ou seja,
  é inerte em produção. Defesa em profundidade.
- **Exclusão não deixa órfão.** `deleteSede` e `deleteFuncionario` contam os
  vínculos, **bloqueiam** com mensagem em português e apontam a saída certa
  ("marque como Inativo"). Testado nos dois.
- **Integridade referencial**: varri 17 coleções e 18 relações de chave
  estrangeira em 3.400 documentos. **Zero FK órfã, zero campo obrigatório vazio,
  zero e-mail duplicado, zero sede herdada errada.**

### Achado 1 — três parâmetros com `id` corrompido

`bloco_agenda_min` de Dionísio Torres, Benfica e Eusébio estão gravados com o
campo `id` valendo a **string `"undefined"`** (o id do documento está certo). Não
vieram do código atual — `createParametro` usa `novoId()` para os dois.

Efeito: a leitura funciona (filtra por chave+sede, não por id), então o bloco de
15 min dessas três sedes está valendo. Mas **editar qualquer um dos três pela tela
falha**: a URL vira `/api/parametros/undefined`, o documento não existe e o erro
que aparece é *"Registro undefined não encontrado em parametros"*. E os três
compartilham o mesmo `id`, então são indistinguíveis por ele.

Não corrigi: é escrita em produção e não foi pedida. O conserto é gravar o campo
`id` igual ao id do documento — três documentos.

### Achado 2 — 58 blocos onde o desenho e a conta discordam

`(fim − início) ≠ tempo_previsto_min` em 58 de 2.164 blocos (52 em DT, 6 em
Benfica, todos "planejada"). A agenda **desenha** pelo intervalo e a ocupação
**conta** pelo previsto — então o mesmo bloco aparece com 50 min e vale 30.
Somados: a agenda desenha **2.170 min** onde a ocupação conta **1.815** — 355 min
de divergência.

Onze são explicados pelo arredondamento antigo (`fim = início + tempo VISUAL`,
consertado em 18/08). **Os outros 47 não são.** São dados de junho, de uma versão
anterior do importador.

Suspeitei de bug vivo — que `fim_planejado` só fosse recalculado quando a posição
mudasse — **e estava errado**: `redimensionou` entra em `mudouPosicao`. Conferi
antes de reportar, e o teste ficou escrito para que a suspeita não precise ser
investigada de novo.

### Achado 3 — a desculpa da primeira auditoria caiu

A primeira auditoria disse que `services/` tinha zero testes porque "toca banco".
**Não toca**: `getDataSource()` cai em memória quando `DATA_SOURCE` não está
definido, e o vitest não define. Escrevi um teste chamando `createRotina` e
`updateRotina` direto — **três dos quatro casos passaram na primeira execução**,
sem nenhuma infraestrutura.

O quarto falhou por um motivo bom: escolhi mover o bloco para 09:00, que é o
lanche da Aurilene no seed, e a validação recusou corretamente.

Ou seja: as 3.876 linhas onde nasceram todos os bugs desta semana **sempre foram
testáveis em processo**. Ninguém testava. `testes/rotina-invariantes.test.ts` é o
primeiro; trava a invariante do bloco no criar, no mover e no redimensionar.

`lib/memoryStore.ts` ganhou `reiniciarBanco()` como costura de teste — o banco vive
no `globalThis` para sobreviver ao HMR, então sem isso um caso contamina o outro.

`tsc` limpo, build limpo, **161 testes** (eram 157).

### Arquivos

`testes/rotina-invariantes.test.ts` (novo), `lib/memoryStore.ts`

## 2026-08-20 — Os 45 blocos impossíveis saíram da base

Item 3 e último da auditoria de QA. Os itens 1 e 2 impediram o defeito de voltar;
este limpou o que ele já tinha deixado.

### O que eram

**42 pares sobrepostos** (38 blocos distintos) e **7 blocos dentro do próprio
almoço**, em Dionísio Torres e Benfica, entre 24/06 e 04/08.

O levantamento derrubou a hipótese fácil: **`mesma tarefa nos dois lados: 0`** —
nenhuma era duplicata. Em todos os 42 pares as tarefas eram **diferentes**
("Varrição externa" × "Limpar o refeitório"; "Anatomia (Lab 1)" × "CRM"). O campo
`obs` mostrou como nasceram: quase todo par tem um lado `"Rota padrão"` e outro
`""`, com horários de criação distintos — em Benfica 07/08, os `""` às **19:01** e
os `"Rota padrão"` às **19:49**. O dia foi montado de um jeito e a rota padrão
gerada **por cima**, sem checagem de conflito. É exatamente o furo fechado no
item 2.

### Por que eu tinha recomendado NÃO mexer

Como não eram duplicatas, cancelar um lado apaga serviço que alguém planejou, e
escolher qual sobra é decisão operacional, não técnica. Em DT vários pares foram
criados **no mesmo minuto**, então a regra decidiria por milissegundo.

O dono do produto respondeu o que só ele sabia: **DT e Benfica eram dados de
teste**. Com isso a objeção cai — não há serviço real a preservar — e a correção
foi autorizada.

### Como foi feito

`status: "cancelada"`, **não exclusão**: é estado de primeira classe, some das
contas de ocupação e **pode ser desfeito**. Cada bloco recebeu no `observacao` o
motivo ("Cancelado na correção de 20/08: sobrepunha X (14:30–14:45)"), e cada
alteração gerou registro em `historico` — 45 deles, como toda escrita do sistema.

Regra: em cada par, cancelar o **criado por último** — o que entrou por cima do
dia já montado. Os 7 do intervalo não têm par: foram cancelados por serem, eles
mesmos, o bloco impossível.

Fluxo em três passos, o mesmo da renovação em lote: prévia → aplicar → conferir.

### Conferido na base inteira, não só no que mexi

```
blocos totais: 2164 · cancelados: 45 · ativos: 2119
sobreposições restantes: 0
dentro do intervalo restantes: 0
registros de historico do reparo: 45
```

### O que sobra para a operação decidir

**O lanche da Fernanda/Zenir.** Quatro dos sete casos de intervalo eram a mesma
coisa repetida: "Limpeza dos WCs 6º andar", 09:00–09:30, com lanche cadastrado
09:00–09:15. Cancelei o bloco, mas se o horário do lanche no cadastro é que está
errado, o conserto certo é lá — e aí a tarefa deveria voltar. Uma linha resolve,
e só quem conhece a rotina dela sabe qual dos dois é o certo.

Nenhuma mudança de código nesta entrada: 157 testes seguem passando.

### Arquivos

`DIARIO.md` (só registro; o reparo foi script de manutenção, não mudança de código)

## 2026-08-20 — A regra da agenda passou a valer nas 4 portas, não em 1

Item 2 da auditoria de QA. O achado era este: a invariante da agenda — não pode
sobrepor, não pode cair no intervalo, não pode sem o requisito exigido — era
aplicada em **1 das 4 portas** que criam `rotinas_planejadas`.

| Caminho | Antes |
|---|---|
| `createRotina` (arrastar) | ✅ `validarAlocacao` completo |
| `duplicarDia` (copiar) | ⚠️ só sobreposição, **reimplementada inline** |
| `gerarDiaDaRotaPadrao` (**o clique principal**) | ❌ nenhuma |
| `aplicarImportacao` | ❌ nenhuma |

Não era risco teórico. Medido na base: **38 sobreposições e 7 blocos dentro do
próprio intervalo**, gravados desde junho, em silêncio. A premissa que justificava
não validar — *"a rota é dado já validado"* — é falsa quando a rota nasce de uma
importação, que também não validava.

### O que foi feito

`lib/validacaoDoDia.ts` (novo): função **pura**, valida um dia inteiro com as
mesmas regras do arrasto. Ficou em `lib/` de propósito — é o que a torna testável
e o que evita a quarta reimplementação da mesma regra.

**Não bloqueia.** Rota que não cabe na jornada é o dado que interessa; o que muda é
que para de sair calado. A geração e a importação passaram a devolver
`comProblema` + a explicação em português no resultado que a tela já mostra.

Duas exclusões deliberadas e documentadas no código:

- **`FORA_DO_EXPEDIENTE` não é reportado.** É o caso dos 27 blocos propositais da
  CESIU, e já é sinalizado onde importa (hachura amaranto no card, contagem no
  cabeçalho). Reportar de novo afogaria os que importam.
- **`SOBRECARGA` também não** — é `nivel: "alerta"` e apareceria em *todo* bloco de
  uma sede acima de 100%.

### O bug que o teste ponta a ponta pegou (e o unitário não)

A primeira rodada acusou **302 problemas numa importação limpa de 151 blocos**. Eu
relia o dia **depois** de gravar e ainda concatenava os novos: cada bloco
sobrepunha a própria cópia. Os 13 testes unitários passavam — o defeito estava na
ligação, não na regra. Corrigido nos dois caminhos (relê e não soma).

### Verificado ponta a ponta

Cenário do defeito: importar por cima de um dia já montado.

- 1ª importação (dia limpo): 151 blocos, **`comProblema` ausente** — sem falso positivo
- 2ª importação deslocada 5 min: **84 blocos acusados**, `84× SOBREPOSICAO`, com a
  frase *"Gleydison às 06:50 (Deixar garrafas de café): Sobreposição com tarefa já
  planejada às 06:45"*
- E **não bloqueou**: os 194 blocos foram gravados
- Cópia de dia: 152 copiadas, 42 puladas, sem falso positivo

`tsc` limpo, build limpo, **157 testes** (eram 144).

### Continua em aberto

Os **38 + 7 já gravados** em DT e Benfica. A validação vale para escrita nova; o
que está lá continua lá. É o item 3 da auditoria.

E uma leitura amplificada que achei de passagem: `duplicarDia` chama
`getRotinasByData(dataDestino)` **sem sede**, lendo o dia das 18 sedes para filtrar
em memória — exatamente o que o índice composto existe para evitar. Não mexi: passar
a sede muda o alcance da checagem de conflito e merece decisão própria.

### Arquivos

`lib/validacaoDoDia.ts` (novo), `testes/validacao-dia.test.ts` (novo),
`services/modelosService.ts`, `services/importacaoService.ts`,
`services/rotinasService.ts`

## 2026-08-20 — Contrato de DataSource: a mesma bateria nos dois bancos

Auditoria de QA. O ponto de partida não foram os bugs, foi **o buraco que os
deixou passar**: em dois dias, dois defeitos chegaram à produção e nenhum dos 125
testes pegou.

### O que a medição mostrou

| Camada | Linhas | Testada |
|---|---|---|
| `lib/` (funções puras) | 4.337 | 10 módulos |
| `services/` (regra + **toda escrita**) | 3.876 · 83 funções | **zero** |
| `app/` + `components/` | 14.706 | zero |

Os testes importavam 10 módulos, **todos de `lib/`** — e os dois bugs nasceram em
`services/`. Cobertura invertida ao risco: o que é puro e fácil estava coberto; o
que toca banco, não.

### O defeito que a auditoria achou, e ele era meu

`semUndefined` tinha sido aplicado ao `criar` dos **dois** bancos, mas ao
`atualizar` **só do Firestore**. Ou seja: consertei metade do bug de 18/08 e criei
um novo na outra metade, com um teste que cobria só a metade consertada. Em
memória, `atualizar({campo: undefined})` **apagava** o valor; no Firestore,
preservava. Corrigido em `lib/memoryStore.ts`.

### O contrato

`testes/datasource-contrato.test.ts`: **17 casos rodados contra qualquer
implementação de `DataSource`**. Memória sempre; Firestore só com o emulador —
e essa é a trava de segurança, porque sem `FIRESTORE_EMULATOR_HOST` o adaptador
nem é construído, então não existe caminho para escrever na base real por engano.
Há uma segunda trava: se a variável apontar para host não-local, o contrato para.

Os casos não são genéricos: cada um dos três incidentes virou um teste nomeado.

### Provado por mutação, não por "passou"

Contrato que passa não prova nada — o que prova é ele **ficar vermelho quando o
bug volta**. Reintroduzi os três defeitos históricos, um a um:

| Bug reintroduzido | Contrato |
|---|---|
| baseline | `exit 0` · 17 passam |
| 25/06 — `criar` com `push` | **`exit 1`** · caem "substitui, não duplica" e "dois criar concorrentes" |
| 18/08 — `criar` sem `semUndefined` | **`exit 1`** · cai "undefined grava SEM a chave" |
| 20/08 — `atualizar` sem `semUndefined` | **`exit 1`** · cai "undefined PRESERVA o valor" |

Um susto no caminho que vale registrar: a primeira rodada usou
`--reporter=basic`, que **não existe no vitest 4** — o carregador estourava e o
teste nunca rodava. Os três "pegou" iniciais vinham da palavra "failed" na
mensagem de erro do reporter, não de teste vermelho. Refeito pelo código de saída.

### O que o contrato NÃO cobre, e continua em aberto

**Índice composto**: o emulador não exige índice, então consulta multi-campo passa
lá e pode falhar em produção. Segue sendo responsabilidade do
`firestore.indexes.json`. Hoje as duas consultas compostas que existem batem com
os dois índices declarados — conferido.

`tsc` limpo, build limpo, **144 testes** (eram 125) + 1 pulada.

### Arquivos

`testes/datasource-contrato.test.ts` (novo), `lib/memoryStore.ts`,
`testes/datasource-memoria.test.ts`

## 2026-08-18 — Card curto: o texto cabe em vez de ser cortado

Segunda observação do dono do produto olhando a CESIU: *"e esses textos cortados nos
cards?"*. Fui medir antes de mexer, e o diagnóstico foi mais específico do que a
aparência sugeria.

**Não havia sobreposição** — o posicionamento estava correto (0 cards sobrepostos nas
três colunas). O problema era só de altura: a escala é ~2,4px por minuto, então uma
tarefa de **5 min ocupa 12px**, e uma linha de 12px com entrelinha 1,15 mais o respiro
pede ~17px. O texto era cortado no meio. Contagem: **21 cards abaixo de 18px no Jeová**,
4 no Gleydison, 1 na Eveline.

E um detalhe que só o DOM mostra: o rótulo reservava **14px à direita** para o botão "×"
— num card de 12px de altura. Espaço morto onde não sobrava espaço.

Novo degrau `micro` (altura < 20px), abaixo do `compacto` que já existia: fonte 10,
entrelinha 1, sem respiro vertical e sem a reserva do "×" (que aparece só no hover de
qualquer jeito). **Nenhum nome de tarefa foi escondido** — a alternativa seria trocar o
texto por um traço colorido, e aí uma rota de 21 consultórios seguidos vira uma pilha de
listras anônimas, que é pior para quem precisa ler a rota.

Rota com muita tarefa curta não é exceção: na CESIU são **92 de 151**.

### Verificado

Antes: praticamente todo card de 5 e 10 min com o rótulo serrado. Depois: **11 casos**,
todos de 22px com nome longo, onde o `-webkit-line-clamp` corta **com reticências** — que
é o comportamento certo, não texto partido ao meio. Conferido na tela, comparando com a
captura anterior. `tsc` limpo, build limpo, 125 testes.

### Arquivos

`components/agenda/CardRotina.tsx`

## 2026-08-18 — Tarefa que passa da saída agora se identifica

Pedido do dono do produto depois de olhar a agenda da CESIU: *"as tarefas depois da
saída podiam ter alguma sinalização"*. Estava certo — na tela, as três tarefas da Eveline
às 18:30, 19:00 e 19:30 (ela sai às 18:00) eram **idênticas** às do horário normal.

A faixa `.celula-fora-jornada` já pintava o **fundo** fora do turno, mas o card fica por
cima e some com ela. Ou seja: o sinal existia e era encoberto exatamente onde importava.

Três marcas, todas no card:

- **espinha amaranto** (`var(--acento)`) no lugar da cor da categoria — visível mesmo no
  card de 14px, que é o mínimo da grade;
- **hachura amaranto** na mesma diagonal das faixas de intervalo e de ocioso, para ler
  como a mesma família visual;
- **borda tracejada**, porque tracejado já significa "não é firme" no resto da interface.

E, no cabeçalho da coluna, a **contagem**: `08:00–18:00 · líq. 8h30 · 10 passam da saída`.
Um card solto no fim do dia não diz a extensão do problema; o número no topo diz, e é
onde o olho vai antes de descer a coluna.

A regra é **termina depois da saída**, não *começa* depois — assim a tarefa que
atravessa o fim do expediente também conta. Por isso a Eveline aparece com 10 e não com
9: a limpeza do Consultório 03, das 17:55 às 18:05, atravessa.

Nada disso bloqueia: rota que não cabe na jornada é o dado que interessa, e o sistema
continua deixando gravar. O que mudou é que **agora ela se identifica**.

Detalhe que custou uma volta: escrevi a marca em `globals.css` e ela não apareceu — o
card define `background` e `border` **inline**, e estilo inline vence classe. Movido para
o inline (com o porquê comentado no código) e a regra de CSS morta foi removida em vez de
ficar lá parecendo que funciona.

Verificado no navegador, por estilo computado: 28 cards marcados (10 + 11 + 7), borda
`dashed rgb(156,13,56)`, hachura presente; card normal segue `solid` com a espinha da
categoria. `tsc` limpo, build limpo, 125 testes.

### Arquivos

`components/agenda/CardRotina.tsx`, `components/agenda/AgendaGrid.tsx`, `app/globals.css`

## 2026-08-18 — CESIU importada: dois bugs que só o Firestore real mostrou

A coordenação mandou a "Rota de Trabalho ASG — CESIU **Rota Diaria utopia**" (o nome é
dela). Três ASGs, 86 locais, 151 tarefas. O pedido: importar, consertar os horários
errados e **deixar a sobrecarga comprovada no sistema**.

### O que a planilha não conseguia provar

8 linhas com FIM antes do INÍCIO; 7 em que a coluna TEMPO não bate com FIM−INÍCIO; 3
sobreposições reais (uma pessoa em dois consultórios ao mesmo tempo); e a prova de
copiar-colar: os seis horários de FIM das linhas 30–35 do Jeová são **idênticos, minuto
a minuto**, aos da Eveline — mas o turno dele começa ao meio-dia. As colunas "Área por
local (m²)" e "Produtividade" existem no cabeçalho e estão **100 % vazias**: a planilha
tenta ser o que o Orkestria calcula e para no meio. Documento com aritmética
contraditória não sustenta reivindicação de sobrecarga numa mesa; a primeira conferência
derruba.

### Os dois bugs

**1. `undefined` em campo opcional derrubava a escrita.** `categoria_id` saía `undefined`
quando a planilha não traz categoria. O banco de memória guarda; o **Firestore recusa o
documento inteiro**. A primeira tentativa parou no meio: **86 locais criados, zero
tarefas**. Consertado na fronteira (`lib/semUndefined.ts`), aplicado **nos dois bancos**
— o falso não pode ser mais gentil que o real, senão a falha só aparece em produção. É a
mesma família do `criar` que fazia `push` em memória e `set` no Firestore.

**2. Tarefa curta reservava o bloco inteiro.** `createRotina` gravava
`fim_planejado = início + tempo VISUAL` (arredondado para cima). A validação de
sobreposição compara contra esse fim. Uma tarefa de 5 min começando 06:45 era gravada
terminando **07:15** — a CESIU usa bloco de **30 min** —, e a seguinte era recusada com
`SOBREPOSICAO`. Efeito real: **"Gerar o dia" a partir da rota padrão pularia quase tudo**
naquela sede, porque 92 das 151 tarefas duram 5 ou 10 min. O clique único que justifica a
rota padrão simplesmente não funcionaria. Agora o fim gravado é o real; `tempo_visual_min`
e `blocos_ocupados` seguem valendo para a grade (altura clicável, arrasto, resize).

O achado veio do dono do produto: *"o sistema tinha que aceitar mais de 1 tarefa por
bloco"*. Estava certo — e a minha explicação anterior estava errada: eu havia dito que a
tela mostraria 156–188 %, número que **eu** tinha somado e que tela nenhuma exibe (a
ocupação usa `tempo_previsto_min`; a função até documenta *"não o tempo visual"*).

### Como os horários foram consertados

Quatro regras, com relatório linha a linha (45 ajustes): duração real = FIM−INÍCIO (a
coluna TEMPO é derivada e está velha); FIM quebrado → mediana da mesma tarefa nas outras
abas; quem invade outra tarefa ou o intervalo sai do horário declarado; e a fila
(deslocadas + as 24 **sem horário nenhum**, com duração de tarefas iguais) entra depois da
última tarefa — **passando da saída**, que é a prova.

### O resultado, calculado pelo sistema

| | Serviço | Jornada | Ocupação | Termina | Após a saída |
|---|---|---|---|---|---|
| Gleydison | 585 min | 510 | **115 %** | 18:30 (sai 16:30) | 11 tarefas |
| Eveline | 600 min | 510 | **118 %** | 19:40 (sai 18:00) | 9 tarefas |
| Jeová | 495 min | 480 | **103 %** | 22:10 (sai 21:00) | 7 tarefas |

A conta é **conservadora**: ficou de fora tudo que está nos rodapés da planilha — pintura
de salas e corredores, capinação do entorno, mangueira às terças e sextas, vidros das
recepções, rega das plantas e a organização da pós **aos sábados**, que os três fazem. Não
inventei duração para prosa. E mesmo descontando as tarefas da cauda que repetem uma já
agendada no mesmo dia (6 das 9 da Eveline), os três seguem acima de 100 %: 112 %, 106 % e
109 %.

Isso também tira a CESIU do zero — era a sede **principal e vazia** do único coordenador
real do piloto, o achado que a 4ª consulta ao gpt-5.6-sol apontou como o bloqueio de fato.

### Verificado

Analisador do próprio sistema: **0 erros**, 46 avisos (27 são "fora do expediente" — a
sobrecarga dita pelo sistema). Gravado: 86 locais reaproveitados, 90 tarefas, 3 pessoas,
151 blocos, 151 itens de rota padrão. `categoria_id` ausente do documento; blocos com
`previsto=10min` e `fim` real. **125 testes** (eram 117), `tsc` limpo, build limpo.

### Arquivos

`lib/semUndefined.ts` (novo), `lib/firebaseClient.ts`, `lib/memoryStore.ts`,
`services/rotinasService.ts`, `app/(app)/rotinas/page.tsx`,
`testes/sem-undefined.test.ts` (novo), `testes/tarefa-curta.test.ts` (novo),
`testes/datasource-memoria.test.ts`

## 2026-08-11 — Renovação em lote: a prévia é a mesma conta que a escrita

A entrada anterior deixou a **renovação em lote** de fora com uma razão escrita:
*"sobrescrever data em massa é destrutivo e merece desenho próprio — provavelmente com
preview do que vai mudar"*. É esse desenho.

### O caso real

"A turma toda renovou o NR." Hoje isso é abrir 15 modais e digitar a mesma data 15
vezes. O lote de ontem não resolvia de propósito: ele **preserva** validade existente,
e renovar é justamente sobrescrever.

### Por que a prévia não é enfeite

Sobrescrever data é destrutivo e **silencioso** — a data antiga não volta. Então a
prévia não é um resumo bonito da intenção: é **o próprio plano**. `planejarRenovacao`
calcula a lista e não escreve nada; `aplicarRenovacao` chama a **mesma função** e só
grava o que ela devolveu. A prévia não pode mentir porque não existe uma segunda conta
de onde a mentira sairia — é o mesmo padrão da geração sombra × geração real.

### O que fica fora do plano, e por quê

| Fora | Motivo |
|---|---|
| Validade igual ou posterior à nova | Renovar seria **retroceder** a data de quem já está em dia |
| Qualificação sem prazo | Não expira — pôr data nela é criar um vencimento que não existia |
| Par que a pessoa não tem | Renovar não é cadastrar; para isso existe "Lançar novas" |

Os três aparecem **contados** no rodapé da prévia, não desaparecem calados: *"Fora do
plano: 0 já com data igual ou posterior · 1 que não expiram · 0 sem essa capacitação"*.

### Prévia velha é recusada

Entre ver a prévia e confirmar, alguém pode mexer na base. A confirmação manda de volta
`esperado` (o número que a pessoa **viu**); o servidor recalcula e, se não bater, para:
*"A prévia mostrava 5 renovação(ões) e agora são 4 — a base mudou. Revise antes de
confirmar"*. Sem isso, o clique aplicaria uma decisão tomada sobre outra realidade.

### Verificado (15 checagens)

As duas que importam: **a prévia não alterou nada** (coleção inteira comparada byte a
byte antes e depois) e **a prévia desatualizada foi recusada com 422** e a frase acima.
Além delas: planeja as 4 vencendo; deixa de fora a que não expira, a que já está em dia
e a pessoa sem o par; cada linha traz `de → para`; aplicar muda só o que estava na
prévia, não cria registro novo, não retrocede a que estava em dia; sem validade nova →
422 explicando. Conferido no navegador: 5 linhas `de → para` e o botão "Confirmar 5
renovação(ões)".

Permissão: a rota checa `podeAlterarSede` de **cada** pessoa do lote — nem prévia de
gente de outra sede. `tsc` limpo, build limpo, 117 testes.

### Arquivos

`services/qualificacoesService.ts`, `app/api/qualificacoes/renovar/route.ts` (novo),
`components/LoteQualificacoes.tsx`

---

## 2026-08-11 — Qualificações em lote: pessoas × capacitações numa chamada

Pergunta do dono do produto: *"se o funcionário tiver 20 qualificações, tem que ir 20x
no modal?"* Tinha. E o caso real é pior que o do exemplo.

### O custo que existia

`CrudManager` puro: **um registro por modal**. Uma pessoa com 20 treinamentos custava
20 rodadas **reescolhendo a pessoa** toda vez. E a forma mais comum na realidade é a
inversa — uma **turma** de 15 pessoas fazendo o mesmo NR na mesma data custava 15
rodadas reescolhendo o treinamento.

### Por que isto passa no portão

A doutrina põe **ação em massa** explicitamente na **implantação**, que *"acontece uma
vez, pode ser pesada"*. O que não pode engordar é o ato diário — e este caminho não
aparece nele: o painel fica **recolhido** por padrão, acima da lista.

E há um motivo operacional além do conforto, que a crítica externa já tinha apontado:
*"qualificação que bloqueia com base vazia precisa aparecer na implantação, antes de
virar exceção às 7h da manhã"*. Hoje a produção tem **zero** qualificações e a agenda
bloqueia tarefa com requisito — encher essa base barato evita a exceção na hora ruim.

### Como funciona

Marca pessoas, marca capacitações, e o sistema **cruza as duas listas**: 4 pessoas × 3
capacitações = 12 registros numa chamada. Filtro de sede encurta a lista, "marcar
todas" resolve a turma, e validade e nível valem para o lote.

**Não sobrescreve validade existente.** Par que já existe é **contado e deixado como
está** — renovar é editar. Isso é deliberado: um lote que atualizasse datas apagaria,
por descuido, a validade certa de quem já estava cadastrado.

**Recusa individual não derruba o lote:** EPI não é qualificação possuída, então
entra na conta de recusadas com o motivo em português, e o resto do lote passa.

### Verificado (14 checagens)

4×3 → 12 criadas com validade e nível do lote, sede derivada do funcionário; repetir o
lote → 0 criadas, 12 já existentes; **a validade que eu editei à mão antes de repetir
foi preservada**; capacitação nova no meio → cria só as 4 dela e pula as 12; EPI →
1 recusada com motivo e o resto seguindo; lote vazio → 422 explicando. Painel conferido
no navegador: vem recolhido, abre com as duas listas e a contagem no botão.

`tsc` limpo, build limpo, 117 testes.

### O que NÃO foi feito

**Renovação em lote** ("a turma toda renovou o NR"), que é o caso recorrente. Fica de
fora por ora porque sobrescrever data em massa é destrutivo e merece desenho próprio —
provavelmente com preview do que vai mudar.

### Arquivos

`services/qualificacoesService.ts`, `app/api/qualificacoes/lote/route.ts` (novo),
`components/LoteQualificacoes.tsx` (novo), `app/(app)/qualificacoes/page.tsx`

---

## 2026-08-11 — Reduzir superfície: rejeitado item a item, com evidência

**Nenhuma mudança de código, e é o resultado.** A tarefa era esconder o que não tem
uso e fundir telas (sugestões da 3ª rodada da crítica externa). Fui conferir cada
item **no código** em vez de implementar a lista.

### Os três "esconder já"

| Item | Veredito |
|---|---|
| "Duplicar e modelos" enquanto não houver modelo | **Errado** — é o único caminho para **criar** o primeiro modelo. O código já documenta isso (`FiltersBar.tsx`): *"quem monta um evento monta no DIA e precisa salvar o modelo ali mesmo"*. Esconder trancaria a porta por dentro. |
| "Repetir dia anterior" quando houver rota padrão | **Já feito** — `page.tsx:665` condiciona a `!temRotaPadrao`. Os dois painéis são mutuamente exclusivos desde antes. |
| Controles de camada enquanto tudo for diário | Mesma armadilha do primeiro (bloquearia criar a primeira camada), e o seletor **já** só aparece ao marcar "rota padrão". |

A agenda já era disciplinada. A crítica propôs a partir do inventário que eu mandei,
não do código — e não tinha como saber.

### A tela que ele apagaria amanhã

**Capacitações** — "zero qualificações, nenhum domínio próprio observável".
**Não apaguei.** É painel de cobertura de treinamento e alerta de validade, nascido do
diagnóstico de capacitação dos ASGs; está vazio porque **ninguém cadastrou
qualificação ainda**. Apagar seria confundir "sem uso ainda" com "sem necessidade" —
o mesmo erro que já corrigi hoje no "zero dia fechado" e nas "336 tarefas diárias".
Virou **ADR-013**, porque é a terceira vez.

### Uma redução que eu tentei e desfiz

Tirar **Categorias** e **Requisitos** do menu (existem só para preencher campos de
Tarefas). Implementei, testei o raciocínio e **revertei**: a app faz o escopo de papel
**pelo próprio menu** — não há sessão no cliente das páginas —, então sumir do menu
não os move para Tarefas, deixa-os alcançáveis **só por URL**, inclusive para o
administrador. Isso é regressão disfarçada de simplificação. Árvore voltou byte a byte.

### A medição que reenquadra a tarefa

**27 telas no total, mas o supervisor vê 19** — e o caminho diário são **3**: Central →
Rotina do dia → Acompanhamento. O próprio crítico disse que *"o número 27 isoladamente
não é o problema; a métrica é quantas escolhas ficam visíveis no caminho diário"*. Por
essa métrica o produto já está perto do alvo, e o excesso é **administrativo**.

### O que fica esperando decisão sua

As fusões de tela, porque cada uma junta coisas com propósitos diferentes e nenhuma é
questão de estado verificável: Acompanhamento absorver "Conferir ficha" e "Serviços
eventuais"; Qualificações (CRUD) absorver Capacitações (painel); "Tempos por pessoa"
virar seção do funcionário; **"Calendário acadêmico" + "Feriados e recessos" virarem um
calendário operacional** — esta última fundiria o que eu criei hoje, e é a que eu acho
mais defensável; e os painéis saírem da navegação do supervisor, que é remover acesso e
portanto decisão de produto.

### Arquivos

`DIARIO.md`. No vault: **ADR-013**.

---

## 2026-08-11 — O "zero" da Central passa a ter nome, e dia fechado não é erro

Tarefas #21 e #23 juntas: as duas dependiam da Central saber que o dia está fechado.

### O problema

"Nenhum bloco hoje" podia significar cinco coisas, e a Central mostrava todas
igual. Pior: no dia sem rota padrão ela mandava **"Gerar o dia"** — o supervisor
seguiria a sugestão e a geração recusaria. Um beco sem saída sugerido pela própria
tela.

### Os cinco estados agora

| Situação | O que a Central diz |
|---|---|
| sem rota padrão | *"Esta sede ainda não tem uma rota padrão"* · **Montar o primeiro dia** |
| com rota, dia não gerado | *"O dia ainda não foi montado"* · **Gerar o dia** |
| dia gerado | as duas somem; sobra o que realmente pende |
| **data fechada** | *"Hoje a sede não opera: {nome}"*, nível **ok**, **fila vazia** — não pede decisão |
| cadastro impede montar | inalterado (sem equipe / sem tarefa utilizável) |

**Dia fechado é estado resolvido, não exceção** — foi a crítica externa e ela está
certa. Na tela de Rotinas o feriado também deixou de sair em **vermelho**
(`nivel: "erro"` → `alerta`): o sistema fez o certo, não falhou.

Um caso que só apareceu ao escrever o teste: quando o feriado é cadastrado **depois**
de o dia ter sido gerado, a Central avisa que sobraram N blocos planejados e manda
revisar quem vai trabalhar. Nem o desenho nem a crítica previram isso.

### Outro bug de fuso, ainda vivo

`minutosAgora()` na Central usava `new Date().getHours()` — **a hora do servidor**.
Em UTC, três horas adiante: a Central considerava "já terminou" bloco que ainda não
aconteceu, e pedia confirmação de tarefa em andamento. Agora usa `agoraHHMM()`, no
fuso da operação. A crítica havia avisado: *"garantir que 'hoje' deriva da operação
em todos os pontos, não apenas na Central"* — e o ponto era a Central.

### Custo

Uma leitura de `feriados` por carga (coleção de ~20 linhas). E `getRotaPadrao` é
consultada **só no galho** em que o dia está vazio — que é exatamente onde ela decide
o que dizer.

### Verificado

Os cinco estados, um a um, com a rota real do Pré Sul: 62 blocos gerados, feriado
cadastrado por cima, fila esvaziando, e a API devolvendo `fechado` com o nome.
117 testes, `tsc` limpo, build limpo.

### Arquivos

`services/centralDiaService.ts`, `app/(app)/rotinas/page.tsx`

---

## 2026-08-11 — Fechar o dia por exceção: de 277 cliques para 1 + desvios

A 3ª rodada da crítica externa perguntava sobre camadas por dia da semana. O achado
foi outro, e é o mais grave do dia: **a hipótese central do produto era
aritmeticamente impossível.**

### O furo

A doutrina promete *"gerar e validar um dia comum em até 5 minutos"*. Confirmar o
realizado custava **uma ação por bloco**: o botão "Confirmar realizados" da agenda é
só um **link** para o Acompanhamento, e lá cada linha tem seu próprio
`confirmarConforme`. **Dionísio Torres tem 277 blocos** — a 1 segundo por clique, que
é irreal, são **4m37s** antes de ler qualquer coisa ou tratar exceção.

Ninguém tinha percebido porque **zero dias foram fechados** até hoje. E o tutorial
**anunciava isso como qualidade**: *"num dia de quarenta tarefas, trinta e cinco são
trinta e cinco cliques"*.

### A medição que mudou o desenho

Antes de construir, medi quantos itens exigem **EPI**: **58% no DT** (161 de 277),
**68% no Eusébio**, **53% no Benfica**. E o servidor **proíbe** o atalho de um toque
em tarefa com EPI (`EPI_EXIGE_CONFIRMACAO`) — declaração vazia tem custo jurídico.

Ou seja: um lote que simplesmente pulasse EPI resolveria menos da metade e deixaria
~161 **formulários** — pior que cliques. **O gargalo real era a declaração de EPI por
bloco**, não a confirmação por bloco. A crítica não tinha esse dado.

A saída tem precedente no próprio produto: a ficha **ORK3** já trocou N caixas por
EPI por **uma declaração nominal** por ficha. O caminho digital passa a fazer o
mesmo: **uma declaração que nomeia os EPIs**, cobrindo o dia.

### Como ficou

`POST /api/execucoes/confirmar-dia { sede, data, declarar_epi }` +
`confirmarDiaComoPlanejado`. Regras:

- confirma como planejado o que **já passou do horário** e não tem registro;
- **nunca sobrescreve** decisão anterior — bloco com registro é contado e deixado;
- tarefa com EPI **só** entra com a declaração, e aí `epis_confirmados` recebe os
  **nomes**; sem ela, fica de fora, contada e visível na tela;
- dois toques no botão, e o painel diz quantas ficariam de fora.

### Dois bugs meus que a verificação pegou

1. **Dia futuro sendo confirmado.** Eu escrevi `data >= hoje ? agoraHHMM() : "23:59"`,
   juntando "hoje" com "futuro": num dia futuro ele usava a hora de agora como limite e
   **confirmou 37 blocos que nunca aconteceram**. São três casos, não dois.
2. **Contas que não fechavam.** Registrar um desvio muda o `status` da rotina, e o meu
   `continue` por status vinha **antes** da contagem — o bloco era pulado sem entrar em
   nenhum contador, e a soma não batia com o total do dia.

E um detalhe de método: as três "falhas" de EPI na primeira rodada do teste eram de
**dados** (a planilha importada não traz requisito de EPI). Em vez de supor que o ramo
mais sensível funcionava, **construí o cenário** — criei o requisito e prendi a 3
tarefas. Sem isso, o caminho com implicação jurídica ficaria sem teste.

### Verificado (rota real do Pré Sul, 61 blocos)

Sem declaração: **57 confirmadas · 1 já registrada** (o desvio) **· 3 fora por EPI**,
e as somas fecham com o total. Com declaração: as 3 entram, `epis_declarados` traz
`Luvas nitrílicas`, e só esses 3 registros têm `epis_confirmados`. O desvio segue
`nao_realizada`. Rodar de novo: 0 confirmadas, 61 já registradas. Dia futuro: **0
confirmadas, 62 aguardando horário**. Painel conferido no navegador.

**Um dia de 61 blocos fechou em 2 chamadas** — um desvio e um fechamento.

117 testes (3 novos de `agoraHHMM`, que é hora **no fuso da operação** pelo mesmo
motivo de `hojeISO`), `tsc` limpo, build limpo. Discussão completa: **ADR-012**.

### Arquivos

`services/execucoesService.ts`, `app/api/execucoes/confirmar-dia/route.ts` (novo),
`app/(app)/acompanhamento/page.tsx`, `lib/dateUtils.ts`, `testes/datas.test.ts`

---

## 2026-08-11 — Facultativos entram: calendário 2026 fechado com 20 registros

Complemento da entrada abaixo. Por decisão do dono do produto, os **pontos
facultativos** também fecham o dia. A base de produção foi de 14 para **20**
registros em `feriados`.

| Registro | Datas |
|---|---|
| Carnaval | **16 a 17/02** — um registro de intervalo |
| Quarta-feira de Cinzas | 18/02 — **separada de propósito** |
| Corpus Christi | 04/06 |
| Dia do Servidor Público | 28/10 |
| Véspera de Natal | 24/12 |
| Véspera de Ano Novo | 31/12 |

**Por que a Cinzas ficou fora do intervalo do Carnaval:** ela costuma valer só até
as 14h, então é a mais provável de a operação querer reabrir. Separada, basta
desmarcar "ativo"; dentro do intervalo, exigiria mexer em datas.

Nenhuma das seis cai em fim de semana — todas são dias úteis, então todas mudam o
comportamento de verdade.

### Provado em produção, não só listado

`projetarDiaSombra` contra a base real (Dionísio Torres, rota de 277 itens):

| Data | Resultado |
|---|---|
| 07/09 Independência | `fechado=Independência` · materializaria **0** |
| **17/02** (2º dia do intervalo) | `fechado=Carnaval` · **0** — o intervalo funciona |
| 18/02 Cinzas | `fechado=Quarta-feira de Cinzas` · **0** |
| 08/09 dia comum | aberto · materializaria **277** |

Scripts temporários, idempotentes, apagados depois. Nenhuma mudança de código.

---

## 2026-08-11 — Os 14 feriados de 2026 cadastrados em produção

**Mudança de dados, não de código.** A base de produção passou de 0 para **14**
registros em `feriados`, todos com sede vazia (valem para as 18).

### O que entrou

Só o que é **feriado por lei**. Datas móveis calculadas, não recordadas: Páscoa
2026 em 05/04 pelo algoritmo gregoriano, e daí a Sexta-feira Santa (03/04).

| Âmbito | Datas |
|---|---|
| Nacionais | 01/01 · 03/04 (Sexta-feira Santa) · 21/04 · 01/05 · 07/09 · 12/10 · 02/11 · 15/11 · 20/11 (Consciência Negra, nacional desde a Lei 14.759/2023) · 25/12 |
| Ceará | 19/03 (São José) · 25/03 (Data Magna) |
| Fortaleza | 13/04 (aniversário) · 15/08 (N. Sra. da Assunção, padroeira) |

Dois caem em dia não útil e foram cadastrados de propósito: **15/11 é domingo** e
**15/08 é sábado** — e o sábado importa, porque quem tem escala `seg_sab` seria
programado nele.

### O que NÃO entrou, e por quê

Facultativos são **decisão da operação, não da lei**, e ASG frequentemente trabalha
justamente quando a escola está vazia (limpeza pesada). Ficaram de fora, para o dono
do produto decidir: Carnaval (16 e 17/02) e Cinzas (18/02), Corpus Christi (04/06),
Dia do Servidor Público (28/10), véspera de Natal (24/12) e de Ano Novo (31/12).

### Como foi feito

Script temporário chamando `createFeriado` — o serviço, não o banco direto, para
passar pela validação e pela auditoria (`historico`), com autor `ia02@px.com.br`.
**Idempotente**: rodei duas vezes e a segunda passada não criou nada ("já existia",
total segue 14). Script apagado depois.

---

## 2026-08-11 — Feriados e recessos: o dia fechado passa a existir

Última da fila aberta pelo ADR-009. Tabela `feriados` + tela em **Estrutura ›
Feriados e recessos** (admin).

### O que resolve

Não existia como dizer "a sede não opera neste dia". Consequências: gerar um 7 de
setembro por engano produzia um dia cheio que ninguém ia trabalhar, e um dia fechado
ficava **indistinguível** de um dia que ninguém planejou.

Agora `feriadoDoDia` é consultada pela geração **e** pela geração sombra — as duas
pela mesma função — e o "Gerar o dia" **recusa**, dizendo o nome:
*"Nada foi gerado: Independência — esta data está cadastrada como dia sem operação."*
Recusar em vez de gerar zero em silêncio é o ponto: a pessoa fica sabendo que o
sistema sabe.

### Decisões de escopo

- **Um registro cobre um intervalo.** Recesso de julho é uma linha, não quinze.
- **Sede vazia = todas**, e é a primeira opção do formulário. As 18 sedes são em
  Fortaleza, então feriado nacional, estadual e municipal se cadastra **uma vez**.
  Sede preenchida serve para o que fecha só uma unidade — dedetização, obra.
- **Escopo raso de propósito: existe ou não existe operação.** A crítica externa
  sugeriu quatro estados (aberta/fechada/reduzida/especial) e camadas
  país→estado→município. Fica em dois estados e uma tabela porque **nada leria** os
  outros hoje: equipe reduzida já se resolve na escala e nas ausências. Com a
  geração manual (ADR-011), esta tarefa virou melhoria — e melhoria não paga
  hierarquia de quatro níveis.

### Verificado (rota real do Pré Sul, memória)

7 de setembro cadastrado → geração recusa com o nome, **0 blocos criados**, dia
continua vazio de verdade, e a sombra também marca `fechado`. Dia seguinte gera
normal (62). Feriado de **uma** sede não fecha a outra. Recesso de 05 a 09/10 fecha
os três dias testados e libera 12/10. Intervalo invertido recusado com 422. A
listagem por sede inclui os globais e não mostra o da outra sede. Tela conferida no
navegador: intervalo numa linha, "todas as sedes" vs. sede, selo de situação.

114 testes (6 novos de `feriadoDoDia`), `tsc` limpo, build limpo.

### Arquivos

`types/Feriado.ts` (novo), `types/index.ts`, `lib/schema.ts`, `lib/memoryStore.ts`,
`lib/calculations.ts`, `services/feriadosService.ts` (novo),
`app/api/feriados/route.ts` + `[id]/route.ts` (novos),
`app/(app)/feriados/page.tsx` (novo), `components/AppShell.tsx`,
`services/modelosService.ts`, `app/(app)/rotinas/page.tsx`, `testes/datas.test.ts`,
`docs/02-modelo-de-dados.md`

---

## 2026-08-11 — Identidade do bloco pelo item da rota (e o dublê que mentia)

Conserto do defeito do fluxo **manual**: ajustar um horário na rota padrão e clicar
"Gerar o dia" de novo deixava o bloco antigo no dia e criava outro ao lado.

### Como ficou

O bloco passa a guardar **de onde veio**: `origem_item_id` (o item da rota) e
`origem_inicio` (o que a rota dizia quando ele foi materializado). O id do doc virou
`ri_<data>_<item>`, que **não muda quando o horário muda**.

Com isso a geração ganhou um terceiro resultado, além de criar e pular:
**atualizar**. Regra, na ordem:

| Situação | O que a geração faz |
|---|---|
| bloco do item existe e a rota mudou de horário/duração | **alinha** o bloco |
| bloco existe e ainda está onde a rota o pôs | não faz nada |
| bloco foi **movido à mão** (`inicio ≠ origem_inicio`) | **não** sobrescreve — a mão humana vence |
| bloco já saiu do planejado (realizado/cancelado) | não toca |
| não existe bloco do item, mas há bloco na mesma pessoa+tarefa+hora | não duplica |
| nada disso | cria |

A sombra passou a prever isso (`atualizaria`, com a linha `ALINHARIA … bloco 11:25 →
rota 07:00`), e **o que vai ser alinhado saiu da conta de divergência** — estava
sendo contado duas vezes, como "vai alinhar" **e** como "só na rota".

### O furo que apareceu no meio: id de item aleatório

A única forma de mudar a rota hoje é **re-salvá-la** de um dia montado, e o
`salvarModelo` criava itens com `novoId()`. Ou seja: todo re-salvamento quebrava
todos os vínculos e o conserto nunca dispararia. O id do item passou a ser estável —
`mi_<camada>_<funcionário>_<tarefa>_<ocorrência>` —, **sem o horário**, que é o que
muda. E o `salvarModelo` passou a apagar só os **órfãos**: com id estável, a maioria
dos "antigos" tem o mesmo id dos novos, e apagar a lista cegamente deletaria o que
acabou de ser gravado.

### O bug de verdade: o modo memória era mais gentil que a produção

Ao verificar, a rota virou **126 itens** em vez de 63. A causa não estava no meu
código: **`criar` no modo memória fazia `push` puro**, enquanto o Firestore faz
`doc(id).set()` — **sobrescreve**. As duas fontes discordavam da mesma chamada.

Isso é pior que o sintoma. Torna inútil qualquer verificação de idempotência feita só
em memória — **inclusive a garantia "dois cliques simultâneos gravam o mesmo doc",
que está documentada como verificada em 25/06 e nunca foi exercida de verdade**: o
teste passava pela checagem de duplicata, não pelo id. Corrigido: `criar` em memória
grava por id, substituindo. Três casos novos em `testes/datasource-memoria.test.ts`
travam o contrato, incluindo a corrida.

### Verificado com a rota real do Pré Sul

61 blocos gerados, todos com proveniência e id `ri_…`; movi o café de 11:25 para
07:00 na rota, re-salvei (63 itens, ids estáveis); a sombra previu
`atualizaria: 1, materializaria: 0` com divergência **zerada**; gerar de novo deu
**0 criadas, 1 alinhada, 61 → 61 blocos**, o bloco no horário novo e nada no antigo.
Depois movi um bloco à mão: a rota **não** desfez (`atualizadas: 0`) e a tela
explicou — *"foi movido à mão no dia — a rota não sobrescreve"*.

108 testes (6 de identidade/reconciliação + 3 do contrato do DataSource), `tsc`
limpo, build limpo.

### O que NÃO foi feito, de propósito

A geração nunca **apaga**: item removido da rota deixa o bloco no dia. E
`aplicarModelo`/`duplicarDia`/importação seguem com o id antigo
(`m_data_func_tarefa_hora`) — a mudança ficou no caminho da rota padrão, que é o do
defeito relatado.

### Arquivos

`types/RotinaPlanejada.ts`, `lib/schema.ts`, `lib/projecaoDia.ts`,
`lib/memoryStore.ts`, `services/rotinasService.ts`, `services/modelosService.ts`,
`testes/projecao.test.ts`, `testes/datasource-memoria.test.ts`,
`docs/02-modelo-de-dados.md`

---

## 2026-08-11 — A geração do dia fica manual. Decidido, não postergado

**Nenhuma mudança de código** — e é justamente o ponto: nada havia sido construído
para a automação, então não há nada a remover.

O dono do produto respondeu a pergunta que a crítica externa deixou em aberto
(*"qual problema operacional a automação resolve?"*): **deixa manual.** O supervisor
clica em "Gerar o dia" e cuida das exceções. Não é "ainda não" — é a resposta.
Registrado como **ADR-011** no vault.

O argumento que decide: "Gerar o dia" já é **um clique**. A automação eliminaria
**3 cliques por dia** (as 3 sedes com rota padrão) e traria calendário operacional,
reconciliação, máquina de estados do dia, monitoramento e recuperação de falha
parcial. Quatro subsistemas por três cliques.

### A fila encolheu, e vale saber por quê

Boa parte dela existia para **proteger a automação**, não a operação:

- **Automação por sede elegível** — encerrada. O portão de comissionamento em dois
  estágios sai de pauta junto.
- **Semântica do dia criado sem ação humana** — encerrada por o caso deixar de
  existir. Sem cron, todo dia gerado tem autor no histórico. Era a melhor pergunta da
  crítica, e vai embora com o que a motivava.
- **Identidade do bloco por item da rota** — **continua, e agora por mérito próprio**:
  é defeito do fluxo *manual*. Ajustar um horário na rota e gerar de novo deixa o
  bloco antigo e cria o novo ao lado; a coordenadora vê a tarefa duplicada e não
  entende por quê.
- **Feriado** — cai de pré-requisito para melhoria. O risco que dava urgência era o
  cron gerando sozinho num 7 de setembro. Manualmente, ninguém clica.
- **Geração sombra** — muda de propósito, não de valor: deixa de ser instrumento de
  comissionamento e passa a ser diagnóstico ("a rota padrão ainda descreve o dia que
  a coordenadora monta?"). Sem necessidade de cron nem de série persistida.

### O que sobrevive da crítica externa mesmo sem automação

Escritas em `Promise.all` **não são atômicas** — registro de execução e retomada
idempotente seguem desejáveis para a geração manual também. E a **cegueira comum** de
sombra e geração compartilharem a mesma função continua valendo: a sombra valida o
algoritmo, não a regra.

### Arquivos

`DIARIO.md`. No vault: `Referência/Decisões (ADR).md` (**ADR-011**).

---

## 2026-08-11 — Camada diz se acrescenta ou substitui o dia (e a 2ª rodada da crítica)

Segunda consulta ao crítico externo (Codex `gpt-5.6-sol`, `xhigh`). Ele **retirou o
argumento central da primeira rodada** — *"retiro 'a saída nunca funcionou'; o
produto saiu de adoção aparentemente quebrada para implantação controlada ainda não
validada"* — mantendo a decisão de não automatizar. E achou uma **bomba real** no que
eu tinha entregado horas antes.

### A bomba, e o conserto

Duas camadas com a mesma tarefa em horários diferentes podiam significar três coisas:
"mudou de horário na segunda", "acontece duas vezes na segunda" ou "cadastrei sem
perceber". A minha união silenciosa escolhia sempre a terceira leitura — **somar**. O
caminho natural para o erro era salvar o **dia inteiro** da segunda como camada, em
vez de só os extras: a segunda receberia tudo duas vezes, e onde o horário diferisse
duplicaria de verdade.

Agora a intenção é **declarada** (`modelos_rotina.substitui`): ao escolher dias, o
formulário exige dizer se a camada **acrescenta** ao dia ou **substitui** o dia —
**sem opção pré-marcada**, porque o padrão silencioso era o fail-open que ele
apontou. Resolução: se há camada que substitui valendo na data, só ela monta (as
outras saem com o motivo novo `substituido_por_camada`); senão, união das que
acrescentam.

Travas no serviço, com mensagem em português: substituir **exige** dizer os dias, e
**duas camadas não podem substituir o mesmo dia** (o erro nomeia a conflitante).

**Limite conhecido e deliberado:** marcar `substitui` **não remove** blocos de um dia
já gerado — a geração só acrescenta. Isso é reconciliação, e vai junto com a máquina
de estados do dia.

### Ele contestou os meus números — e me obrigou a provar o denominador

*"63+2 deveria dar 65 na segunda e 63 na terça; você mediu 64 e 62."* Medido:

| Dia | Itens | Materializa | Por quê |
|---|---|---|---|
| seg 17/08 | 65 | 64 | −1 tarefa "escala de terça" |
| ter 18/08 | 65 | 62 | −1 "escala de segunda" −2 camada da segunda |
| qua 19/08 | 65 | 61 | −2 as duas semanais −2 camada |

A rota tem **duas** tarefas semanais, então **uma sempre cai**. Os números estavam
certos e `materializaria + descartes = itens` fecha nos três dias — mas **o meu
relato omitia o denominador**, e ele estava certo em não aceitar a verificação como
fechada. Segunda vez hoje que falho no relato, não no código.

### O que ele concedeu, e o que sobrou

Concedeu as três recusas que eu havia feito com evidência. Mas trocou uma por um
risco válido e **aberto**: `Promise.all` **não é atômico** — falha no meio deixa parte
dos blocos criada e o log divergindo do dado. Falta registro de execução (esperado ×
gravado) e retomada idempotente.

E aceitei uma crítica ao que eu tinha apresentado como a melhor decisão do dia:
compartilhar a mesma função entre sombra e geração elimina divergência, mas cria
**cegueira comum** — a sombra mede "o que este algoritmo faria", não "se a regra está
certa".

### A pergunta que fica para o dono do produto

*"Qual problema operacional a automação resolve? Hoje 'Gerar o dia' já é um clique."*
São **3 cliques/dia** hoje, contra quatro subsistemas novos. Se o valor é "o dia
pronto antes do turno começar" ou "impedir esquecimento", precisa ser dito e medido.
Registrado no ADR-009 como decisão pendente do produto.

### Verificado

Rota real do Pré Sul, em dia **ainda não gerado** (nos já gerados tudo cai em
`ja_no_dia`, checado primeiro e corretamente — as 3 "falhas" da primeira tentativa
eram do meu roteiro): 67 itens → materializa 2, `substituido_por_camada` 65,
descartes fechando com o total; terça intacta (62); as duas travas recusando com 422.
100 testes (3 novos de substituição), `tsc` limpo, build limpo.

### Arquivos

`types/ModeloRotina.ts`, `lib/schema.ts`, `lib/projecaoDia.ts`,
`services/modelosService.ts`, `app/api/modelos/route.ts`,
`components/agenda/ModalPlanejamento.tsx`, `testes/projecao.test.ts`,
`docs/02-modelo-de-dados.md`. No vault: ADR-009 (rodada 2) e **ADR-010**.

---

## 2026-08-11 — "Hoje" passa a ser o dia de Fortaleza, não o do servidor

Bug achado ao responder uma pergunta simples do dono do produto ("o sistema sabe
que hoje é terça?"). O dia da **semana** estava certo; **qual data é hoje**, não.

### O furo

`hojeISO()` usava o fuso de quem executa (`new Date().getDate()`). No navegador
dava certo **por coincidência** — a coordenadora está em Fortaleza. No servidor da
Vercel, que roda em **UTC**, das **21h às 23h59** o "hoje" já era o dia seguinte.

Quem sofria: a **Central do dia**. Ela calcula a data no servidor
(`centralDiaService.ts:163`) e busca rotinas, execuções e ausências dela. Às 21h15
mostraria o dia de amanhã — vazio, sem nada para confirmar. E não é hipótese: a
rota do Pré Sul tem blocos às **20:30 e 21:00**, exatamente o turno que fecharia o
dia. O outro uso servidor-side (janela padrão do histórico) só deslocava 3h.

### O conserto

`FUSO_OPERACAO = "America/Fortaleza"` e `hojeISO()` calculando por
`Intl.DateTimeFormat.formatToParts` nesse fuso. Ganho lateral: cliente e servidor
passam a concordar **sempre**, em vez de concordarem enquanto o navegador estiver
no Brasil. É código, não configuração da Vercel — então vale em qualquer deploy.

### O teste foi validado contra o código antigo

8 casos novos em `testes/datas.test.ts`, com o relógio fixado em UTC (é assim que o
servidor vê o mundo): 20:30, 22:30, 23:59 e 00:00 de Fortaleza. **Revertendo
`hojeISO` para a versão antiga, 4 deles falham** com
`expected '2026-08-12' to be '2026-08-11'` — o bug reproduzido. Sem essa
conferência, seria teste que passa em tudo e não prova nada.

Um caso registra o caso simétrico que ainda está por vir: um cron às **02:00 UTC**
geraria o dia de **ontem**. Fica travado antes de a tarefa #18 existir.

### Arquivos

`lib/dateUtils.ts`, `testes/datas.test.ts`

---

## 2026-08-11 — Rota padrão em camadas: a de todo dia + a de cada dia da semana

Pedido do dono do produto, atendido — e **eu tinha rejeitado pelo argumento
errado**. Aleguei que várias rotas fariam "a operação crescer", mas cadastrar rota
é **implantação**, e a doutrina diz que implantação *"acontece uma vez, pode ser
pesada"*. O que não podia engordar era o ato diário, e ele continua sendo um
clique. O pedido passava no portão; a minha objeção não.

### O desenho

A recorrência mora no **item da rota** (`modelos_rotina.dias_semana`, CSV numérico,
vazio = todo dia), não no modelo nem na tarefa. Consequências:

- A **rota padrão da sede é a união** dos itens marcados como padrão. A sede tem a
  camada de todo dia, mais a camada da segunda, mais a do sábado. O "Gerar o dia"
  monta o que vale na data.
- Camadas **se somam**, não se substituem. Foi preciso **remover o "desmarcar as
  demais"** do `salvarModelo`: era ele que fazia salvar a camada da terça apagar a
  da segunda em silêncio.
- Atende os dois usos sem escolher um: camadas que compõem, ou uma rota inteira por
  dia da semana (basta salvar cada dia com o seu).

**Por que no item e não na tarefa:** o `dias_semana` da *tarefa* se aplica a toda
ocorrência dela na rota. Com ele não dá para dizer "Maria na segunda, João na
quarta" (os dois itens sobreviveriam nos dois dias) nem "mesma tarefa, outro
horário no sábado". No item, dá. Foi a crítica externa que apontou o nível certo.

### O que a pessoa vê

No modal de modelos, marcar "rota padrão" revela um seletor de dias com o **mesmo
visual do seletor de período** que já existia ali. Nenhum dia marcado = todo dia,
dito na tela. O catálogo passa a mostrar os dias de cada camada
(`Extra da segunda (2 tarefas · seg)`), e o "Gerar o dia" explica o descarte:
*"a rota 'Extra da segunda' não vale hoje (seg)"* — motivo novo
`item_de_outro_dia`, separado do descarte por tarefa semanal, porque o texto que a
pessoa lê é diferente.

Uma frase entrou no passo "Ensinar esta rota" do tutorial; **nenhum passo novo**.

### Medido em produção, e é o que motivou o desenho

As 336 tarefas das 3 sedes com rota padrão são **todas `frequência: diária`** —
nenhuma semanal, nenhuma com dias. O mecanismo que já existia (dias na tarefa)
está 100% sem uso, e por isso a variação por dia da semana não estava no dado. Isso
não era falta de rota por dia; era falta de dizer ao sistema o que não é diário.

### Verificado com a rota real do Pré Sul

- duas camadas coexistem: `Rota padrão[todo dia]:63` + `Extra da segunda[seg]:2`;
- salvar a segunda **não** desmarcou a primeira;
- **segunda-feira**: 64 materializadas (62 da diária + 2 da segunda);
- **terça-feira**: 62, com os 2 itens da segunda descartados e explicados na tela;
- a diferença entre os dias é exatamente a camada extra;
- rota antiga (sem dias) segue valendo todo dia.

89 testes (4 novos de camadas e precedência), `tsc` limpo, build limpo,
`conferir-trilha` nas 11 etapas.

### Arquivos

`types/ModeloRotina.ts`, `lib/schema.ts`, `lib/projecaoDia.ts`,
`services/modelosService.ts`, `app/api/modelos/route.ts`,
`components/agenda/ModalPlanejamento.tsx`, `lib/tutorial/trilha.ts`,
`testes/projecao.test.ts`, `docs/02-modelo-de-dados.md`

---

## 2026-08-11 — Geração sombra: medir a rota sem escrever bloco

Primeiro item da ordem acordada no ADR-009. **Nada muda para o supervisor**: não
há tela, botão nem menu novo.

### O que é

`GET /api/sombra?data=AAAA-MM-DD[&sede_id=…]` (admin, sem página) calcula o que a
geração automática produziria e confronta com o dia que existe de verdade — **sem
criar rotina nenhuma**. Serve para responder com número, ao longo das primeiras
semanas de operação real, se a rota padrão sobrevive ao contato com o dia. Sem
esse dado, ligar um cron para escrever o dia é aposta.

Devolve por sede: itens na rota, blocos no dia, quantos materializaria, quantos
já concordam, os descartes por motivo, e a divergência separada em três —
**movidos** (mesma pessoa+tarefa em outro horário), **só na rota** e **só no
dia** (acréscimo manual) — mais uma amostra em português.

### A decisão de desenho que importa

A geração real fazia três coisas juntas: buscar, decidir e gravar. O **decidir**
saiu para `lib/projecaoDia.ts` como função pura, e agora a geração de verdade e a
sombra usam **a mesma**. Se a sombra reimplementasse as regras de descarte, as
duas divergiriam em silêncio e o relatório passaria a mentir com aparência de
medição. `gerarDiaDaRotaPadrao` ficou com o que é dela: montar o documento e
gravar em lote.

### Dois erros meus, achados pela verificação com dados reais

1. **A comparação somava descarte legítimo à divergência.** Eu confrontava a rota
   **inteira** com o dia, então as tarefas semanais "escala de segunda" e "escala
   de terça" apareciam como *falta* numa quarta-feira: o relatório acusaria
   divergência num dia perfeito. Corrigido — compara só o que a rota prevê para
   **aquela** data (o que criaria + o que já está lá).
2. **Meus testes estavam errados duas vezes, não o código.** `dias_semana` é CSV
   **numérico** (`"1,3,5"`), não `"seg,qua,sex"` — escrever nome faz o parse
   devolver `[]` e a tarefa passa a valer todo dia. E a escala padrão do fixture é
   `seg_sex`, então no sábado a pessoa não trabalha e o motivo relatado é a folga,
   não o dia da semana.

### Verificado com a rota real do Pré Sul, não com o seed

O seed de demonstração tem agenda cheia — três intervalos por pessoa e tarefas
longas —, e o validador recusa qualquer movimentação (corretamente). Com a
planilha do Pré Sul importada (5 pessoas, 45 locais, 63 tarefas) o caso principal
saiu de ponta a ponta:

- geração previu 61 e gerou 61, pulando as 2 tarefas de outro dia da semana;
- segunda passada: 0 criadas, 63 puladas (idempotente);
- depois de gerar, divergência zero e 61 preservados;
- bloco movido → `movidos: 1`, e a amostra saiu como
  `MOVIDO CRISTINA SOUSA / Ferver água para o café: rota 11:25 → dia 07:00`;
- e nesse estado `materializaria: 1` — **a prova medida da tarefa #16**: a geração
  recriaria o bloco das 11:25 ao lado do das 07:00, porque a chave inclui o
  horário;
- bloco apagado → aparece em `só na rota`;
- rodar a sombra não alterou nenhum bloco do dia intocado.

85 testes (14 novos em `testes/projecao.test.ts`), `tsc` limpo, build limpo.

### Arquivos

`lib/projecaoDia.ts` (novo), `services/modelosService.ts`,
`app/api/sombra/route.ts` (novo), `testes/projecao.test.ts` (novo)

---

## 2026-08-11 — Correção: o "zero fechado" era operação que não começou

Correção da entrada abaixo, no mesmo dia, porque ela virou registro errado no
repo e no vault.

**O fato que faltava:** as coordenadoras **começam a construir as rotinas em
11/08**. Os 1.862 blocos em 9 dias esparsos eram montagem e teste do dono do
produto, não uso operacional.

**O que isso derruba:** o argumento central da decisão — meu e da crítica externa
— era *"automatizar aumenta a entrada de um processo cuja saída nunca
funcionou"*. Zero execuções confirmadas não indicava saída quebrada; indicava que
a operação não havia começado. O número estava certo; a **inferência** sobre ele,
errada.

**O que se mantém, e por outro motivo:** não construir a automação agora. Não por
dúvida de adoção, mas porque os **pré-requisitos valem independente dela** —
feriado (hoje "Gerar o dia" num feriado monta um dia cheio), identidade do bloco
por item da rota (mudar horário duplica em vez de reconciliar) e a semântica do
dia criado sem ação humana. E porque em duas semanas de operação real existirá o
dado que hoje não existe.

**O prazo que eu dei estava errado.** Eu disse "meses, não semanas", porque o
portão de 10 dias fechados parecia intransponível para quem fechou zero. Com a
operação começando hoje, são ~2 semanas — e os pré-requisitos levam
aproximadamente o mesmo tempo, então eles deixam de ser atraso e passam a ser
trabalho em paralelo.

**Lição de método:** "zero saída" pode significar processo quebrado **ou**
processo que não começou, e a diferença não está no banco — está na pergunta ao
usuário. Eu medi 12 coleções e não perguntei. Corrigido no ADR-009 e no devlog.

### Arquivos

`DIARIO.md`. No vault: `Referência/Decisões (ADR).md` (ADR-009) e
`Projetos/Orkestria — Devlog.md`.

---

## 2026-08-11 — Decisão: a geração automática do dia espera o ciclo fechar

**Nenhuma mudança de código.** É registro de decisão, porque ela contraria um
pedido do dono do produto e alguém vai querer reabrir.

### O pedido e por que ele fazia sentido

Cadastrar rotas padrão por dia da semana (seg…sáb) e o cron gerar o dia sozinho,
sobrando ao supervisor só registrar falta. A doutrina até favorece: ela diz que o
"Gerar o dia" nasceu para se aposentar, e automatizar remove operação em vez de
adicionar.

### O que a medição de produção mostrou

Contado em 11/08 (agregação `count()`, leitura barata): 18 sedes, **3** com rota
padrão, 336 tarefas, 35 funcionários, 1.862 blocos planejados em **9 dias
esparsos** (o último em 04/08), e **zero** registros em `execucoes_realizadas` —
**nenhum dia foi fechado**. Zero ausências. As 3 sedes sem rota padrão são
esperadas (fase de teste); o que não é esperado é que as sedes que **planejaram**
nunca fecharam.

Automatizar aqui aumentaria a **entrada** de um processo cuja **saída nunca
funcionou** — converteria baixa adoção em milhares de registros com aparência de
operação. Decisão: não construir a automação agora. Registrado como
**ADR-009** no vault.

### Três erros meus, derrubados pela crítica externa

Consultei o Codex (`gpt-5.6-sol`, esforço `xhigh`) com um briefing que incluía a
doutrina, o estado medido e o pedido explícito de contestação. Três coisas que eu
havia afirmado nesta mesma sessão caíram:

1. **"A idempotência protege a regeração."** Não protege. O
   `idMaterializacao` (`m_data_func_tarefa_inicio`) só evita gravar o **mesmo**
   bloco duas vezes. Se a rota mudar 08:00 → 09:00, o bloco das 08:00 **fica** e o
   das 09:00 nasce ao lado. A identidade que reconcilia é `data|id_do_item_da_rota`.
2. **"Ter rota padrão já é o interruptor da automação"** — proposta minha, de
   minutos antes. É quebra semântica: hoje `padrao` significa "fonte do clique
   manual", não "autorização para o sistema escrever todo dia".
3. **O campo "vale nos dias"** que eu propus tem furo de seleção: uma rota "todos
   os dias" e outra "sábado" são **ambas** válidas no sábado. Falta a invariante
   *exatamente um perfil resolvido por sede/data*.

E o custo que eu estimei estava errado: usei ~40 itens por rota (peguei do texto
do tutorial); a média medida é **143**. Nas 18 sedes seriam ~5.160 escritas/dia
com o log de histórico — 26% da franquia gratuita, não os ~1.400 que eu disse.

### Duas críticas dele que NÃO se aplicam

Verificadas contra o código, e registradas para ninguém "consertar" o que não está
quebrado:

- **Limite de 500 do `WriteBatch`**: não usamos batch. `emLotes` faz `Promise.all`
  em fatias de 25, com escritas individuais.
- **"A mesma tarefa varia entre sedes"**: impossível no nosso modelo — tarefa
  pertence a um local, e o local a uma sede (hierarquia obrigatória). Sobra a
  versão estreita, válida: `dias_semana` na tarefa não expressa "mesma tarefa,
  outro horário no sábado".

Uma terceira crítica — "confirmar realizado por bloco é o maior buraco" — nasceu de
**omissão do meu briefing**: o mecanismo existe (um clique na linha para o que
correu como planejado, formulário só no desvio). O buraco é de uso, não de
mecanismo.

### Ordem acordada

1. Descobrir **por que nenhum dia foi fechado** — sem código, perguntando às
   coordenadoras. Vale mais que tirar o clique de gerar.
2. **Geração sombra**: calcular o que o cron geraria e comparar com o planejado à
   mão, sem escrever bloco nenhum.
3. **Calendário operacional** em camadas (Brasil → Ceará → Fortaleza → exceção da
   sede). Já é necessário hoje: clicar "Gerar o dia" num feriado monta um dia cheio.
4. **Identidade por item da rota** — pré-requisito de qualquer regeração.
5. **Definir o que é um dia criado sem ação humana** (rascunho? aprovado?): se
   contar como "planejado", contamina ocupação e ociosidade com dias que ninguém viu.
6. Só então a automação, por sede elegível.

### Arquivos

`DIARIO.md`. No vault: `Referência/Decisões (ADR).md` (ADR-009) e
`Projetos/Orkestria — Devlog.md` (🔁 Materialização + pendências).

---

## 2026-08-11 — Tutorial ensina a tarefa de espera (e uma entra, uma sai)

### Por que só uma das cinco mudanças da planilha virou passo

Das cinco melhorias que a planilha do Pré Sul gerou, **só a tarefa de espera**
entrou no tutorial. O critério foi: ela é a única que **bloqueia**. Quem não
souber do campo tenta reproduzir o `06:00 faz o café` + `06:00 limpa a sala ADM`
da própria planilha, leva **422** e conclui que o sistema não aceita a realidade
da operação — o pior primeiro contato possível, porque a solução existe e a
pessoa não a encontra.

As outras quatro ficaram de fora de propósito:

- **m²/hora** é coluna calculada numa tela que ele já abre; nenhuma decisão nova.
- **Intensidade em escala nomeada** tem padrão seguro ("Herdar do tipo do
  local"). Campo com padrão bom não precisa de tutorial — se precisasse, o padrão
  estaria errado.
- **A conta ao vivo** (`20 min × 3 unidades = 1h`) foi feita para *substituir*
  explicação; explicá-la seria admitir que não funcionou.
- **Sede não nascer em "Geral"** é tela de administrador; a trilha do supervisor
  nem passa por lá.

### A troca, para a etapa não engordar

Doutrina: nada novo entra sem algo sair. A etapa "Cadastrar as tarefas"
continua com **5 passos** — o passo de abertura (só leitura, balão centralizado)
foi fundido no "Cadastre uma tarefa", que já era um clique obrigatório. Um
"Entendi" a menos, mesmo conteúdo.

**Correção da minha própria proposta**: eu tinha sugerido fundir o *último*
passo ("Salve"). Estava errado — é ele que carrega o clique em `crud-salvar` que
**conclui a etapa**; fundi-lo deixaria a etapa sem fim. A fusão certa era a outra
ponta.

### Verificado na tela (build de produção, `DATA_SOURCE=memory`)

Percorrida a etapa inteira: `Agora o que se faz em cada lugar` (avança por
clique no destaque, não por "Entendi") → `Aqui está a diferença para a planilha`
→ `E com que frequência ela acontece` → **`A tarefa que ocupa o relógio, não a
pessoa`** → `Salve`. O alvo `campo-espera` existe e está visível, e **nenhum
alarme de "tutorial desatualizado"** dispara. `scripts/conferir-trilha.mjs`
passa nas 11 etapas — e ele confere `campo-*` pela chave real no formulário da
tela, não por string solta.

Não consegui tirar print: o painel do navegador não estava compondo quadros
nesta sessão. A confirmação acima é por leitura do DOM, não visual.

### Arquivos

`lib/tutorial/trilha.ts`

---

## 2026-08-10 — Login com Google consertado: firebase-admin volta para o 13

### A causa real

O upgrade `firebase-admin 13.10 → 14.2` (commit `ae7af71`, feito para zerar a
auditoria) trouxe `jwks-rsa@4` → **`jose@6`, que é ESM puro** — `"type":
"module"`, um único `default` no `exports`, nenhuma build CommonJS. O `jwks-rsa`
é CommonJS e faz `require('jose')`, então só funciona pelo `require(esm)` do
Node. Na função serverless da Vercel esse caminho falha com `ERR_REQUIRE_ESM`
**mesmo rodando Node v24.18**, que suporta `require(esm)` — algo no
empacotamento/runtime de lá não tem isso habilitado, e não é coisa que se
controle por código.

O conserto é voltar ao **13.10**, que traz `jose@4.15.9` com
`require → dist/node/cjs/index.js`. A fronteira CJS→ESM deixa de existir. Medido:
**`npm audit` continua em 0** — a auditoria zerada e o Google funcionando não
estavam em conflito de verdade. Ficou registrado no `CLAUDE.md` para ninguém
repetir o upgrade às cegas.

### Duas hipóteses minhas que estavam erradas

1. **"É a versão de Node da função."** Eu tinha declarado `engines: >=22.12` e
   mandado trocar a versão no painel da Vercel. Errado: o `process.version` no
   próprio 503 mostrou **Node v24.18.0**, que já suporta `require(esm)`. O
   `engines` foi removido — declarar exigência que não existe é pior que não
   declarar nada.
2. **"É o rastreio de arquivos / import dinâmico."** Também não: o build de
   produção **local** (Node 24, mesmo `next build`) carrega o módulo e responde
   401 normalmente. Só a Vercel falha.

Nenhuma das duas teria caído sem instrumentar. O que fechou o caso foi imprimir
`process.version` e o nome do módulo na mensagem de erro — dois dados, uma linha
cada, depois de horas de dedução em cima de um 401 que mentia.

### Verificado antes de subir

`npx tsc --noEmit` limpo · 71 testes · `next build` limpo · `npm audit` 0 ·
build de produção local: rota do Google devolve 401 com `auth/argument-error`
(módulo carregou) e o login por senha devolve 401 contra o Firestore real (banco
de pé).

### Arquivos

`package.json`, `package-lock.json`, `CLAUDE.md`

---

## 2026-08-10 — Login com Google: a causa era a versão de Node da função

### A causa raiz, em texto

Com o 503 informativo no ar, a produção respondeu:

```
ERR_REQUIRE_ESM — require() of ES Module /var/task/node_modules/jose/dist/webapi/index.js
from /var/task/node_modules/jwks-rsa/src/utils.js not supported
```

O `jwks-rsa` é CommonJS e faz `require('jose')`; o `jose` v6 é **ESM puro**.
`require()` de ESM só existe a partir do **Node 22.12** — daí o
`engines: node >= 22` do `firebase-admin@14`. A função na Vercel roda Node mais
antigo, então `firebase-admin/auth` não carrega. Nada a ver com token, com as
rules do Firestore ou com o cadastro de usuários; a cadeia só é usada pelo login
com Google, que é justamente a única coisa que estava quebrada.

### O conserto

É de **configuração, não de código**: Vercel › Settings › General › **Node.js
Version → 22.x** (ou 24.x), e redeploy — a versão só muda no deploy seguinte.
O `engines` do `package.json` passou de `">=22"` para **`">=22.12"`**, que é o
limiar verdadeiro (`require(esm)`), não um arredondamento.

Alternativas descartadas: escrever a verificação de RS256 à mão com
`node:crypto` (código de segurança próprio para não subir uma versão de Node —
troca ruim) e tirar `firebase-admin` de `serverExternalPackages` para o webpack
empacotar o `jose` (o externo foi posto ali de propósito, contra este mesmo
`ERR_REQUIRE_ESM`; mexer trocaria um problema conhecido por um desconhecido).

### O que este episódio ensinou sobre diagnóstico

O bug era de uma linha de configuração. O que custou tempo foi um `try` grande
demais: ele cobria o import do módulo **e** a verificação do token, então um
defeito de infraestrutura saía com a cara de credencial errada — e eu cheguei a
usar o 401 como *prova* de que o módulo carregava, o que era ao contrário. Não
foi falta de teste: nenhum teste de função pura pega isso. Foi falta de fazer o
erro **chegar até quem pode consertar**.

### Arquivos

`package.json`, `DIARIO.md`

---

## 2026-08-10 — Login com Google: a causa é o módulo que não carrega na Vercel

Continuação direta da entrada abaixo, que subiu e mudou o sintoma.

### O que o deploy anterior revelou

Com as classes de falha separadas, a produção passou a responder **500 com corpo
vazio** em `/api/auth/google`. O resto do deploy estava intacto na mesma medição:
`/login` 200, `/api/auth/login` 400 e 401 (Firestore respondendo), `/api/rotinas`
401. Ou seja: **o handler não chega a rodar** — `firebase-admin/auth` não carrega
na função serverless. Era isso que o catch antigo vestia de "token inválido".

### E por que o import estático foi um passo atrás

Ele estava certo sobre o rastreio de arquivos, e errado sobre observabilidade:
com import no topo, o módulo quebra **antes de o handler existir**, o Next
devolve 500 sem corpo, e ninguém descobre o nome do erro. Voltei ao
`await import()` — agora **fora** do try do token e com catch próprio, que
devolve **503** e imprime na tela o código **e um trecho da mensagem**
(`ERR_REQUIRE_ESM` e `MODULE_NOT_FOUND` sozinhos não dizem *qual* módulo caiu, e
é o nome do módulo que aponta o conserto).

Ficou registrado como comentário na rota, para ninguém "melhorar" o import
dinâmico de volta para estático sem saber o que se perde.

### Suspeita principal

`firebase-admin@14` exige `node >= 22`, provavelmente porque depende de
`require()` de módulo ESM — que **não existe no Node 20** (`ERR_REQUIRE_ESM`) e
funciona no 22+. Localmente, no Node 24, a cadeia inteira roda: o log chega até
*"kid não corresponde a nenhuma chave pública conhecida"*, o que prova módulo
carregado e chaves públicas do Google baixadas pela rede. O `engines` declarado
na entrada anterior existe para forçar isso na Vercel; se o 503 vier com
`ERR_REQUIRE_ESM`, a versão de Node da função é o conserto (Settings › General ›
Node.js Version). Se vier `MODULE_NOT_FOUND`, é o rastreio de arquivos, e o
caminho é tirar `firebase-admin` de `serverExternalPackages` ou declarar
`outputFileTracingIncludes`.

### Arquivos

`app/api/auth/google/route.ts`

---

## 2026-08-10 — Login com Google: o catch que culpava a pessoa por defeito do servidor

### O sintoma

Em produção, "Entrar com Google" respondia **401 "Não foi possível validar o
login do Google"**. O popup funcionava e o token chegava (1186 bytes no corpo do
`POST /api/auth/google`) — a recusa era nossa.

### O erro de diagnóstico que atrasou tudo

Testei a rota de fora com um token inválido, vi 401 e concluí que
`firebase-admin/auth` carregava normalmente. **Não provava nada:** o `try` da
rota envolvia também o `await import("firebase-admin/auth")` e o
`getAuth(obterAppAdmin())`. Falha de módulo, credencial ausente e token
realmente inválido saíam todos com a **mesma** mensagem e o **mesmo** status —
um defeito de servidor vestido de erro de credencial. Diagnóstico impossível de
fora, e a pessoa levando a culpa.

### O que mudou

1. **Três classes de falha separadas** em `app/api/auth/google/route.ts`:
   servidor sem verificação disponível → **503** com texto que manda entrar por
   e-mail e senha e avisar o administrador; token recusado → **401**. As duas
   fazem `console.error` do erro real e mostram na tela o **código curto** do
   Firebase (`auth/argument-error`, `auth/id-token-expired`) — o suficiente para
   a pessoa repassar por telefone, sem vazar nada nosso.
2. **Import estático no lugar do dinâmico.** O `await import()` existia para não
   arrastar jwks-rsa/jose para o caminho do Firestore. O import estático **dentro
   da rota** consegue o mesmo (o Next divide por rota) e elimina o risco de o
   rastreio de arquivos da Vercel não levar um import dinâmico para a função
   serverless. `authAdmin()` saiu de `lib/firebaseAdmin.ts` — era usado só aqui.
3. **`engines.node: ">=22"` no `package.json`.** O `firebase-admin@14` declara
   `engines: node >= 22`; o projeto não declarava nada, então a Vercel escolhia a
   versão pelo padrão dela (Node 20 em projetos mais antigos) e o `npm install`
   só emitia um aviso `EBADENGINE` no build. Incompatibilidade silenciosa de
   runtime, agora declarada.

### O que ficou provado e o que não

Localmente a cadeia inteira está sadia: o log mostra a verificação chegando até
*"kid não corresponde a nenhuma chave pública conhecida"* — ou seja, módulo
carregado, projeto resolvido e **chaves públicas do Google baixadas pela rede**.
O login por senha nunca esteve em causa: ele distingue falha de banco (503) de
credencial errada (401), e em produção responde 401 para e-mail inexistente,
o que prova que o Firestore responde.

**A causa raiz em produção ainda não está nomeada** — só o próximo clique no
botão do Google, com este deploy no ar, mostra o código do erro. O que esta
entrada resolve é o sistema esconder a causa.

### Arquivos

`app/api/auth/google/route.ts`, `lib/firebaseAdmin.ts`, `package.json`

---

## 2026-08-06 — Testes das funções puras: 71 casos, e um bug de autenticação

### O bug que os testes acharam em 20 minutos

`verificarSenha` **aceitava qualquer senha** quando o valor guardado era `":"`.
O `split(":")` devolvia dois pedaços vazios, `Buffer.from("", "hex")` dava zero
byte, o scrypt devolvia zero byte, e `timingSafeEqual(vazio, vazio)` é
**verdadeiro**. Bastava um `senha_hash` valendo `":"` — hex ilegível ou célula
editada à mão — para a conta virar porta aberta. Corrigido: salt e hash vazios
recusam antes de chegar ao scrypt.

Foi encontrado por um caso escrito no automático ("valor guardado inválido não
autentica ninguém"), não por desconfiança. É o argumento inteiro a favor de ter
suíte.

### A suíte

- **71 casos em 4 arquivos, 660ms.** `npm test` (vitest, uma dependência de
  desenvolvimento). Tentei antes com o runner nativo do Node e não deu: os
  imports internos não têm extensão, e fazer o Node aceitar isso exigiria mexer
  em todos os arquivos do projeto.
- **`testes/permissoes.test.ts`** — a propriedade que importa: *supervisor nunca
  amplia o próprio alcance*. Sem sede pedida cai na principal (nunca "todas"),
  sede fora do escopo é recusada, cookie antigo fica preso à principal,
  `limitarSedeConsulta` nunca devolve `undefined` para quem tem escopo.
- **`testes/calculos.test.ts`** — jornada com intervalo único e com lista,
  regras fixo/m²/unidade, herança da intensidade pelo tipo do local, blocos,
  ociosidade negativa como sinal de sobrecarga.
- **`testes/validacoes.test.ts`** — sobreposição bloqueando, horários que só se
  encostam passando, e a **tarefa de espera nos dois sentidos** — incluindo o
  caso que prova que a proteção não foi desligada: com uma espera no dia, duas
  tarefas normais no mesmo horário **continuam bloqueadas**.
- **`testes/acesso.test.ts`** — senha, código e estado do tutorial. Tem um teste
  de **uniformidade do sorteio** do código (4.000 amostras): é ele que impede a
  volta silenciosa do viés do `byte % 30`.

### Duas suposições minhas que os testes derrubaram

- **A intensidade do local NÃO se aplica a tempo fixo** — só a m²/unidade, com
  razão documentada ("evita inflar atividade que não depende da metragem"). Eu
  esperava 45 min num banheiro; são 30. O código estava certo.
- Os parâmetros de ocupação são `ocupacao_baixa/adequada/alta`, não o nome que
  eu inventei. O teste agora fixa que as faixas ficam em ordem crescente —
  fora de ordem, a classificação erra sem dar erro nenhum.

### Rotação "se for seu dia" — sem código, de propósito

Ao ler o código descobri que **já é expressável**: tarefa com frequência
`semanal` + `dias_semana` é respeitada na geração e na aplicação de modelo. Uma
tarefa por pessoa com o dia dela, e a alternativa com os dias complementares.

O que exigiria código é a fila que anda ("quem fez na semana passada não faz
nesta"): o dia teria que ir para o **item da rota padrão**, não para a tarefa —
e não há resposta óbvia de interface, já que a rota padrão nasce de um único dia
montado. Documentado em `docs/03` com o limite explícito, sem construir no chute.

- Arquivos: `testes/` (4 testes + fixtures), `vitest.config.mts`,
  `package.json` (script `test`), `lib/senha.ts` (correção + alfabeto exportado),
  `docs/03-regras-de-negocio-e-calculos.md`, `CLAUDE.md`.

---

## 2026-08-06 — Tarefa de espera, sede sem padrão perigoso e m²/hora visível

Três melhorias que a **planilha real do Pré Sul** apontou.

### 1. Tarefa de espera — o dia da Cristina passou a caber

- A planilha tem `06:00–07:00 faz o café` **e** `06:00–07:00 limpa a sala ADM`,
  com a explicação nas observações: *"o tempo da cafeteira é aproximado de 1h,
  coloca a água e sai para fazer as atividades"*. Não é sobreposição de
  trabalho — é **tempo de máquina, não de pessoa**. E o sistema recusava: em
  `validations.ts` a sobreposição é `nivel: "erro"`, e o importador descartava a
  linha.
- Campo novo `tarefas.espera`: a tarefa ocupa o relógio, não a pessoa. Vale nos
  **dois sentidos** — nem a nova sobre uma existente, nem o contrário.
- **Sem custo de leitura**: no servidor, `esperaEntreOsChoques` lê só as tarefas
  das rotinas que de fato colidem — normalmente nenhuma, às vezes uma. Carregar
  as tarefas da sede a cada arrasto custaria dezenas de leituras para uma
  informação que só importa quando há choque.
- **Limite conhecido e deliberado**: a ocupação continua somando o tempo da
  rotina, porque `resumoFuncionario` não recebe tarefas e enfiá-las ali tocaria
  toda a cadeia. Por isso a dica do campo é explícita: **informe o tempo da
  pessoa, não do equipamento**. Se alguém cadastrar uma espera de 1h, a
  ocupação infla — se isso aparecer na prática, aí vale o refino.
- Verificado pela API, 4 casos: café(espera) entra · limpeza no mesmo horário
  passa · **terceira tarefa normal no mesmo horário BLOQUEIA (422)** · espera por
  cima de normal também passa. O terceiro é o que prova que a proteção continua
  de pé: a validação ficou ciente, não foi desligada.

### 2. Sede não nasce mais em "Geral"

- O formulário abria com **"Geral (todas as sedes)"** pré-selecionado. Salvar um
  supervisor sem olhar esse campo dava a ele escrita nas 17 sedes. Removido o
  padrão: agora abre em "— selecionar —" e exige escolha consciente. Um clique a
  mais no cadastro (raro) para não distribuir acesso por descuido.
- Com perfil **supervisor**, a opção passa a se chamar *"Geral — TODAS as sedes
  (incomum para supervisor)"*. Continua possível; deixou de ser silencioso.

### 3. m²/hora na lista de tarefas

- Nova coluna com a produtividade que **resulta** do tempo — o mesmo número que
  a planilha calculava à mão. É o que revela onde o tempo não fecha: 4 m²/h num
  banheiro ao lado de 1.292 m²/h num corredor não é produtividade variando, é
  tempo escolhido em bloco de conveniência.
- Nenhuma decisão nova para o supervisor: coluna calculada numa tela que ele já
  olha. Sem metragem ou sem tempo, mostra "—" em vez de inventar número.
- Verificado: "Preparar o café" (12 m² em 30 min) mostra **24**.

- Arquivos: `types/Tarefa.ts`, `lib/schema.ts`, `lib/validations.ts`,
  `services/rotinasService.ts`, `app/(app)/rotinas/page.tsx`,
  `app/(app)/tarefas/page.tsx`, `app/(app)/usuarios/page.tsx`.
- `.claude/launch.json` ganhou `autoPort` — outra sessão ocupou a 3000.

---

## 2026-08-06 — Tutorial: passo que ainda não dá para fazer explica o motivo

- **Risco pego a tempo, no dia em que o piloto começou.** Três etapas apontam
  para botões que só existem quando há dado: "★ Ensinar esta rota", "Imprimir
  fichas" e "Confirmar realizados". Numa sede recém-criada eles não existem — e o
  holofote mostrava a faixa **vermelha** dizendo *"o tutorial está
  desatualizado"*. Tecnicamente correto (ele falha alto de propósito), péssimo no
  primeiro contato: a pessoa acharia o sistema quebrado quando só ainda não
  chegou naquela parte.
- **A correção foi transparência, não silêncio.** A etapa agora declara em
  português o que precisa (`precisa: "um dia com tarefas montadas na agenda"`), e
  a mesma frase serve dois lugares:
  - no holofote, vira explicação em verde — *"Este passo ainda não dá para fazer.
    Ele aparece quando você tiver um dia com tarefas montadas. Nada de errado — é
    só a ordem das coisas."* — com botão **"Entendi, seguir →"**;
  - na trilha da Central, vira *"Precisa de um dia com tarefas montadas"*, para a
    ordem não parecer arbitrária.
- **A distinção é o ponto**: etapa que declara `precisa` e não acha o alvo está
  esperando dado — explica e segue, sem sujar o console. Etapa **sem** `precisa`
  que não acha o alvo é defeito nosso — continua gritando em vermelho e no
  `console.error`. O alarme não foi enfraquecido; ficou específico.
- **Furo meu, achado na verificação**: eu só mostrava o pré-requisito nas etapas
  **futuras** da trilha, e a atual — justamente onde a pessoa vai tentar e não
  conseguir — ficava sem. Corrigido.
- **O teste passou a reproduzir o cenário de verdade**, não uma aproximação:
  cria a coordenadora na sede vazia, gera código, faz o primeiro acesso e abre a
  agenda dela. A primeira tentativa não reproduziu nada (a agenda mostrava a sede
  que tem dados, então o botão existia) e passou perto de dar falso "ok".
- Verificado: o botão realmente não existe, a explicação aparece citando o
  pré-requisito, zero alarme, zero erro no console, e a trilha diz o que falta.
- Arquivos: `lib/tutorial/trilha.ts`, `components/tutorial/Holofote.tsx`,
  `components/tutorial/{Tutorial,TrilhaProgresso}.tsx`, `app/globals.css`.

---

## 2026-08-06 — Intensidade em escala nomeada e a conta da tarefa na tela

- **Dois campos confundiam os supervisores**, e por motivos diferentes.
- **Intensidade: o problema era a unidade.** Multiplicador (0,5 · 1,0 · 1,5) é
  linguagem de quem escreveu a fórmula; quem usa pensa "esse banheiro suja
  mais". Virou escala nomeada — **Muito leve · Leve · Médio · Puxado · Pesado** —
  com o fator entre parênteses, para quem quiser conferir. "Entre leve e médio"
  foi descartado: não é nome, é descrição de um vão, e obriga a pessoa a fazer a
  interpolação de cabeça. "Puxado" é a palavra brasileira exata para o degrau de
  cima — mais que o normal, sem ser extremo.
  - **A escala está ancorada nos números que o sistema já usava** (0,8 de área
    externa e 1,5 de banheiro/copa). Uma escala simétrica (0,5 … 1,5) seria mais
    bonita e **mudaria o tempo calculado de todo local já cadastrado**. Escala
    torta que não remexe nos dados é melhor que escala bonita que remexe.
  - Primeira opção é **"Herdar do tipo do local (recomendado)"**, e a ajuda diz
    qual fator o tipo escolhido usa. Local com valor fora da escala ganha um
    "manter o valor atual (×0,7)" — o select não troca nada sem a pessoa pedir.
- **Quantidade: o problema não era o nome, era estar sempre visível.** Só vale na
  regra "por unidade", mas aparecia em todas — campo que aparece sem servir
  ensina a preencher no chute. Agora só aparece nessa regra, chama-se "Quantas
  unidades" e traz exemplos (3 banheiros, 5 lixeiras, 30 carteiras).
- **A cura da dúvida foi mostrar a conta**, não explicar a regra: embaixo do
  tempo base aparece `20 min × 3 unidades = 1h` ao vivo, com os números que a
  pessoa acabou de digitar. Idem para por m² — e quando o local está sem
  metragem, diz isso em vez de mostrar zero.
- **`CrudManager` ganhou três generalizações** reutilizáveis: `opcoes` e `ajuda`
  podem ser função do formulário, e `numerico` converte select para número ao
  salvar.
- **Um defeito meu, achado na verificação**: o select genérico já injeta
  "— selecionar —" com valor vazio, e a minha opção "Herdar" também tinha valor
  vazio — duas opções com o mesmo valor deixavam a minha **inalcançável**, porque
  o navegador seleciona a primeira. O placeholder genérico agora só aparece
  quando o campo não traz a própria opção vazia.
- Verificado na tela: 6 opções sem duplicata, nenhum rótulo só numérico, ajuda
  refletindo o tipo escolhido, "Quantas unidades" oculto na regra padrão e
  visível em "por unidade", e a multiplicação aparecendo com os valores digitados.
- Arquivos: `app/(app)/locais/page.tsx`, `app/(app)/tarefas/page.tsx`,
  `components/CrudManager.tsx`.

---

## 2026-08-06 — Vulnerabilidades: de 17 para 0

- **`npm audit`: 17 → 0.** Antes: 5 altas e 12 moderadas. Agora nenhuma.
- **Next 15.5.19 → 16.3.0.** As 3 altas que sobraram depois do `audit fix` eram
  todas de dependências do próprio Next (`postcss`, `sharp`), e a única correção
  era o salto de major.
  - **`--webpack` nos scripts**: o Next 16 usa Turbopack por padrão e aborta o
    build ao encontrar config webpack. A nossa regra injeta o `DIARIO.md` no
    bundle como texto, e Turbopack não tem equivalente nativo (exigiria
    `raw-loader`, sem manutenção desde 2020). `fs` não serve: na Vercel o
    arquivo da raiz não vai para a função serverless. Migrar para Turbopack no
    futuro passa por resolver esse import.
  - O Next reescreveu o `tsconfig.json` (`jsx: preserve` → `react-jsx`).
- **firebase-admin 13.10 → 14.2** e **googleapis 144 → 174.0.1**, que fecharam 8
  moderadas. A superfície que usamos é mínima e estável (`cert`, `getApps`,
  `initializeApp`, `getAuth`, `getFirestore`).
- **`overrides: { uuid: "^11.1.1" }`** fechou as 7 últimas. Todas desembocavam no
  mesmo `uuid` antigo, e o que o npm propunha como "correção" era **downgrade**
  (firebase-admin 14 → 10, exceljs 4.4 → 3.4) — pior que a falha.
- **Verificação, porque atualizar dependência sem provar é fé:**
  - Leitura real no Firestore de **produção** com o SDK novo (somente leitura):
    `usuarios`, `sedes` e consulta com `where` — todas responderam.
  - `exceljs` com o `uuid` forçado: baixou o modelo (xlsx válido, assinatura ZIP)
    e releu o próprio arquivo — o importador continua interpretando planilha.
  - Portão de autenticação: `/rotinas` sem cookie → 307 para `/login`;
    `/api/rotinas` sem cookie → 401.
  - As 11 telas da trilha do tutorial: 11/11, zero alvos perdidos.
- **Um alarme falso que valeu a lição**: a primeira rodada acusou 1 falha e 18
  alvos perdidos. Não era o Next 16 — era o **meu script de verificação**,
  escrito antes do convite existir, esperando holofote numa conta que ainda não
  respondeu "Ver" (comportamento correto). Script corrigido; teste que grita à
  toa é pior que teste nenhum.
- **Fica pendente**: a convenção `middleware` está **deprecada** no Next 16 (o
  build avisa e pede `proxy`). Não migrei junto de propósito — é o portão de
  autenticação do sistema inteiro, e uma mudança de risco por vez.
- Arquivos: `package.json` (versões, `overrides`, `--webpack`),
  `package-lock.json`, `next.config.ts`, `tsconfig.json`.

---

## 2026-08-05 — E-mail de boas-vindas com o código de primeiro acesso

- Gerar o código passa a **enviar um e-mail** para a pessoa, com o código, o
  endereço do sistema, os três passos para entrar e o aviso de que a senha que
  ela criar ninguém vê. Antes o código só existia na tela do administrador, que
  tinha de repassar por fora.
- **SMTP, não a API de um fornecedor.** A mesma implementação atende o Google
  Workspace do cliente, servidor próprio e Resend/SendGrid/Mailgun (todos têm
  SMTP). Trocar de caminho é trocar variáveis, não código.
- **Melhor esforço, nunca dependência.** `enviarEmail` não lança: o código
  continua na tela e a resposta traz `email: { enviado, motivo }`. Um envio
  quebrado não pode virar uma pessoa sem acesso.
- **O motivo é dito até quando não há o que enviar** ("o envio de e-mail ainda
  não foi configurado"). Um "não enviado" mudo faria o administrador achar que
  algo falhou — e o alerta fica vermelho quando o envio não saiu, para ele não
  fechar a janela achando que estava tudo certo.
- **Timeouts de 10s no transporte.** Sem eles, host errado ou porta bloqueada
  penduraria a tela: medido, o padrão do nodemailer levou **21s** onde o nosso
  corta em **10s**.
- HTML de e-mail conservador de propósito (tabela, estilo inline, nenhuma fonte
  externa) e com texto puro de verdade — é o que aparece na prévia da caixa.
- Sem as variáveis, nada muda no sistema. Verificado: sem SMTP, cadastrar e
  gerar código seguem em 200 com o código na resposta.
- **Falta o usuário fazer**: gerar a senha de aplicativo do Google e preencher
  `SMTP_PASS` no `.env` local e nas variáveis de ambiente da Vercel.
- Arquivos: `lib/email.ts`, `lib/emails/conviteAcesso.ts`,
  `app/api/usuarios/[id]/codigo/route.ts`, `app/(app)/usuarios/page.tsx`,
  `.env.example`, `docs/04-arquitetura.md`, `package.json` (nodemailer).

---

## 2026-08-05 — Campo de sedes extras visível, e exclusão sem o `confirm` do navegador

- **O campo de sedes adicionais estava invisível para quem cadastrava.** Eu o
  havia condicionado a `perfil === supervisor && sede_id !== "geral"` — e como a
  sede começa em "Geral", ele só aparecia depois de escolher uma sede
  específica. Resultado: o administrador não achou o campo e concluiu que não
  dava para selecionar várias sedes. **É o mesmo erro do botão de modelos**, que
  só existia na visão Semana. Agora aparece para todo supervisor, e o texto de
  ajuda avisa que com "Geral" ele é ignorado.
- **Exclusão saiu do `window.confirm`.** Não era só feiura fora da identidade:
  quando alguém marca *"Não permitir que este site mostre mensagens assim
  novamente"* no Chrome, o `confirm` passa a devolver `false` e **excluir para de
  funcionar em silêncio** — ninguém entende por quê. Agora é modal do sistema, e
  ele **diz qual registro** ("Excluir Financeiro / Lojinha definitivamente?"),
  em vez do genérico "este registro". `window.alert` do erro virou alerta
  dentro do modal.
- No `ModalPlanejamento`, a exclusão de modelo virou confirmação em dois toques
  (o botão passa a "Confirmar exclusão"), pelo mesmo motivo. Trocar de modelo no
  select cancela a confirmação pendente.
- Não sobrou nenhum `window.confirm`/`window.alert` no código.
- Verificado: campo aparece ao escolher Supervisor (com 3 sedes marcáveis);
  excluir não abre diálogo do navegador e o modal nomeia o registro.
- Arquivos: `app/(app)/usuarios/page.tsx`, `components/CrudManager.tsx`,
  `components/agenda/ModalPlanejamento.tsx`.

---

## 2026-08-05 — Convite do tutorial: Ver, Adiar e Pular

- **Antes o tutorial começava sozinho** — a pessoa era jogada dentro dele sem
  saber que existia um caminho de 11 etapas. Agora o primeiro acesso abre um
  convite na Central, que diz o que é, quanto é, e pede licença.
- **Três respostas com significados diferentes**: `Ver` liga os holofotes e
  **leva direto à primeira etapa** (ficar na Central obrigaria a adivinhar para
  onde ir); `Adiar` cala tudo por 24h e volta a perguntar; `Pular` não pergunta
  mais. Fechar no ✕ vale como Adiar — a saída menos destrutiva.
- **Quem adiou ou pulou não é perseguido pelas telas.** A volta é a trilha, que
  ganhou um botão "Começar o passo a passo" e um link `?tutorial=<etapa>` que
  abre o holofote mesmo com o convite recusado.
- **Uma coluna, não três flags**: `usuarios.tutorial_estado` guarda
  `""` · `ativo` · `adiado:<ISO>` · `pulado`. Flags booleanas permitiriam
  combinações sem sentido ("pulado e ativo"); como estado, cada pessoa está em
  exatamente um lugar e o texto se lê sozinho no banco (`lib/tutorial/estado.ts`).
- **Dois bugs achados na verificação**, nenhum deles pego pelos testes
  anteriores:
  1. **Retomar pela trilha não abria o holofote.** Dois `useEffect` brigavam —
     o que inicia roda antes do que limpa na troca de rota, e na navegação pelo
     cliente (dados já em cache) o segundo apagava o primeiro. Passou a ser um
     efeito só, que decide abrir ou fechar.
  2. **As quatro etapas da agenda emendavam.** Ao concluir uma, a seguinte da
     mesma tela abria na hora — recriando o tour de 32 passos que o desenho
     inteiro existe para evitar. Agora a tela fica quieta até a pessoa navegar.
- Verificado: convite aparece só no primeiro acesso e sem holofote junto; Ver
  leva a /locais e abre; etapas da agenda não emendam e a seguinte só vem na
  próxima visita; adiado e pulado ficam em silêncio; retomar pela trilha abre.
- Arquivos: `lib/tutorial/estado.ts`, `components/tutorial/BoasVindas.tsx`,
  `components/tutorial/{Tutorial,TrilhaProgresso}.tsx`,
  `services/tutorialService.ts`, `app/api/tutorial/route.ts`,
  `app/(app)/inicio/page.tsx`, `types/Usuario.ts`, `lib/schema.ts`,
  `app/globals.css`.

---

## 2026-08-05 — Tutorial completo: 11 etapas e a trilha na Central

- **A trilha inteira**, na ordem do mapa do caminho: fundação (locais, tarefas,
  equipe, qualificações) → o dia (Central, montar, ensinar a rota, fichas,
  confirmar) → exceções (falta, trabalho fora da rotina). 32 passos no total,
  nenhuma etapa com mais de 5.
- **Uma etapa por visita, não um tour de 32 passos.** A agenda hospeda quatro
  etapas; a pendente mais antiga é a próxima aula. Emendar todas de uma vez
  viraria o tour que a pessoa despacha no automático.
- **Trilha na Central** ("3 de 11"), abaixo da exceção do dia — nunca acima: a
  Central existe para resolver o que está travando agora; aprendizado é o
  segundo assunto. **Some sozinha** quando tudo é concluído.
- **`scripts/conferir-trilha.mjs`**: confere que todo alvo citado no roteiro
  existe no código. Achou dois erros meus na hora (`tipo_calculo` em vez de
  `regra_calculo`; `intervalos` em vez de `intervalo_min`). Testei o testador
  quebrando alvos de propósito — acusa os dois tipos de erro e sai com código 1.
- Verificado percorrendo as 11 telas: todas dispararam a etapa certa, na ordem
  certa, sem nenhum alvo perdido.
- **Falta**: rodar com gente de verdade. O dado de abandono (primeira etapa
  ausente em `tutorial_concluido`) é o que vai dizer qual passo reescrever.
- Arquivos: `lib/tutorial/trilha.ts`, `components/tutorial/TrilhaProgresso.tsx`,
  `components/tutorial/Tutorial.tsx`, `scripts/conferir-trilha.mjs`,
  `app/(app)/inicio/page.tsx`, `app/globals.css`, e marcadores `data-tour` em
  `BarraPassosDoDia`, `FiltersBar`, `TaskPalette`, `OccupancySummary`,
  `CentralDoDia` e `app/(app)/rotinas/page.tsx`.

---

## 2026-08-05 — Tutorial com holofote: a base e a primeira etapa

- **Para quê**: o piloto começa e o coordenador vai ficar sozinho diante de um
  sistema vazio. Manual e vídeo ensinam **fora** do sistema — a pessoa vê, fecha
  e precisa lembrar. O holofote ensina **dentro**, na hora de fazer.
- **Não é um tour narrado; é a implantação acompanhada.** Em vez de "esta é a
  tela de Locais", o roteiro diz "cadastre o primeiro local da sua sede agora".
  A pessoa sai com a sede montada, não com um certificado — e isso resolve o
  problema de não haver nada para apontar numa tela vazia no dia 1.
- **Quatro retângulos, não uma tela com recorte.** O alvo precisa continuar
  clicável de verdade; cobrir tudo e liberar por `pointer-events` viraria briga
  de z-index com modais. Com moldura de quatro faixas, o miolo não tem nada por
  cima e o clique chega ao botão real — verificado inclusive **dentro do modal**
  de cadastro.
- **Só avança quando ela clica.** Passo do tipo `clique` não tem botão de
  avançar. É o que separa treinar de assistir.
- **Falha alto, nunca em silêncio.** Alvo que não aparece em ~2s mostra aviso na
  tela e `console.error` dizendo qual `data-tour` sumiu. Foi a lição de mudar o
  rótulo do `FiltersBar` esta semana: tutorial que procura por texto de botão
  apodrece calado.
- **O roteiro inteiro é dado**, em `lib/tutorial/trilha.ts`. Depois do piloto
  vamos querer trocar palavra, ordem e passo — tem que ser edição de texto.
- **Alvos genéricos de graça**: o `CrudManager` marca todo campo como
  `campo-<chave>`, então qualquer campo de qualquer cadastro já é alvo possível.
- **Progresso** em `usuarios.tutorial_concluido` (ids por vírgula) em vez de
  tabela nova: vem junto com o usuário já lido, sem coleção nem índice novo. A
  primeira etapa ausente é onde a pessoa parou — é o dado que diz quem travou e
  onde, que era o que eu queria colher no piloto.
- **Portão da doutrina**: elimina passos (procurar no manual, perguntar a
  alguém); é de **implantação**, não entra na operação diária; some sozinho por
  pessoa e por etapa — a resposta mais limpa que já demos à pergunta 4; e o
  caminho básico funciona sem ele (dá para sair a qualquer momento).
- **Falta**: as outras 7 etapas do roteiro e a trilha de progresso na Central.
- Arquivos: `lib/tutorial/trilha.ts`, `components/tutorial/{Holofote,Tutorial}.tsx`,
  `services/tutorialService.ts`, `app/api/tutorial/route.ts`,
  `app/(app)/layout.tsx`, `components/CrudManager.tsx`, `app/globals.css`,
  `types/Usuario.ts`, `lib/schema.ts`.

---

## 2026-08-05 — Fim da senha compartilhada: código individual de primeiro acesso

- **Motivo**: a `ACCESS_PASSWORD` era um segredo único para todo mundo. Quem a
  soubesse podia assumir a conta de **qualquer** pessoa que ainda não tivesse
  senha. E a tela de login **anunciava as credenciais de demonstração em
  produção** — e-mail e senha, à vista de todos.
- **Código individual**: o administrador gera em `Sistema › Usuários` e repassa.
  Formato `K7M-4QP-92X` — alfabeto sem `O/0`, `I/1/L` e `U`, em grupos de três,
  para ditar por telefone sem erro. O leitor aceita minúscula e sem hífen.
- **Propriedades**: individual (vazar um expõe uma conta, não todas), **uso
  único** (a criação da senha apaga o código), **prazo de 14 dias**, guardado
  como hash scrypt — o texto puro existe só no instante em que é mostrado.
- **Sorteio uniforme**: `byte % 30` fazia os 16 primeiros caracteres do alfabeto
  saírem ~12% mais que os outros (medido: 7,7% de desvio em 180 mil amostras).
  Agora descarta os bytes acima do último múltiplo de 30 — desvio caiu a 2,7%,
  que é só ruído de amostragem.
- **Esqueceu a senha**: mesmo botão. Gerar um código novo apaga a senha atual.
- **Coluna "Acesso"** com quatro estados: senha própria · código enviado ·
  código vencido · sem acesso. É o painel de acompanhamento da implantação.
- **`ACCESS_PASSWORD` não existe mais** — removida do código, do `.env`, do
  `.env.example` e das docs.
- **Demo apagada**: nem a dica na tela de login, nem os usuários no seed. O modo
  memória agora sobe **sem ninguém**; para desenvolver, defina `DEV_ADMIN_EMAIL`
  e `DEV_ADMIN_SENHA` no `.env` (só tem efeito com `DATA_SOURCE=memory`).
- **`aoCriar`** no `CrudManager`: gancho opcional para a tela reagir ao registro
  novo — Usuários usa para já mostrar o código de quem acabou de ser cadastrado.
- Verificado de ponta a ponta: a senha compartilhada antiga não entra mais;
  cadastrar → gerar código → entrar com ele (mesmo minúsculo e sem hífen) →
  criar senha → o código não serve de novo; código chutado, senha igual ao
  código e reuso são todos recusados; nenhum hash sai na API.
- **Atenção na migração**: usuários que já existem em produção **sem senha
  definida** perderam a forma antiga de entrar. Cada um precisa de um código
  gerado por você (ou entrar com Google) — a coluna "Acesso" mostra quem é.
- Arquivos: `lib/senha.ts`, `types/Usuario.ts`, `lib/schema.ts`,
  `services/usuariosService.ts`, `app/api/auth/{login,primeiro-acesso}`,
  `app/api/usuarios/[id]/codigo` (nova, substitui `.../senha`),
  `app/(app)/usuarios/page.tsx`, `app/login/page.tsx`, `components/CrudManager.tsx`,
  `lib/memoryStore.ts`, `.env.example`, `docs/04`, `docs/06`, `docs/08`, `CLAUDE.md`.

---

## 2026-08-05 — Primeiro acesso: a pessoa cria a própria senha

- **Buraco real**: ninguém criava senha. A conta nascia sem `senha_hash` e a
  pessoa entrava com a senha compartilhada (`ACCESS_PASSWORD`) — **sem nada na
  tela dizendo que aquilo era temporário**. Trocar era possível em "Minha
  conta", mas escondido; e **esquecer não tinha saída**: o admin digitava uma
  senha nova e transmitia para a pessoa, ficando sabendo a senha dela.
- **Primeiro acesso**: o login detecta conta sem senha própria e responde
  `primeiro_acesso: true` **sem criar sessão**. A tela vira "crie a sua senha"
  (nova + confirmação) e `POST /api/auth/primeiro-acesso` revalida tudo do zero
  antes de gravar e abrir a sessão — não confia em ter passado pelo login.
- **A prova de identidade é a senha compartilhada.** Sem isso, bastaria digitar
  o e-mail de outra pessoa para tomar a conta. É o mesmo nível de acesso que o
  login já exigia, e ela deixa de valer para a pessoa depois da troca.
- **Esqueceu**: o admin **reseta** (apaga a senha) e a pessoa volta ao primeiro
  acesso. Removida a rota de o admin *definir* a senha de alguém — mesmo
  resultado, sem ele conhecer a senha de ninguém.
- **Regras**: mínimo de 6 caracteres (era 4) e **proibido repetir a senha
  compartilhada**, senão a troca não trocaria nada. `MIN_SENHA` mora em
  `lib/sessionConstants.ts` para cliente e servidor não divergirem — a tela
  "Minha conta" ainda cobrava 4 e daria erro só depois de clicar em salvar.
- **Erros indistinguíveis** no primeiro acesso: e-mail inexistente, senha errada
  e conta que já tem senha devolvem a mesma mensagem. Diferenciar contaria a
  estranhos quais e-mails existem e quais contas estão sem senha.
- **Coluna "Senha"** em Usuários mostra quem ainda está no primeiro acesso —
  serve para acompanhar a implantação e saber quando o risco da senha
  compartilhada acabou. O hash nunca sai do servidor (novo tipo
  `UsuarioListado`, com booleano em vez do hash).
- **Bug corrigido de tabela**: `/api/auth/google` não montava `sedes` na sessão —
  quem opera mais de uma sede e entrava pelo Google ficava só com a principal.
- Demo: os três usuários ganharam senha pronta (senão todo login da demo cairia
  no primeiro acesso a cada reinício) e entrou `coordenador.novo@empresa.com`
  sem senha, para demonstrar o fluxo.
- Verificado por API: senha fraca, senha igual à compartilhada, primeiro acesso
  sem saber a senha compartilhada e tentativa de tomar conta que já tem senha
  são todos recusados; após a troca a compartilhada para de valer; supervisor
  não reseta senha de ninguém (403); reset devolve a pessoa ao primeiro acesso.
- **Risco em aberto**: quem souber a senha compartilhada pode assumir contas que
  ainda não definiram senha. Antes de liberar: trocar `ACCESS_PASSWORD` do padrão
  e garantir que os administradores já tenham senha própria.
- Arquivos: `lib/senha.ts`, `lib/sessionConstants.ts`,
  `app/api/auth/{login,primeiro-acesso,google}`, `app/api/usuarios/[id]/senha`,
  `services/usuariosService.ts`, `types/Usuario.ts`, `app/login/page.tsx`,
  `app/(app)/{usuarios,conta}/page.tsx`, `lib/memoryStore.ts`, `docs/04`.

---

## 2026-08-05 — Supervisor pode operar mais de uma sede

- **Lacuna real**: o modelo era binário — `sede_id` aceitava **uma** sede ou
  `geral` (todas as 17). Não existia "estas três". Um coordenador que cobre
  sedes vizinhas só tinha saídas ruins: três logins, ou `geral`, que é acesso de
  escrita a todas — um excesso de permissão disfarçado de solução.
- **Modelo novo**: `sede_id` continua sendo a sede **principal** (a que abre por
  padrão) e entra `sedes_extra` (ids separadas por vírgula, coluna no fim).
  Escopo efetivo = principal + extras, resolvido por `sedesPermitidas`.
  Aditivo: quem tem uma sede só não muda em nada.
- **Alcance contido**: as ~40 rotas de API já passavam todas por
  `limitarSedeConsulta` e `podeAlterarSede`. Ensinar lista a essas duas funções
  tornou a API inteira multi-sede sem tocar nas rotas.
- **Uma sede por vez, nunca agregado**: a Central ganhou seletor (`?sede=`) e a
  Agenda usa o filtro que já existia. Decisão de custo: agregar multiplicaria as
  leituras por sede, e a grade da Agenda é por natureza de uma sede (colunas =
  pessoas dela). O seletor mostra o total — "você opera 2 sedes · vendo …" —
  porque sem isso é fácil esquecer que as outras existem.
- **Não amplia escopo**: sede pedida fora do escopo **cai na principal**, nunca
  em "todas". Verificado por API: ler e escrever na 2ª sede passa; numa 3ª sede
  dá 403; `?sede=` inventada volta para a principal.
- **Compatibilidade**: cookie emitido antes do campo cai em `[sede_id]` — mantém
  o comportamento de hoje e só ganha o escopo novo ao relogar (falha fechando).
- **`sedeDoEscopo` da Central foi removida** (lógica de permissão duplicada) e
  as mensagens de erro deixaram de dizer "da própria sede".
- Demo: a supervisora agora opera Dionísio Torres + Aldeota (a segunda sem
  cadastro, que é o estado real de uma unidade no primeiro dia).
- Arquivos: `lib/permissions.ts`, `types/Usuario.ts`, `lib/schema.ts`,
  `app/api/auth/login`, `app/api/sedes`, `app/api/central-dia`,
  `services/centralDiaService.ts`, `services/usuariosService.ts`,
  `components/CentralDoDia.tsx`, `app/(app)/usuarios/page.tsx`,
  `lib/memoryStore.ts`, `docs/02`, `docs/01`, `docs/04`, `CLAUDE.md`.
- **Portão da doutrina**: elimina passos (um login por sede, ou pedir a alguém
  para olhar a outra unidade); é campo de **implantação** (cadastro de usuário,
  mexido pelo admin), não de operação diária; o dia do supervisor não ganha
  nenhuma decisão nova — quem tem uma sede não vê seletor. Não tem gatilho de
  aposentadoria porque não é ferramenta de implantação: é atributo de permissão,
  da mesma natureza de `perfil`.

---

## 2026-08-04 — Material de apresentação para os coordenadores de sede

- **Nada mudou no sistema.** Esta entrada registra o material produzido para a
  implantação, que mora **fora do repositório** (é grande e binário), em
  `Desktop/Orkestria - Material de Apresentacao/`.
- **Persona definida**: o destinatário não é "usuário leigo" genérico — é o
  **coordenador que hoje monta a rota na planilha**. Isso mudou o material
  inteiro: em vez de descrever telas, ele compara ferramentas ("na planilha /
  no Orkestria") e trata o conhecimento da rota como algo que a pessoa já tem.
- **Entregas**:
  - `Orkestria-Guia-Completo.mp4` — 8min14, narrado (voz neural pt-BR), com
    legenda, destaque no clique e **zoom aplicado na própria página** durante a
    gravação (não na imagem depois, para o texto não borrar). Quatro módulos:
    o seu dia · dia de evento · quando o dia foge do plano · montar a sede.
  - `Orkestria-Manual-do-Coordenador.pdf` — 23 páginas, com glossário e tabela
    de "deu errado → o que fazer".
  - `Orkestria-Guia-de-Operacao.pdf` — 27 páginas, referência completa.
  - `telas-do-sistema/` e `telas-anotadas/` — 21 capturas cada, para slides.
- **Honestidade no encerramento**: o vídeo termina dizendo que os primeiros dias
  dão *mais* trabalho, porque o sistema ainda não conhece a rota da sede. Quem
  espera ganho no dia 1 e não encontra, abandona.
- Ferramentas de captura (Chrome headless + CDP, narração, anotação) ficaram no
  scratchpad da sessão — descartáveis, mas o roteiro está reproduzível.

---

## 2026-08-03 — Modelos de rotina deixaram de ficar escondidos na visão Semana

- **Problema real relatado**: "não achei onde salva uma rotina de evento". Não era
  falta de atenção — o botão que abre a janela de modelos **só existia no modo
  Semana** (`modo === "semana"` em `FiltersBar`). Quem monta um evento monta no
  **Dia**, e ali o caminho simplesmente não existia.
- **Correção**: o botão passa a aparecer nos dois modos, e o rótulo mudou de
  "⧉ Planejar período" para **"⧉ Duplicar e modelos"** — a pessoa procura pela
  palavra *modelo*, não por *período*. O tooltip agora cita as três coisas que a
  janela faz: duplicar o dia, salvar como rota padrão ou modelo de evento, e
  aplicar em datas futuras.
- Verificado no navegador: no modo Dia o botão aparece e abre a janela com a
  caixa "É um modelo de evento (formatura, feira, prova…)".
- **Passa no portão da doutrina**: não acrescenta superfície — torna alcançável
  um caminho que já existia e estava inacessível na tela onde é usado.
- Arquivo: `components/agenda/FiltersBar.tsx`.
- Junto disso foi produzido o **guia de operação em PDF** (27 páginas, com as
  telas reais capturadas do sistema) para a apresentação aos coordenadores de
  sede — fica fora do repositório, entregue direto ao usuário.

---

## 2026-07-22 — Marcos da evolução mais didáticos para a direção

- Os seis MARCOS da página "Da ata ao sistema" foram reescritos para o leitor
  não-técnico (o diretor, que não estava nas conversas de desenvolvimento): cada
  `impacto` abstrato virou cena ou número (40 tarefas → 35 cliques; "Maria · 9h30
  · confirmar"; "as regras estão no sistema, não em quem saiu"), o jargão nosso é
  ancorado na primeira menção ("a primeira tela do supervisor — a Central") e a
  ideia-guia ("o sistema ganha capacidade por dentro, o supervisor vê menos por
  fora") aterrissa no marco 06. Mesmo comprimento — âncora melhor, não texto a
  mais.
- Só a camada executiva curada mudou; a linha do tempo alimentada pelo DIARIO e
  o resto da página seguem iguais. Arquivo: `app/(app)/da-ata/page.tsx`.

---

## 2026-07-22 — Da ata ao sistema virou memória executiva completa

- **Substituição, não nova aba**: `/da-ata` deixou de ser apenas a lista estática
  dos pedidos da reunião. A mesma rota agora abre com uma narrativa executiva
  em seis movimentos, comparações `Antes → Agora`, impacto operacional e a
  separação explícita entre o que está ativo, preservado e em validação.
- **Duas camadas, duas fontes conscientes**: os marcos executivos são curados à
  mão porque apresentação exige síntese; o mapa integral da ata continua
  preservado por tema; e a linha do tempo abaixo incorpora automaticamente
  todas as entradas do `DIARIO.md`.
- **DIARIO no build, não no request**: o Markdown entra como `asset/source` no
  bundle do Next. O parser roda uma vez no módulo e não toca no filesystem a
  cada visita autenticada. Entrada que não casar com `data — título` aparece
  integralmente como `formato livre`, em vez de sumir ou derrubar a página.
- **Transparência fora da rotina local**: o item saiu do menu do supervisor e a
  própria página valida a sessão no servidor. Administração e gerência acessam;
  supervisor que digita `/da-ata` é redirecionado para `/inicio`.
- **Portão da doutrina**: a mudança substitui a página existente e remove uma
  opção irrelevante da navegação do supervisor. Não acrescenta decisão ao dia;
  transforma pesquisa manual em DIARIO/commits numa prestação de contas pronta.
- **Direção visual**: a skill de frontend orientou um caderno executivo dentro
  do sistema Partitura — abertura editorial, pauta, marcos legíveis à distância,
  arquivo recolhido e impressão limitada à narrativa, sem estética de dashboard
  genérico.
- **Validação**: TypeScript, `git diff --check` e build de produção com 67
  páginas/rotas aprovados. Em `DATA_SOURCE=memory`, admin e gerência abriram
  `/da-ata` com `200` e conteúdo completo; supervisor autenticado terminou em
  `/inicio`. O fallback foi exercitado com um bloco fora do formato e preservou
  o texto bruto sem erro. Nenhuma escrita ocorreu no Firebase.
- **Arquivos principais**: `app/(app)/da-ata/page.tsx`, `lib/diarioProduto.ts`,
  `next.config.ts`, `types/conteudo.d.ts`, `components/AppShell.tsx`,
  `lib/permissions.ts` e `app/globals.css`.

---

## 2026-07-22 — Agenda contextual: menos decisões simultâneas (passo 6)

- **Uma preparação por vez**: `Gerar o dia` e `Repetir o dia anterior` deixaram
  de aparecer também na barra. Num dia vazio, só o chamado principal adequado
  ao estado da sede fica visível; a faixa de utilidades nem ocupa espaço antes
  de existir rotina ou ausência concreta.
- **Operação separada do planejamento**: `Duplicar / Modelos` saiu da visão
  diária e virou `Planejar período`, disponível apenas na visão semanal. A
  ferramenta continua completa, mas não compete com a terça-feira do
  supervisor. O atalho redundante para Dashboard também saiu do cabeçalho — o
  painel continua no menu global.
- **Ações com gatilho de saída**: ausência só aparece quando `nFaltas > 0`;
  confirmação só aparece quando há rotina encerrada sem realizado; impressão e
  compactação só aparecem com dia montado; `Ensinar esta rota` desaparece assim
  que a sede ganha uma rota padrão.
- **Sem cobrança antes da hora**: a Agenda usava todas as rotinas sem execução
  no contador de realizado, inclusive blocos futuros. A nova função pura
  `rotinaAguardaConfirmacao` é compartilhada com a Central: dia passado cobra,
  dia futuro não cobra e hoje só entra depois de `fim_planejado`.
- **Portão da doutrina**: elimina ações duplicadas e irrelevantes da rotina;
  mantém a operação diária separada do planejamento de período; reduz escolhas
  antes de montar/fechar o dia; cada controle tem condição programável para
  sumir; drag-and-drop e menu global continuam sendo o caminho básico.
- **Direção visual**: a skill de frontend orientou uma faixa operacional
  utilitária, densa e coerente com o sistema Partitura, em vez de outro painel
  decorativo. O próximo passo mantém destaque único e as utilidades ficam
  secundárias.
- **Validação**: `git diff --check` e build de produção com 67 páginas/rotas
  aprovados. Em `DATA_SOURCE=memory`, supervisor abriu `/rotinas` com `200` e
  permaneceu em `christus_dt`; das 44 rotinas sem execução, somente as 36 já
  encerradas apareceram como pendentes. Nenhuma escrita ocorreu no Firebase.
- **Arquivos principais**: `app/(app)/rotinas/page.tsx`,
  `app/(app)/rotinas/useRotinaData.ts`, `components/agenda/FiltersBar.tsx`,
  `components/agenda/BarraPassosDoDia.tsx`, `lib/agenda.ts`,
  `services/centralDiaService.ts` e `app/globals.css`.

---

## 2026-07-22 — Próxima exceção resolvida em uma decisão (passo 5)

- **Decisão pronta, não modo novo**: quando uma tarefa de pessoa ausente ou fora
  da escala tem substituta segura, a Central mostra pessoa + horário e permite
  `Confirmar alocação` em um toque. Não há modal, tela ou fluxo intermediário.
- **Zero alerta é o portão**: a sugestão reutiliza as regras da Agenda para
  jornada, intervalos, sobreposição, gênero, janela, qualificação, cadastro e
  carga. Até um alerta não bloqueante de sobrecarga remove o atalho e mantém
  `Redistribuir` na Agenda como caminho manual completo.
- **Servidor não confia no clique**: `/api/central-dia/resolver` recalcula a
  próxima decisão e exige os mesmos ids antes de gravar. Proposta antiga ou
  manipulada recebe `422`; visualizador recebe `403`; uma segunda validação
  estrita fecha mudanças concorrentes entre o cálculo e a escrita.
- **Aposentadoria executável**: `resolucao` só existe enquanto aquela rotina é a
  primeira exceção e há candidato com zero alerta. Após confirmar, a rotina
  deixa a condição, a contagem cai e a Central recalcula a próxima sozinha.
- **Leituras contidas**: a carga comum da Central continua sem histórico. A
  exceção consulta apenas tarefa, local, parâmetros e, quando necessários,
  requisitos/qualificações da sede em foco. Mover rotina também deixou de ler o
  dia de todas as sedes e agora rejeita vínculo funcionário↔rotina entre sedes.
- **Portão da doutrina**: substitui abrir Agenda → localizar órfã → escolher
  pessoa → confirmar; pertence à operação; reduz o caso seguro a uma decisão;
  desaparece pelo predicado acima; e a Agenda segue suficiente sem o atalho.
- **Validação**: `git diff --check` e build de produção com 67 páginas/rotas
  aprovados. Em `DATA_SOURCE=memory`, `/inicio` retornou `200`; sem candidato
  seguro não houve atalho; a proposta foi `Maria Apoio · 06:05`; confirmação
  moveu a rotina e reduziu 19 pendências para 18; a próxima virou `christus_r2`;
  visualizador recebeu `403`; corpo manipulado e repetição receberam `422`.
  Nenhuma escrita ocorreu no Firebase.
- **Arquivos principais**: `components/CentralDoDia.tsx`,
  `app/api/central-dia/resolver/route.ts`, `services/centralDiaService.ts`,
  `services/rotinasService.ts`, `types/CentralDia.ts` e `app/globals.css`.

---

## 2026-07-22 — Realizado comum confirmado na linha (passo 4)

- **Um toque substitui o formulário**: tarefas pendentes sem EPI agora exibem
  `✓ Conforme` diretamente no card mobile e na linha desktop. O servidor usa
  horário e duração planejados; o supervisor não redigita dados iguais.
- **Exceção continua explícita**: `Desvio` abre o formulário completo para
  atraso, parcial, não realizada, remanejada, cancelada, justificativas e
  horários diferentes. Registros existentes continuam com `Reabrir`.
- **EPI não virou atalho**: tarefa com requisito de EPI mostra
  `Confirmar + EPI` e permanece no formulário com declaração humana. A nova
  rota `/api/execucoes/conforme` também recusa chamadas diretas nesses casos;
  esconder o botão no navegador não é a única proteção.
- **Backend deriva o registro**: o cliente rápido envia somente `rotina_id`.
  Data, status, horários, duração, sede e supervisor são obtidos no servidor,
  evitando que o atalho aceite números manipulados.
- **Portão da doutrina**: elimina abrir e confirmar um formulário no caso
  mediano, pertence ao Acompanhamento, reduz o fechamento a um toque, e o botão
  desaparece assim que existe execução. O formulário completo continua sendo o
  caminho básico para qualquer desvio ou declaração de EPI.
- **Sem lote deliberadamente**: confirmação em massa e “registrar próxima” não
  entraram. O ganho desta etapa vem de retirar o formulário repetitivo, sem
  criar outro modo ou uma decisão de grande alcance.
- **Validação**: TypeScript, `git diff --check` e build de produção com 66
  páginas/rotas aprovados. Em `DATA_SOURCE=memory`, confirmação comum retornou
  `201`; repetição manteve uma única execução; EPI retornou `422`; visualizador
  retornou `403`; e a Central reduziu as pendências de 32 para 31. Nenhuma
  escrita ocorreu no Firebase.
- **Arquivos principais**: `app/(app)/acompanhamento/page.tsx`,
  `app/api/execucoes/conforme/route.ts`, `services/execucoesService.ts` e
  `app/globals.css`.

---

## 2026-07-22 — Central enxuta: uma próxima decisão (passo 3)

- **Substituição, não soma**: a página inicial deixou de ser uma grade com cinco
  atalhos e um tutorial permanente de implantação. Agora apresenta uma única
  próxima exceção, seguida apenas pela fila operacional que já está em ordem.
- **Cadastros contextuais**: saúde cadastral, prontidão, kits e percentuais não
  moram na Central. Um cadastro só aparece quando uma condição verificável
  bloqueia o dia — sede inválida, ausência de equipe ativa ou ausência de
  tarefas utilizáveis numa sede com pessoas disponíveis e agenda vazia.
- **Leituras contidas**: a carga normal faz somente consultas do dia para
  equipe, rotinas, execuções e ausências, mais a sede do supervisor. Não lê
  locais, qualificações, usuários nem 31 dias de histórico. Tarefas só são
  consultadas no caminho excepcional de uma sede específica com o dia vazio.
- **Escopo**: supervisor comum recebe apenas a própria sede; administração e
  gerência recebem o resumo global sem cálculo de cobertura histórica. O menu
  passou de “Início” para “Central”, tornando explícita a função da tela.
- **Portão da doutrina**: elimina escolha entre atalhos, pertence à operação,
  reduz o primeiro gesto a um botão, e cada aviso desaparece automaticamente
  quando sua condição é resolvida. O caminho básico não depende da fila nem de
  conhecimento avançado.
- **Validação**: TypeScript, `git diff --check`, build de produção com 65
  páginas/rotas e testes HTTP em `DATA_SOURCE=memory` aprovados. Supervisor foi
  escopado em `christus_dt`; admin e gerência ficaram em `geral`; uma sede vazia
  exibiu `sem-equipe`. Em 20 chamadas, a API teve média de 4,42 ms e p95 de
  5,75 ms. Nenhuma escrita ocorreu no Firebase.
- **Arquivos principais**: `app/(app)/inicio/page.tsx`,
  `app/api/central-dia/route.ts`, `components/CentralDoDia.tsx`,
  `services/centralDiaService.ts`, `types/CentralDia.ts`, `app/globals.css` e
  `components/AppShell.tsx`.

---

## 2026-07-22 — Auditoria aguardada sem serializar o Gerar o dia (passo 2)

- **Escolha explícita**: toda criação, atualização ou exclusão agora aguarda a
  escrita correspondente no histórico. O log deixou de ser `fire-and-forget`,
  que podia ser perdido quando uma execução serverless terminasse.
- **Falha transitória**: a auditoria tenta até três vezes, com esperas curtas de
  40 ms e 80 ms e reutilizando o mesmo ID. Se as três falharem, o erro é
  registrado no servidor e a operação principal permanece concluída — ela já
  foi persistida e não é seguro repeti-la automaticamente.
- **Lote preservado**: o Gerar o dia continua processando blocos em paralelo;
  apenas cada gravação aguarda o próprio histórico. A evolução correta para
  reduzir latência real no Firestore é escrita em lote/BulkWriter, não voltar a
  abandonar a auditoria em segundo plano.
- **Medição comparável**: com rota padrão de 44 blocos e banco isolado em
  memória, a média geral de oito gerações foi de 6,02 ms para 6,21 ms. Nos seis
  dias úteis que realmente geraram 44 rotinas, foi de 6,32 ms para 6,53 ms
  (+0,21 ms). A diferença é ruído operacional nesse modo e confirma que o lote
  não foi serializado; não pretende estimar a latência de rede do Firestore.
  Sábado e domingo pularam corretamente os 44 blocos.
- **Validação**: TypeScript, `git diff --check`, build de produção (64
  páginas/rotas) e fluxo HTTP real de salvar modelo e gerar dias aprovados.
  Uma criação seguida imediatamente pela leitura do histórico já encontrou o
  log correspondente, com ação, resumo e usuário corretos. Nenhuma escrita
  ocorreu no Firebase.
- **Arquivo funcional**: `lib/historico.ts`.

---

## 2026-07-22 — Fechamento independente da fundação de permissões (passo 1c)

- **Revisão antes de empilhar**: os dois commits iniciais do Passo 1 foram
  auditados novamente antes do início da auditoria aguardada. A integridade dos
  dados estava melhor, mas várias rotas ainda autorizavam apenas a sede atual
  do registro; um supervisor poderia tentar trocar o destino para funcionário,
  local ou sede fora do próprio escopo.
- **Destino também autorizado**: edição de rotina, ausência, funcionário,
  local, tarefa, qualificação, tempo personalizado e serviço eventual agora
  valida o destino antes de chamar o serviço. Criação de rotina também verifica
  tarefa e funcionário, e execução realizada confirma a sede da rotina.
- **Vínculos completos**: tempo personalizado exige funcionário e tarefa da
  mesma sede. Exclusão de sede considera todas as tabelas que carregam
  `sede_id`; requisito considera tarefas e qualificações; categoria considera
  tarefas e eventuais. O administrador não consegue inativar a própria conta.
- **Parâmetros sem escalada**: supervisor só cria parâmetro editável no próprio
  escopo e não consegue mover ou alterar chave, tipo ou regra de permissão de
  um parâmetro existente.
- **Histórico protegido provisoriamente**: registros legados de auditoria não
  têm `sede_id`; por isso, o histórico global foi retirado do menu e bloqueado
  para supervisor até existir auditoria escopada. Administração e gerência
  mantêm a leitura.
- **Validação**: TypeScript, `git diff --check` e `npm run build` aprovados, com
  64 páginas/rotas. Em servidor isolado `DATA_SOURCE=memory`, foi criada uma
  segunda sede descartável: dez tentativas de cruzar escopo retornaram `403`,
  vínculo de tempo entre sedes retornou `422` e auto-inativação retornou `400`.
  Os caminhos legítimos de parâmetro, ausência, qualificação, tempo e execução
  retornaram `200/201`; exclusões com vínculos retornaram `422`. Nenhuma escrita
  ocorreu no Firebase.
- **Arquivos principais**: rotas `app/api/*/[id]`, `app/api/rotinas`,
  `app/api/execucoes`, `app/api/parametros`, `app/api/historico`,
  `components/AppShell.tsx`, `services/temposPersonalizadosService.ts`,
  `services/sedesService.ts`, `services/requisitosService.ts` e
  `services/categoriasService.ts`.

---

## 2026-07-22 — Auditoria do ORK4: manter ORK3 no piloto

- **Veredito**: **não integrar o ORK4** como está; o piloto segue com ORK3. A
  análise completa está em [docs/14-auditoria-ork4.md](docs/14-auditoria-ork4.md).
- O ORK4 (na branch `codex-desburocratizacao-full`) resolve uma limitação real —
  o ORK3 não leva os nomes dos EPIs no QR, então a conferência os reconstrói do
  catálogo atual e pode divergir do papel assinado se um requisito mudar entre
  imprimir e ler. Mas cria dois riscos que pesam mais no piloto:
  1. **QR mais denso no mesmo espaço físico**: o módulo impresso cai de ~0,333 mm
     (sem nomes) para ~0,258 mm (4 EPIs) e ~0,221 mm (8 EPIs). O round-trip
     digital passa, mas não há teste de papel impresso, fotocópia nem foto de
     celular — justo na evidência que precisa ser mais confiável.
  2. **Snapshot não autenticado**: o leitor passaria a aceitar a lista de EPIs
     vinda do próprio QR, sem assinatura. Um QR fabricado poderia fornecer outra
     lista para uma sede/data/funcionário reais. É uma regressão de segurança.
- Condições para reconsiderar (em docs/14): autenticidade do snapshot, densidade
  controlada com teste físico, e retrocompat automatizada ORK1–3. Até lá, o risco
  do ORK3 se mitiga por processo: não renomear/remover EPI com ficha aberta.
- **Doutrina** ganhou a regra que faltava: toda ferramenta de implantação que
  voltar por demanda observada só retorna ao `main` **acompanhada do seu gatilho
  programável de aposentadoria** — sem o off-switch, não entra
  ([docs/00-doutrina.md](docs/00-doutrina.md)).
- Arquivos: `docs/14-auditoria-ork4.md` (novo), `docs/00-doutrina.md`.

---

## 2026-07-22 — Fundação de segurança e integridade (passo 1 do piloto)

- **Contexto**: as 8 entregas de desburocratização do Codex (~5.300 linhas) foram
  preservadas inteiras na branch `codex-desburocratizacao-full` e **não** viram
  baseline. O `main` reconstrói só o essencial, sob a regra de
  [docs/00-doutrina.md](docs/00-doutrina.md). Esta é a fundação — proteção
  invisível que não burocratiza — trazida antes de qualquer fluxo de piloto.
- **1a · Isolamento de leitura por sede**: `limitarSedeConsulta`
  (`lib/permissions.ts`) clampa toda consulta de leitura à sede da sessão do
  supervisor comum, mesmo se o `?sede=` for omitido ou adulterado. Admin,
  visualizador e supervisor `geral` preservam o filtro pedido. Aplicado às 14
  rotas GID de leitura. Verificado: supervisor não amplia escopo por nenhum
  caminho; admin mantém acesso amplo.
- **1b · Integridade de vínculos**: create/update passam a exigir que as FKs
  existam e pertençam à sede — qualificação (requisito existe/ativo/não-EPI +
  dedup), usuário (sede existe, admin não se auto-inativa), serviço eventual
  (func/local/categoria da mesma sede), tempo personalizado (func/tarefa
  existem), ausência (func existe), e funcionário/local/tarefa não trocam de
  sede com vínculos vivos. Verificado: EPI, requisito inexistente e func
  inexistente são barrados (422).
- **Reconstruído, não extraído**: `tarefasService` recebeu só os *hunks* de
  integridade — `aplicarKitTarefasLocal` e `replicarTarefaParaLocais` (kits e
  replicação) **continuam só na branch**, como implantação sob demanda.
- Arquivos: `lib/permissions.ts`, 14 rotas GET em `app/api/*`, e os services de
  qualificações, usuários, funcionários, locais, serviços eventuais, tempos
  personalizados, ausências e tarefas.
- **A seguir**: passo 2 (auditoria aguardada + teste de latência do "Gerar o
  dia"), depois Central enxuta, confirmação inline e resolução de exceção em uma
  decisão. ORK4 fica em auditoria isolada (passo 7), sem compromisso de inclusão.

---

## 2026-07-20 — Ficha: declaração de EPIs no lugar da marcação item a item (ORK3)

- Pedido da reunião: em vez de o funcionário **escolher** quais EPIs marcar, a
  ficha traz uma **declaração** de que usou os EPIs corretos.
- Cuidado deliberado com o anexo jurídico da ata (a ficha assinada é elemento
  probatório): a declaração **não é genérica** — os EPIs saem **nominalmente
  impressos** ao lado ("Declaro que utilizei os EPIs abaixo: …"), senão o
  registro deixaria de dizer o que de fato foi usado.
- **Versionamento**: o QR virou `ORK3` (mesmo formato do ORK2 + bloco de EPI de
  uma caixa). O leitor escolhe a geometria pela versão, então **fichas ORK2 já
  impressas continuam sendo lidas** pelo layout antigo — sem reimpressão urgente.
- `declaracaoPos(n)` na geometria (fonte única) ocupa a posição da 1ª caixa do
  layout antigo, então a âncora do bloco e as Observações seguem valendo.
- **Caminho digital alinhado**: no acompanhamento, os checkboxes por EPI
  **pré-marcados** (padrão frágil que eu mesmo tinha criado) viraram uma
  declaração única, **desmarcada por padrão** — o formulário não afirma sozinho
  algo que ninguém conferiu.
- Verificado por **round-trip real** (PDF gerado → `pdftoppm` → OMR de produção):
  QR ORK3 com n=19 e 19 códigos, 19 tarefas lidas, bloco de EPI = exatamente 1
  caixa lida como marcada (tinta 0,531 vs limiar 0,12, confiança alta). Geometria
  sem colisão de 1 a 27 tarefas. O leitor NOVO lê ficha ORK2 ANTIGA corretamente.
- **Achados da auditoria, corrigidos**: (a) **bug sério** — uma segunda condição
  ficou em `versao === 2`, então a ficha ORK3 caía no caminho ORK1 (casa por
  POSIÇÃO) e perderia a proteção contra a rotina mudar depois de imprimir,
  gravando o realizado na rotina errada em silêncio. (b) Os nomes de EPI eram
  cortados em 2 linhas e o excedente **sumia sem aviso** — inaceitável numa
  declaração que diz "os EPIs abaixo"; agora quebra em quantas linhas precisar.
  (c) Registro antigo com lista parcial de EPIs podia ser sobrescrito sem o
  supervisor notar — agora a tela mostra o que está gravado. (d) Código morto.
- ⚠️ **Limitação conhecida (não corrigida nesta entrega)**: o QR não carrega os
  NOMES dos EPIs — a conferência os reconstrói dos requisitos **atuais** das
  tarefas. Se os requisitos mudarem entre imprimir e conferir, o
  `epis_confirmados` gravado pode divergir da lista impressa e assinada. Já era
  assim no ORK2 (e pior). Corrigir exigiria levar os nomes (ou um hash) no QR —
  vale decidir com o Murilo, já que é ponto jurídico.
- Arquivos: `lib/fichaGeometria.ts`, `services/fichaPdf.ts`, `lib/omr.ts`,
  `app/(app)/conferir/page.tsx`, `app/(app)/acompanhamento/page.tsx`.

---

## 2026-07-20 — Rotinas por tipo de evento (ata 17/07)

- **A principal lacuna apontada pela operação**: "não adianta organizar a rotina,
  porque os eventos a desmontam". E no dia do evento o supervisor não tem tempo
  de montar a programação — o lançamento precisa ser **prévio**.
- Reuso do mecanismo de modelos (já cobria ~80%): `ModeloRotinaItem.evento?`
  marca o modelo como **de evento**. O "tipo de evento" é o próprio nome do
  modelo ("Formatura", "Feira de Ciências") — sem tabela nova.
- Fluxo, sem editor novo: o supervisor monta o 1º evento na agenda normal (com
  todas as validações ao vivo), salva marcando "modelo de evento" e, nos
  próximos, **aplica com antecedência** (sexta → fim de semana). `aplicarModelo`
  já fazia isso, passando por `createRotina` (ausência, conflito, requisitos).
- **Invariante**: evento e rota padrão se excluem — senão o "Gerar o dia" passaria
  a montar a programação do evento todo dia. Barrado no serviço
  (`MODELO_EVENTO_PADRAO`), nos checkboxes e com um filtro defensivo em
  `getRotaPadrao` (`padrao && !evento`) para o caso de dado antigo.
- No dia do evento: gera a rota padrão normalmente e aplica o evento **por cima**
  — o que conflitar de horário é pulado e informado (texto no modal explica).
- O catálogo separa "Rotas" e "Eventos" em `<optgroup>` e mostra a faixa de
  horário do modelo (menor início–maior fim).
- Verificado: padrão+evento juntos → 422; "Gerar o dia" devolve `semRota` quando
  só há evento (não confunde); aplicar em data futura cria; reaplicar cria 0
  (idempotente); rota padrão e evento convivem no mesmo dia.
- **Achados da auditoria, corrigidos**: (a) os checkboxes não eram resetados após
  salvar e o modal fica montado — um "rota padrão" esquecido faria o PRÓXIMO
  modelo **roubar a rota padrão da sede** (bug pré-existente, agora fechado).
  (b) Salvar um modelo com o nome da rota padrão sem remarcá-la a apagava **em
  silêncio**; agora dá erro explicando (`MODELO_SOBRESCREVE_PADRAO`).
  (c) `temRotaPadrao` na tela não excluía evento — oferecia "Gerar o dia" e a
  geração respondia "sem rota". (d) Duração inválida virava `NaN` no rótulo.
- ⚠️ **Se algum dia rodar com `DATA_SOURCE=sheets`**: o campo novo só é lido
  depois de rechamar `/api/setup` (o cabeçalho da aba precisa ganhar a coluna);
  sem isso o flag é gravado e ignorado na leitura. No Firestore não se aplica.
- Arquivos: `types/ModeloRotina.ts`, `lib/schema.ts`, `services/modelosService.ts`,
  `app/api/modelos/route.ts`, `components/agenda/ModalPlanejamento.tsx`,
  `app/(app)/rotinas/useRotinaData.ts`.

---

## 2026-07-20 — Aptidão: nível de habilitação na qualificação (ata 17/07)

- Pedido da operação: o sistema devia **direcionar a pessoa mais habilitada**
  para uma atividade de evento (ex.: montagem de palco). Hoje a qualificação era
  binária — só distinguia quem executa de quem não executa.
- `QualificacaoFuncionario.nivel?` = `apto | experiente | referencia`
  (vazio = apto). **Invariante que não pode cair**: o nível SÓ ordena sugestão —
  não libera nem bloqueia. Quem tem a qualificação válida executa, seja qual for
  o degrau; quem não tem continua bloqueado. `validarAlocacao` não foi tocada.
- Nova função pura `sugerirPorHabilitacao` (`lib/validations.ts`) repete o mesmo
  critério de conformidade do bloqueio (posse + validade, EPI não conta) e só
  ordena. Nível efetivo = **menor** entre os requisitos exigidos.
- Na paleta de tarefas, as que exigem requisito ganham "★ Habilitados: Fulano
  (referência), …" (top 3). Custo zero de dados — a tela já carregava tudo.
- **Guardrail jurídico** (anexo confidencial da ata): é degrau de HABILITAÇÃO,
  nunca avaliação de desempenho. Os textos da UI dizem isso explicitamente.
- Verificado: nível inválido → 422; vazio = apto; ordenação decrescente; **"apto"
  PASSA** numa tarefa que exige o requisito e **"referência" é BLOQUEADO** quando
  falta o requisito exigido (os dois sentidos da invariante).
- **Achados da auditoria, corrigidos**: (a) `nivel in NIVEL_ORDEM` aceitava
  chaves de protótipo — `"toString"` passava como nível válido e quebrava a
  ordenação com `NaN`; agora `Object.hasOwn`. (b) A sugestão divergia do bloqueio
  para requisito com `tipo` em branco (sugeria quem a alocação recusaria).
  (c) `.find` linear dentro do laço + memo dependente da busca recalculava tudo a
  cada tecla — virou índice `Map` e memo sobre `tarefas`. (d) Ausentes do dia
  saíram das sugestões.
- **Ordem de coluna no schema**: `nivel` (e o `sede_id` das execuções, de ontem)
  foram para o FIM da tabela. O Google Sheets grava por POSIÇÃO — inserir coluna
  no meio deslocaria os dados das planilhas já preenchidas. Firestore/memória não
  se importam (campos por nome), mas a regra vale para todo campo novo.
- Arquivos: `types/QualificacaoFuncionario.ts`, `lib/schema.ts`,
  `lib/validations.ts`, `services/qualificacoesService.ts`,
  `app/(app)/qualificacoes/page.tsx`, `components/agenda/TaskPalette.tsx`,
  `app/(app)/rotinas/page.tsx`.

---

## 2026-07-20 — O local guia o nível de limpeza (ata 17/07)

- Decisão da reunião: **o tipo de uso do local puxa o fator automaticamente**,
  mantendo o fator da tarefa (os dois multiplicam, com o local como prioritário).
- `FATOR_POR_TIPO_LOCAL` em `lib/calculations.ts` (banheiro/copa 1,5 · área
  externa 0,8 · demais 1,0 — segue a orientação que já estava publicada na tela
  de Locais). `fatorIntensidadeLocal` usa esse padrão **só quando o cadastro está
  em branco**; valor digitado sempre vence. Corredor e escada ficaram em 1,0 até
  a operação calibrar — a formalização dos fatores é item do Murilo na ata.
- O form não força mais `1` no campo (nascia preenchido, impedindo a herança);
  agora nasce vazio e a listagem mostra o fator **efetivo**, com `*` quando veio
  do tipo.
- **Impacto conferido em produção antes de subir**: dos 23 locais, 0 mudam de
  tempo — todos são `tipo_local: "outros"` (vieram do importador) e nenhum tem
  fator explícito. A regra passa a valer conforme os supervisores classificarem
  os locais, que é o comportamento desejado.
- Não vaza para tarefa de tempo fixo/manual: a intensidade só incide em
  `por_m2`/`por_unidade` (inalterado).
- Arquivos: `lib/calculations.ts`, `app/(app)/locais/page.tsx`, `types/Local.ts`,
  `docs/02-modelo-de-dados.md`, `docs/03-regras-de-negocio-e-calculos.md`.

---

## 2026-07-20 — Coluna da esquerda fixa na rolagem (ata 17/07)

- Pedido do Pedro Ícaro na demonstração: além do cabeçalho, **fixar a coluna da
  esquerda** para não perder a referência ao navegar entre funcionários.
- **Visão diária** (`AgendaGrid`): a régua de horários virou `sticky left:0` com
  `z-index 13` — acima dos cabeçalhos de funcionário (12), então as colunas
  passam **por baixo** dela. As células já tinham fundo opaco (`--papel-2`),
  requisito para o sticky não deixar vazar conteúdo.
- **Visão semanal** (`SemanaGrid`): mesmo sintoma (a coluna "Funcionário" sumia).
  Nova classe `.col-fixa` no `globals.css` — repete a regra de `:hover` porque um
  `background` opaco mataria o realce da linha.
- Verificado no navegador por medição de DOM: diária rolou 176px e a régua ficou
  cravada na borda (coluna de funcionário 360→184); semanal rolou 300px com a
  coluna fixa parada (outra coluna 427→127).
- Arquivos: `components/agenda/AgendaGrid.tsx`, `components/agenda/SemanaGrid.tsx`,
  `app/globals.css`.

---

## 2026-07-20 — Corte de leituras do Firestore (escala: 17 sedes)

- **Problema previsto**: no cota grátis (50k leituras/dia), o jeito atual estoura
  com o efetivo real. Causa raiz: as consultas quentes filtravam **só por `data`**
  e reduziam a sede **em memória** → ver a agenda de UMA sede lia o dia das 17
  (~17× leituras). A agenda ainda puxa 31 dias de histórico por carga → chegava a
  ~155k leituras **numa única abertura**.
- **Correção central (índice composto sede + data)**: `getRotinasByData` e
  `getRotinasPeriodo` agora combinam `sede_id ==` com `data` quando a sede é
  informada (a UI já mandava `&sede=`, o serviço é que ignorava). Cai de ~5.000
  para ~300 leituras por consulta na agenda/acompanhamento.
- **Execuções**: `execucoes_realizadas` ganhou `sede_id` (desnormalizado da rotina
  no `registrarExecucao`) + consulta composta (`sede_id` + `data_execucao`).
  Dashboard/acompanhamento/agenda passam a mandar `&sede=`.
- **Índices**: novo `firestore.indexes.json` (rotinas: `sede_id,data`; execuções:
  `sede_id,data_execucao`). **Deploy uma vez**: `firebase deploy --only
  firestore:indexes` (ou colar no Console). Sem isso, a consulta composta falha.
- **`delete*` (funcionário/local/tarefa)** contavam vínculos lendo a **coleção
  inteira** de rotinas → agora consultam pela FK (só os vínculos daquele registro).
- Já estavam prontos e ajudam: `SWRConfig` global com `revalidateOnFocus:false`
  (não rebusca tudo a cada foco de aba) e `keepPreviousData`.
- **Backfill**: execuções antigas (se houver) não têm `sede_id` — a consulta por
  sede não as pega até um backfill. Fase 2 mal usada em produção, então é seguro.
- Verificado (memory): rotinas/execuções escopam por sede; execução nasce com
  `sede_id` da rotina; sede inexistente → 0 (o filtro é aplicado na query).
- Arquivos: `services/{rotinasService,execucoesService,funcionariosService,
  locaisService,tarefasService}.ts`, `types/ExecucaoRealizada.ts`, `lib/schema.ts`,
  `lib/datasource.ts`, `app/api/execucoes/route.ts`, `app/(app)/{dashboard,
  acompanhamento}/page.tsx`, `app/(app)/rotinas/useRotinaData.ts`,
  `firestore.indexes.json`, `CLAUDE.md`.

---

## 2026-07-20 — Importador de planilha (+ modelo para o supervisor preencher)

- Nova tela **`/importar`**: o supervisor baixa o modelo `.xlsx`, preenche a rota no
  Excel e sobe. O sistema mostra um **preview sem gravar** (quantos funcionários,
  locais, tarefas e rotinas seriam criados + erros linha a linha) e só então importa.
- **O modelo é a própria rota: uma linha por tarefa.** Funcionários (jornada,
  intervalos, turno), locais, tarefas (`tempo_base_min` = fim − início) e as rotinas
  do dia são todos **derivados** dela — é como as planilhas reais do Christus já são
  escritas. Não há coluna de duração nem de turno (seriam redundantes).
- **Não duplica nada**: entidades casam por nome dentro da sede e as rotinas usam o
  id determinístico (`idMaterializacao`) — reimportar a mesma planilha é seguro
  (verificado: 2ª importação = 0 criados, 5 já existiam). Opcionalmente já salva a
  rota como **rota padrão** da sede.
- Validação (bloqueia): campo obrigatório vazio, hora fora de `HH:mm`, fim ≤ início,
  saída ≤ entrada, duas tarefas sobrepostas da mesma pessoa. Avisos (não bloqueiam):
  tarefa fora do expediente, jornadas/durações divergentes, categoria ou EPI que não
  existe no catálogo (a linha entra sem eles). A linha de exemplo do modelo é
  ignorada se o supervisor esquecer de apagá-la.
- Só `.xlsx` — o CSV do Excel pt-BR usa `;` e quebraria o parser.
- Arquivos: `lib/importacaoRota.ts` (colunas + derivação, puro),
  `services/importacaoService.ts`, `app/api/importar/{modelo,analisar,aplicar}/route.ts`,
  `app/(app)/importar/page.tsx`, `components/AppShell.tsx`. Dependência nova: `exceljs`.

---

## 2026-06-25 — Rota padrão respeita o dia da semana da tarefa

- `gerarDiaDaRotaPadrao` e `aplicarModelo` agora **pulam** itens cuja tarefa é
  `frequencia: "semanal"` e cujos `dias_semana` não incluem o dia gerado — usando o
  campo que **já existe** (cadastro em Tarefas) + `parseDiasSemana`/`diaDaSemana`.
  Sem campo novo, sem migração; retrocompat (tarefa sem `dias_semana` = todos os
  dias). O "Ficou de fora hoje" segue apontando as semanais do dia ausentes da rota.
- Verificado (memory): tarefa semanal com o dia excluído → 0 na geração (43); com o
  dia incluído → gerada (44).
- Arquivo: `services/modelosService.ts`.

---

## 2026-06-25 — Histórico paginado por janela de tempo

- `/api/historico` sem filtro de tabela lia a **coleção inteira** (a que mais cresce
  — toda escrita loga). Agora, sem tabela, restringe por **janela de dias** em
  `criado_em` (campo único → índice automático, sem índice composto): padrão **30
  dias**, seletor 7/30/90/Tudo na tela. Filtro por tabela segue por campo único
  (nunca combina os dois → sem índice composto). Verificado (memory): 44 entradas
  na janela, ordenadas desc, todas dentro do período.
- Arquivos: `app/api/historico/route.ts`, `app/(app)/historico/page.tsx`.

---

## 2026-07-14 — Modais: select estourava a largura (fix global)

- **Bug:** nos modais de cadastro, o `<select>` da coluna da direita (ex.: Tarefa em
  "Tempos por pessoa") **vazava para fora** do modal, criando scroll horizontal.
- **Causa (CSS Grid):** `.form-grade` usava `1fr 1fr`, e coluna `1fr` herda
  `min-width: auto` — o select **não encolhe** abaixo da opção mais longa (nomes de
  tarefa são enormes) e empurra a coluna para fora. Os controles também não tinham
  `width: 100%` / `min-width: 0`.
- **Correção (1 lugar, vale para TODOS os modais):** `grid-template-columns:
  minmax(0, 1fr) minmax(0, 1fr)`; `.campo { min-width: 0 }`; e
  `input/select/textarea { width: 100%; min-width: 0; max-width: 100%; box-sizing:
  border-box }`.
- Verificado: "Tempos por pessoa" (4 campos) e "Funcionários" (15 campos) → **0 campos
  estourando, 0 scroll horizontal**; o select agora termina exatamente na borda do form.
- Arquivo: `app/globals.css`.

---

## 2026-07-14 — Estrutura real de sedes (17) + limpeza das fictícias

- **Sede ganhou `codigo`** (a sigla que a operação usa: DT, SUL 1, PQL 3…) — tipo,
  schema e tela de Sedes (aparece como selo ao lado do nome). `grupo` passa a guardar
  a **região**, que é o que o `/panorama` agrega.
- **Cadastradas as 17 sedes reais** (14 novas + 3 atualizadas **sem recriar**, para não
  perder funcionários/rotinas/rota padrão):
  - 🎓 **Universidade (UNI)**: ALD Aldeota · BN Benfica *(existente)* · DL Dom Luís ·
    EUS Eusébio *(existente)* · PE Parque Ecológico · PQL 3 Parquelândia 3
  - 🏫 **Colégio**: **RDT** DT *(existente)* · **RAL** BS, SP, PN · **RPQ** PQL 1, PQL 2,
    PJV · **RSU** SUL 1, SUL 2, SUL 3, PSUL
  - Decisões do usuário: BN e UNIBENFICA são **a mesma unidade**; DT2/PDT/IDIOMAS **não
    existem**; EDV e Construtora **não são sedes**.
- **Limpeza:** removidas as 3 sedes **fictícias** de demonstração que ainda estavam em
  produção (`sede_aldeota`, `sede_centro`, `sede_dt`) e todo o dado pendurado nelas —
  **36 documentos** (5 funcionários, 9 locais, 12 tarefas, 5 rotinas, 1 parâmetro, 1
  ausência). Iam aparecer para o diretor e a "Sede Aldeota" fake conviveria com a
  Aldeota real. Nada do Christus real foi tocado.
- Verificado: 17 sedes, 0 fictícias, agrupamento UNI(6)/RAL(3)/RDT(1)/RPQ(3)/RSU(4),
  siglas visíveis na tela.
- Arquivos: `types/Sede.ts`, `lib/schema.ts`, `app/(app)/sedes/page.tsx` (+ operação de dados).

---

## 2026-07-14 — Ficha: bloco de EPI colidia com as tarefas (geometria dinâmica)

- **Bug:** o bloco de EPI tinha posição **fixa** (`EPI.linha0=350`, título em y=356),
  mas a lista de tarefas é **dinâmica**. Com ~22 tarefas (Tamires) a lista descia até
  y=367 e a instrução caía em y≈346 — **abaixo** do título dos EPIs → o "EPIS
  UTILIZADOS" aparecia espremido/por cima do fim das tarefas.
- **Correção (fonte única `lib/fichaGeometria.ts`, vale p/ gerador E leitor):** o topo
  do bloco de EPI agora **acompanha o fim das tarefas** — `epiTopo(n)` entre um **teto**
  (350: poucas tarefas → EPI logo abaixo, sem buraco) e um **piso** (302: muitas → desce
  sem invadir Observações). `epiPos(i, n)` passou a receber `n` (o leitor já tinha).
  `TAREFA.floor` 392→345 e `deltaMin` 14,5→13,2 (mínimo seguro: caixa de 12pt, leitor
  amostra ±3,3pt do centro). Observações agora se posicionam abaixo do bloco anterior.
- Verificado (cálculo + geração): **sem colisão de 4 a 27 tarefas** (folga ≥ 0; o caso
  real, 22, ganhou 12pt); ficha gera PDF válido. Limite prático ≈ **27 tarefas/página**.
- ⚠️ **Reimprima as fichas** feitas antes desta mudança — a geometria mudou e o leitor
  novo procura os EPIs na posição nova.
- Arquivos: `lib/fichaGeometria.ts`, `services/fichaPdf.ts`, `lib/omr.ts`.

---

## 2026-06-25 — Catálogo de requisitos na produção (treinamentos + EPIs)

- Com confirmação, gravados no Firebase **9 treinamentos** (Integração admissional,
  Produtos químicos/FISPQ, Boas práticas, Concorrente×Terminal, Biossegurança,
  EPIs/NR-6, Resíduos/RSS, NR-32, Ergonomia) — base do Programa Permanente de
  Capacitação. Falta o RH **atribuir** às pessoas (Qualificações) p/ a cobertura sair do 0%.
- **Bug encontrado e corrigido:** produção tinha **0 requisitos**, mas **201 tarefas
  referenciavam `rq3/rq4/rq5/rq9`** (EPIs) — referências quebradas (o import trouxe as
  tarefas, nunca a coleção `requisitos`; mesmo caso das categorias). Efeito: ficha
  impressa **sem bloco de EPI**, conferência sem EPIs, checkboxes de EPI invisíveis.
  Gravados os **8 EPIs** (rq3–rq10) com os ids exatos. Verificado: **0 referências
  quebradas**; **20 das 26 fichas** de 24/06 agora saem com EPI.
- Catálogo final: **17 requisitos** (8 EPI + 9 treinamento). Operação de dados.

---

## 2026-06-25 — EPI no realizado manual (/acompanhamento)

- Lacuna que sobrou no DIARIO: o realizado manual não registrava EPI (só a
  conferência por ficha/OMR gravava `epis_confirmados`). Agora o modal de registro
  mostra **"EPIs utilizados"** — checkboxes com os EPIs exigidos pela tarefa
  (requisitos tipo epi), **pré-marcados** como usados (desmarca a exceção);
  ao reabrir, carrega os já confirmados. Grava `epis_confirmados` (vazio se não
  realizada). Verificado (memory): modal mostra "Luvas nitrílicas", salva e recarrega.
- Arquivo: `app/(app)/acompanhamento/page.tsx`.

---

## 2026-06-25 — Dashboard imprimível (relatório gerencial)

- O Dashboard agora dobra como **relatório gerencial impresso**: botão "Imprimir / PDF",
  **cabeçalho só-impressão** (título + período + sede) e as ferramentas interativas
  (filtros, Exportar CSV, CalibracaoFolga, SugestoesAjuste) escondidas na impressão
  (`.nao-imprimir`). Sem lib de PDF — usa `@media print` + "Salvar como PDF" do navegador.
  (O `/relatorios` mensal por funcionário, p/ o cliente assinar, já existia.)
- Nova classe `.so-impressao` no globals (oculta na tela, visível na impressão).
  Verificado: cabeçalho oculto na tela, botão presente, blocos `nao-imprimir` no lugar.
- Arquivos: `app/(app)/dashboard/page.tsx`, `app/globals.css`.

---

## 2026-06-25 — OMR v2: conferência casa por código (não por posição)

- A ficha casava marcações pela **ordem** das tarefas → se a rotina mudasse depois
  de imprimir, gravava realizado errado **em silêncio** (identidade E geometria
  desalinhavam, pois a geometria depende do total `n`). Novo QR **ORK2**
  = `sede|data|func|n|codigos`: carrega o **nº impresso** e um **código estável por
  linha** (`codigoLinha` = hash de func|tarefa|início, em `lib/fichaGeometria`).
  Conferir casa **por código**, usa o `n` impresso na geometria, marca linhas que
  saíram da agenda como "fora da agenda" (não salva) e **avisa** quando a rotina
  mudou. Fichas **ORK1** antigas seguem lidas por posição, com aviso. Retrocompat total.
- Verificado (memory): ficha ORK2 gera (PDF 257KB, válido), `/conferir` monta.
  Scan físico não é testável aqui. ⚠️ Sempre **reiniciar o preview após build**
  (rebuild com `next start` vivo desencontra chunks → "Application error").
- Arquivos: `lib/fichaGeometria.ts`, `services/fichaPdf.ts`, `lib/omr.ts`, `app/(app)/conferir/page.tsx`.

---

## 2026-06-25 — Materialização de rotinas: robustez (lote + id determinístico)

- **`salvarModelo`/`excluirModelo`** gravavam 1 a 1 e `salvarModelo` destruía o
  modelo antigo ANTES de recriar (falha no meio = rota padrão perdida). Agora:
  helper `emLotes` (lotes paralelos de 25); `salvarModelo` **cria os novos → desmarca
  padrão → remove os antigos por id**, nessa ordem (create-then-delete).
- **Id determinístico** na materialização (`idMaterializacao` = `m_data_func_tarefa_inicio`):
  gerar/repetir/aplicar usam id fixo → 2 cliques simultâneos gravam o MESMO doc
  (last-write-wins) em vez de duplicar. Dedup por chave + preservação de status já
  realizado seguem. Alocação manual mantém id aleatório.
- Verificado (memory, via API): salvar 44→44 (overwrite ok), gerar 44/0 → re-gerar
  0/44 (idempotente), 44 ids `m_…`, sem duplicar.
- Arquivos: `services/modelosService.ts`, `services/rotinasService.ts`.

---

## 2026-06-25 — Painel de Capacitações (Painéis → Capacitações)

- Nova página `/capacitacoes` (só leitura) — o "sistema de controle de treinamentos
  + KPIs" pedido no diagnóstico de capacitação dos ASGs (relatório Região Sul). Agrega
  `requisitos` (tipo treinamento/aptidão) + `qualificacoes_funcionario`: KPIs (ativos,
  capacitados %, sem capacitação, vencendo 30d, vencidas), **cobertura por sede** (barras)
  e tabela de **validades vencidas/vencendo**. EPI fora (não é capacitação possuída).
  Cadastro reaproveita as telas existentes Requisitos + Qualificações; link no menu Painéis.
- Estado vazio com orientação (em produção ainda não há capacitações registradas — bate
  com o achado do relatório). Verificado: 40 ativos, 0% cobertura, aviso de vazio, console limpo.
- Arquivos: `app/(app)/capacitacoes/page.tsx`, `components/AppShell.tsx`.

---

## 2026-06-25 — Agenda: régua mais leve (rótulo só em :00 e :30)

- Com bloco de 15min a régua ficou densa. Agora o rótulo de hora aparece só nas
  **marcas cheias**: :00 (negrito) e :30 (esmaecido); :15/:45 viram **linha-guia sem
  texto**. Regra geral `min % 30 === 0` (independe do bloco). Mantém o snap fino sem
  poluir. Verificado: régua alterna "06:00","","06:30","".
- Arquivo: `components/agenda/AgendaGrid.tsx`.

---

## 2026-06-25 — Bloco da agenda 30→15 min nas 3 sedes Christus (produção)

- Com confirmação, gravado `bloco_agenda_min=15` (override por sede sobre o geral=30)
  para DT, Eusébio e Benfica → **snap do arrasto em :00/:15/:30/:45**, casando com as
  tarefas reais de 10–20min, e arredondamento visual mais fiel. Os cards **não
  encolheram** (a escala é por minuto, desacoplada do bloco). Verificado: régua a cada
  15min, cards no tamanho novo. Operação de dados.

---

## 2026-06-25 — Agenda: escala por minuto (desacoplada do tamanho do bloco)

- Cards estavam apertados (~1,6px/min). A escala vertical agora é **por minuto**,
  não por bloco: `alturaBloco = blocoMin × fator` (2,4 normal / 1,4 denso) → ~2,4px/min
  fixo. Tarefa de 20min: 32→**48px**; 30min: 48→72. Efeito colateral bom: trocar o
  `bloco_agenda_min` (ex.: 30→15) passa a mudar **só o snap do arrasto**, não o tamanho
  do card nem a rolagem.
- Arquivo: `app/(app)/rotinas/page.tsx`.

---

## 2026-06-25 — Agenda: tempo ocioso como faixa verde hachurada

- A pedido: o **tempo ocioso** (lacunas dentro do expediente que não são pausa nem
  tarefa) agora aparece como **faixa verde clara hachurada** — sinaliza capacidade
  livre. Calculado por funcionário subtraindo tarefas+pausas de [entrada, saída]
  (mescla os ocupados e pega os buracos); desenhado como `div` absoluta por minuto
  exato (z abaixo de pausas/cards). CSS `.faixa-ocioso`. Legenda da ajuda atualizada
  (verde claro=ocioso, verde escuro=pausa, cinza=fora do turno).
- Arquivos: `components/agenda/AgendaGrid.tsx`, `app/globals.css`, `components/agenda/AjudaAgenda.tsx`.

---

## 2026-06-25 — Conferir ficha: deixar claro que salva o realizado

- A conferência por OMR (`/conferir`) **já** gravava o realizado e marcava a rotina
  como `realizada` (`registrarExecucao` sincroniza o status), mas a tela passava a
  impressão de "só conferir". Ajustada a copy: o texto da página + a dica no botão
  "Salvar realizado" agora explicitam que salvar **marca as tarefas feitas (verdes)
  na agenda** e que reenviar a mesma ficha atualiza (não duplica). Sem mudança de lógica.
- Arquivo: `app/(app)/conferir/page.tsx`.

---

## 2026-06-25 — Performance: gerar/repetir o dia (2min → ~1-2s) + loading

- "Repetir o dia anterior" levava ~2min: `duplicarDia` gravava as ~274 rotinas
  **uma a uma** (await por escrita). `gerarDiaDaRotaPadrao` era pior — fazia
  `ausenteEm` **por item** (274 queries) + escrita 1 a 1.
- Os dois agora: pré-aquecem a checagem de ausência em paralelo (Promise.all
  pelos funcionários únicos) e **gravam em lotes paralelos de 25**. Benchmark no
  Firestore: 100 escritas 8,4s→0,4s (**19×**); ~274 → ~1-2s.
- UX: overlay com o loader "Tetris" (`Carregando`) durante repetir/gerar/salvar
  rota padrão, no lugar do "Repetindo…" discreto.
- Arquivos: `services/rotinasService.ts`, `services/modelosService.ts`,
  `app/(app)/rotinas/page.tsx`.

---

## 2026-06-25 — Limpeza: tarefas de duração 0 na DT (cards espremidos)

- Cards de **duração 0** apareciam espremidos (14px). Eram 4 rotinas: "Descer
  garrafas de café para o cpa" (real, importada sem duração — bug) e "Encerramento
  das atividades" (marcador de fim de turno). Com confirmação:
  - "Descer garrafas" → **10min** (tarefa + 2 rotinas 16:50–17:00 + item do modelo).
  - "Encerramento das atividades" → **removido** da agenda (2 rotinas), do catálogo
    (tarefa t63) e da rota padrão (item de modelo), p/ não voltar ao gerar.
- Verificado: 0 rotinas de duração 0 na DT. Operação de dados; sem mudança de código.

---

## 2026-06-25 — duplicarDia idempotente (guarda contra duplicata exata)

- `duplicarDia` (endpoint "Repetir o dia anterior") agora pula rotina **idêntica**
  já existente no destino (chave `funcionário|tarefa|início`), além do conflito de
  horário que já existia. Fecha a porta no servidor para não reintroduzir as
  duplicatas que infláram a ocupação — independente da versão publicada.
- Os outros caminhos já tinham a mesma guarda: `aplicarModelo` e
  `gerarDiaDaRotaPadrao`. Agora os 3 (gerar/aplicar/duplicar) são idempotentes.
- Arquivo: `services/rotinasService.ts`.

---

## 2026-06-25 — Limpeza: duplicatas de rotinas em 25/06 (ocupação 198%)

- Usuário viu ocupação ~198% (vermelho geral). Diagnóstico: **não era erro de
  cálculo** (fórmula `planejado/jornada` correta; sem deslocamento; 24/06 dava
  76–111%). O dia **25/06** tinha **125 rotinas duplicadas exatas** (mesma
  data|funcionário|tarefa|início) — o dia foi materializado mais de uma vez
  (provável "Gerar o dia" + "Repetir" no Vercel ainda sem o fix de idempotência).
- Com confirmação, removidas as 125 duplicatas (mantendo 1 de cada) nas sedes
  Christus. Verificado: 25/06 DT = 278 rotinas, 0 duplicatas, ocupação 76–111%.
  Operação de dados; sem mudança de código.
- **Atenção:** enquanto o deploy do Vercel estiver atrás dos commits de
  idempotência, gerar/repetir o mesmo dia pode reintroduzir duplicatas.

---

## 2026-06-24 — Agenda: grade estende até a última tarefa (fim do corte)

- A grade ia só até a **maior saída** (`fimGrade` = max saída). Pela regra "pode
  terminar depois da saída", tarefas que terminam após o expediente ficavam
  desenhadas além da última linha e **cortadas embaixo**. Agora o `fimGrade` (e o
  `inicioGrade`) também consideram os `inicio/fim_planejado` das rotinas, então a
  grade engloba sempre a última tarefa. Verificado (firebase, DT 24/06):
  **0 colunas com corte** (todas com folga ≥ 0). Console limpo.
- Arquivo: `components/agenda/AgendaGrid.tsx`.

---

## 2026-06-24 — Agenda: faixas de pausa por minuto exato (fim da colisão)

- O lanche (15min) era pintado na **célula inteira de 30min**, enquanto os cards
  são posicionados por minuto. Aí a tarefa das 09:15 caía no meio da célula e
  ficava **por cima da metade de baixo da faixa de lanche** (sobreposição).
- Agora as faixas de pausa são **divs absolutas com altura pela duração real**
  (lanche 15min = 24px, almoço 90min = 144px), abaixo dos cards. As células de
  fundo só marcam fora-da-jornada. Verificado (firebase, DT 24/06): lanche=24px,
  **0 colisões faixa×card**, rótulo visível. Console limpo.
- Arquivo: `components/agenda/AgendaGrid.tsx`.

---

## 2026-06-24 — Refatoração: rotinas/page decomposto (branch própria)

- Branch `refactor/rotinas-page`. A tela principal tinha **1038 linhas** (acima do
  limite de 1k). Decomposta sem mudar comportamento:
  - `app/(app)/rotinas/useRotinaData.ts`: todos os `useSWR` + derivações puras
    (sedeId, ausentesMap, fonteRepetir, nFaltas, faltamRegistrar, semana).
  - `components/agenda/BarraPassosDoDia.tsx`: a toolbar "Passos do dia".
  - `components/agenda/ModaisRotina.tsx`: os 2 modais (autorizar conflito / duração).
- Os handlers de mutação (otimistas) **ficaram no container** de propósito — são o
  comportamento próprio da tela; um hook com ~20 deps seria pior que o problema.
- `page.tsx` **1038 → 784 linhas**. Verificado no preview (firebase, 24/06): 55
  cards, painéis, toolbar e clique→balão OK, console limpo. (Remover/adicionar não
  testado ao vivo p/ não tocar dado de produção; handlers movidos verbatim.)

---

## 2026-06-24 — Refatoração: AgendaGrid decomposto (revisão de qualidade)

- Revisão de qualidade do código da sessão. O `AgendaGrid.tsx` tinha virado um
  monólito (render de ~480 linhas com merge de runs, card e popover inline).
  **Decomposto sem mudar comportamento**: `lib/agenda.ts` (`agruparRuns` puro),
  `components/agenda/CardRotina.tsx` (o card) e `components/agenda/BalaoDetalhe.tsx`
  (o popover, que agora deriva a exibição do `Run` em vez de um objeto
  pré-formatado). Removidos: mapa redundante `corCategoria`, lógica de remover
  duplicada (agora `removerRun`), e o effect de Esc/scroll migrou pro balão.
- `AgendaGrid` caiu de **698 → 449 linhas**; novos arquivos: CardRotina 138,
  BalaoDetalhe 115, agenda 45. Verificado no preview (firebase, 24/06): 55 cards,
  merge ok, 5 cores de categoria, alça de resize, clique→balão com dados certos,
  Esc fecha, console limpo.
- Pendência anotada (não desta branch): `rotinas/page.tsx` já tem 1038 linhas —
  decompor numa branch própria.

---

## 2026-06-24 — Agenda: card só com o nome + balãozinho de detalhes

- A pedido: o card agora exibe **só o nome da tarefa** (em até 3 linhas, então
  mostra o nome inteiro em vez de truncar). **Clicar** no card abre um
  **balãozinho** (popover) com horário, duração, local, categoria (bolinha de
  cor) e situação, além do botão **Remover**. Fecha no Fechar, no Esc, ao rolar
  ou clicando fora.
- `AgendaGrid`: estado `detalhe` + `LinhaDetalhe`/`ROTULO_STATUS`; conteúdo do
  card reduzido ao nome (`-webkit-line-clamp`); `onClick` abre o popover. Ajuda
  atualizada. Verificado no preview (firebase): clique mostra os dados certos.
- Arquivos: `components/agenda/AgendaGrid.tsx`, `components/agenda/AjudaAgenda.tsx`.

---

## 2026-06-24 — Agenda: escala vertical maior (fim das "fatias finas")

- O "sobreposto/feio" relatado **não era sobreposição** (medido ao vivo: 0
  sobreposições na coluna da Aurilene) — era **escala apertada**: ~1px/min fazia
  tarefas de 20min virarem 18px e as de 10min ~13px, empilhadas e coladas.
- Subimos a escala para ~1.6px/min: `ALTURA_BLOCO_PADRAO` 30→**48** e o toggle de
  densidade 20/30→**30/48**. Agora 20min=30px (nome+horário), 10min=22px (1 linha),
  com separação clara. Piso de altura 11→14. Verificado ao vivo (firebase): 19
  cards da Aurilene, 0 sobreposição, espinhas coloridas por categoria.
- Arquivos: `components/agenda/AgendaGrid.tsx`, `app/(app)/rotinas/page.tsx`.

---

## 2026-06-24 — Categorias subidas para a produção (cor por atividade)

- Com confirmação, gravadas as **8 categorias** (c1–c8: limpeza, higienização,
  coleta, organização, reposição, limpeza terminal, externa, apoio) no Firebase —
  faltavam (o import nunca levou a coleção). Agora a agenda real **colore a
  espinha do card por tipo de atividade** e o filtro "Categoria" funciona.
  Operação de dados; sem mudança de código.

---

## 2026-06-24 — Redesign da agenda: cartões "Partitura" (papel + categoria)

- Saímos do **muro de blocos azuis** para **cartões de papel (marfim) com texto
  em tinta** e uma **espinha colorida à esquerda pela CATEGORIA** da tarefa
  (limpeza, higienização, apoio…). O **status** deixou de ser o preenchimento e
  virou **tom suave do fundo** (realizada=verde claro, não realizada=vermelho
  claro, remanejada=âmbar) + selo. Bem mais leve e escaneável, fiel à marca.
- `AgendaGrid` recebe `categorias` e mapeia `categoria_id→cor`; `ESTILO_STATUS`
  define fundo/espinha/selo. Legenda da ajuda atualizada.
- Verificado em memory: cartões marfim, 5 cores de espinha por categoria, tinta
  escura. **Em produção a cor por categoria ainda não pinta** porque a coleção
  `categorias` nunca foi importada para o Firebase (só existe no seed) — espinha
  cai no azul padrão. Próximo passo: subir as categorias para a produção.
- Arquivos: `components/agenda/AgendaGrid.tsx`, `components/agenda/AjudaAgenda.tsx`,
  `app/(app)/rotinas/page.tsx`.

---

## 2026-06-24 — Intervalos de Eusébio/Benfica inferidos pelas lacunas

- Com confirmação, gravados no Firebase os intervalos de **Eusébio (5) e Benfica
  (4)**, inferidos pelas **lacunas das rotas** (maior folga = almoço; ~15min =
  lanche), já que as planilhas deles não rotulam o almoço. Ex.: Benfica (turno
  13:30–22:30) com almoço 16:00–18:00. Cobertura total agora: **DT 26/26, Eus
  5/5, Ben 4/4** com intervalos. Operação de dados; sem mudança de código.

---

## 2026-06-24 — Intervalos reais da DT aplicados na produção

- Com confirmação explícita, gravados no Firebase os **intervalos reais dos 26
  funcionários da DT** (lanche + almoço + lanche, extraídos das planilhas) —
  substituindo o almoço fixo 12:00–13:00. Eusébio/Benfica mantidos (planilhas não
  expõem o almoço com clareza). Também **apagadas 4 rotinas com início duplicado**
  (ruído do import). Confirmado por leitura (26/26 com intervalos; 0 duplicados).
- Script de carga temporário (parser refinado p/ ignorar "apoio durante o
  intervalo dos alunos" etc.). Operação de dados; sem mudança de código.

---

## 2026-06-24 — Múltiplos intervalos por funcionário (lanches + almoço)

- O funcionário passa a ter **vários intervalos no dia** (2 lanches + almoço, em
  horários próprios), fiel às planilhas Christus — antes era um único intervalo
  fixo. Novo campo `Funcionario.intervalos` (CSV de pares "HH:mm-HH:mm").
- `lib/calculations.ts`: `intervalosDoFuncionario` + `minutosIntervalo`;
  `jornadaLiquidaMin` desconta a soma de todos; `JornadaEfetiva`/`jornadaDoDia`
  carregam `intervalos`. `lib/validations.ts`: bloqueio de alocação checa TODOS
  os intervalos. `AgendaGrid`: desenha uma faixa por intervalo, rotulada
  **Almoço** (≥45min) ou **Lanche**. Fallback p/ o intervalo único quando o
  campo não existe.
- Seed (memory) dos 4 Christus DT com os intervalos reais. Verificado: Aurilene
  mostra Lanche/Almoço/Lanche e jornada líquida cai p/ 8h (600−120). Console limpo.
- **Pendente:** reimportar os intervalos reais de TODOS os funcionários na
  produção (Firebase) + limpar 2 rotinas com início duplicado — com confirmação.
- Arquivos: `types/Funcionario.ts`, `lib/schema.ts`, `lib/calculations.ts`,
  `lib/validations.ts`, `components/agenda/AgendaGrid.tsx`, `lib/memoryStore.ts`.

---

## 2026-06-24 — Agenda: bloco mesclado vira 1 card (sem linhas internas)

- Refino da mescla: tarefas iguais e contíguas agora viram **um card único**
  (altura cheia, borda única) em vez de fatias sobrepostas — some o efeito de
  "linhas atravessando" o rótulo. `runs` por funcionário; cada run = 1 card com
  nome + horário + duração do bloco. Blocos de fatia única mantêm arrastar/
  redimensionar; blocos mesclados (multi-fatia) não redimensionam e o × remove
  todas as fatias do bloco. Rotinas seguem individuais por baixo.
- Verificado em produção (Tamires: 22 rotinas → **16 blocos, 0 sobreposições**).
- Arquivo: `components/agenda/AgendaGrid.tsx`.

---

## 2026-06-24 — Agenda: blocos mesclados (tarefas iguais e contíguas)

- Depois do print da Tamires (Benfica): tarefas iguais repetidas em sequência
  (ex.: "Limpeza entrada e caramanchão" 4× de 5–15 min) viravam várias barrinhas
  de ~10px com texto espremido. Agora **tarefas iguais e contíguas** (fim de uma
  = início da próxima) se **mesclam num bloco visual único**: o nome e o horário
  do bloco inteiro aparecem **uma vez**, as fatias seguintes ficam sem texto e sem
  borda de topo (vira um bloco só). As rotinas seguem individuais por baixo
  (leitura OMR/realizado intactas).
- Também: card com `box-sizing: border-box` (altura exata), piso mínimo 11px, e
  a alça de redimensionar só em blocos de fatia única.
- Verificado em produção (Tamires, 22 rotinas → 16 rótulos + 6 continuações):
  coluna limpa, sem barrinhas sobrepostas. Console limpo.
- Arquivo: `components/agenda/AgendaGrid.tsx`.

---

## 2026-06-24 — Agenda: cards por tempo exato (fim da sobreposição)

- **Correção da coluna "empilhada"** (ex.: Tamires/Benfica): rotas finas de
  5–15 min se sobrepunham porque o card era desenhado pelo **bloco visual de
  15 min** (mín. 1 bloco). Agora o card usa a **altura/posição por tempo real**
  (`tempo_previsto_min`), então tarefas curtas consecutivas **encaixam** sem
  sobrepor. Verificado na produção (Benfica, 62 cards): de coluna toda sobreposta
  → 2 sobreposições de 1–5px (resíduo de tarefas < 8 min com piso de clicabilidade).
- Conteúdo do card **adapta à altura**: curto = só o nome; médio = + horário;
  alto = + local. Tooltip mostra o detalhe completo.
- Cabeçalho da coluna com **tooltip de nome completo + jornada**; **linhas de
  hora** reforçadas (ajuda a alinhar entre colunas).
- Arquivo: `components/agenda/AgendaGrid.tsx`.

---

## 2026-06-24 — Removido placeholder "Beltrano" da produção

- Com confirmação explícita, apagado do Firebase o funcionário **Beltrano**
  (`christus_eus_f1`) — placeholder da aba "MODELO" do Eusébio que vazou na
  importação — junto com suas 17 rotinas e 17 itens de rota padrão. Eusébio fica
  com 5 funcionários reais. Operação de dados; sem mudança de código.

---

## 2026-06-24 — Seed só com exemplo real + visual da agenda melhorada

- **Seed limpo:** removidas as sedes fictícias de demonstração (Aldeota, Sede DT,
  Sede Centro) e seus funcionários/locais/tarefas/rotinas/eventuais/qualificações/
  ausências do `lib/memoryStore.ts`. O modo memory agora traz só o **catálogo
  global** (categorias, requisitos, parâmetros) + o **exemplo real Christus DT**.
- **Agenda — visualização:** (1) **× e alça** de redimensionar só aparecem no
  **hover/foco** (cards limpos quando o dia está cheio); (2) card com **listra de
  status** à esquerda (4px) + borda/sombra mais nítidas; (3) **tooltip** com nome
  completo no hover (já existia, mantido); (4) novo **toggle de densidade**
  ("⊖ Compactar / ⊕ Expandir") que reduz a altura do bloco (30→20px) pra ver o
  dia inteiro com menos rolagem.
- `AgendaGrid` ganhou prop `alturaBloco` (export renomeado p/ `ALTURA_BLOCO_PADRAO`).
- Verificado em produção (Benfica, 62 cards): × oculto sem hover, listra 4px,
  toggle 21→13px, console limpo.
- Arquivos: `lib/memoryStore.ts`, `components/agenda/AgendaGrid.tsx`,
  `app/(app)/rotinas/page.tsx`, `app/globals.css`.

---

## 2026-06-24 — Rotas padrão das sedes Christus ativadas em produção

- Com confirmação explícita, definidas as **rotas padrão das 3 sedes Christus**
  no Firebase de produção (via API `/api/modelos` com `padrao+com_duracao`, a
  partir do dia 24/06): christus_dt (278 itens), christus_eus (108), christus_ben
  (62). Confirmado por leitura. Agora "⚡ Gerar o dia" funciona nessas sedes no ar.
- Reversível pelos `sede_id` christus_*. Sem mudança de código.

---

## 2026-06-24 — Rota padrão + "Gerar o dia" (rotina adaptativa)

- A rotina deixa de ser só montada à mão: cada sede pode ter uma **rota padrão**
  e a agenda **gera o dia em 1 clique** a partir dela — o supervisor só revisa as
  exceções (que os painéis já mostram). Reusa quase tudo que já existia.
- **Rota padrão** (estende `modelos_rotina`): novos campos `padrao` (um por sede)
  e `duracao_min` (snapshot fiel da duração). `salvarModelo` aceita
  `{padrao, comDuracao}` e desmarca o padrão antigo; novo `getRotaPadrao`.
- **Geração** (`gerarDiaDaRotaPadrao`, `POST /api/rotinas/gerar`): reproduz a rota
  **fielmente** (tempo exato gravado — não re-encaixa na grade de 15 min, o que
  criava sobreposições em rotas de 5/10 min), **idempotente** (não duplica) e
  **adaptativa** (pula ausentes, folga pela escala e tarefas `depende_calendario`
  fora do período letivo).
- **UI** (`app/(app)/rotinas/page.tsx` + `ModalPlanejamento`): botão "⚡ Gerar o
  dia da rota padrão" + sugestão no dia vazio; "★ Salvar como rota padrão";
  checkbox no modal; cache de modelos revalidado.
- Verificado em memory (sede Christus DT, 44 itens): gerar = 44/0; 2ª vez = 0/44
  (idempotente); 0 sobreposições; tempos idênticos ao dia de origem; sábado pula
  por escala. Build/console limpos. OMR/fichas intactos (geometria não muda).
- **Falta o bootstrap em produção**: definir a rota padrão das 3 sedes Christus
  no Firebase (1 clique por sede ou script) — será feito com confirmação.
- Arquivos: `types/ModeloRotina.ts`, `lib/schema.ts`, `services/modelosService.ts`,
  `app/api/rotinas/gerar/route.ts` (novo), `app/api/modelos/route.ts`,
  `app/(app)/rotinas/page.tsx`, `components/agenda/ModalPlanejamento.tsx`,
  `docs/02-modelo-de-dados.md`.

---

## 2026-06-24 — Importação completa dos 3 campi Christus no Firebase

- A pedido (confirmação explícita), importados **todos os 3 campi** para o
  Firestore de produção (`ociosidade-88ce4`): **3 sedes, 23 locais, 36
  funcionários, 337 tarefas, 448 rotinas** (data de hoje). Substitui a carga
  parcial anterior (christus_* antigos foram apagados antes).
  - Christus — Dionísio Torres: 26 funcionários / 278 rotinas
  - Christus — Eusébio: 6 funcionários / 108 rotinas
  - Universidade Christus — Benfica: 4 funcionários / 62 rotinas
- Parser one-off (Python) leu os 2 layouts das planilhas (DT com setor/POP;
  Eusébio/Benfica com "FUNCIONÁRIO:"/m²); detecta a coluna de horário
  dinamicamente. Gênero ausente em Eusébio/Benfica ficou **vazio** (sem chutar)
  e anotado em observações. Escrita direta (sem validação/histórico).
- **Reversível**: todos os ids têm prefixo `christus_` → dá para apagar tudo.
  Scripts de carga foram temporários (não versionados).
- Sem mudança de código — registro de operação de dados.

---

## 2026-06-24 — Exemplo Christus DT carregado no Firebase de produção

- A pedido (e com confirmação explícita), os registros de exemplo **`christus_*`**
  foram gravados **direto no Firestore de produção** (`ociosidade-88ce4`) via
  `firebase-admin` (service account do `.env`): **1 sede, 4 locais, 4 funcionários,
  33 tarefas, 44 rotinas** (data 2026-06-24). Confirmado por leitura de volta.
- Escrita **direta** (script one-off, igual ao seed): não passou por validações
  de agenda nem gerou histórico/auditoria. **Reversível** — todos os ids têm
  prefixo `christus_`; dá para apagar com um script de limpeza quando quiser.
- O script de carga foi temporário (não versionado). Mesma origem dos dados do
  seed em `lib/memoryStore.ts`.
- Sem mudança de código nesta entrada — é registro de uma operação de dados.

---

## 2026-06-24 — Ficha com linhas dinâmicas + exemplo real Christus DT no banco

- **Ficha dinâmica:** o espaçamento das linhas de tarefa agora é função do total
  (folgado com poucas, comprimido com muitas) — `deltaTarefas(n)`/`tarefaY(i,n)`
  em `lib/fichaGeometria.ts`, usados pelo gerador (`services/fichaPdf.ts`) E pelo
  leitor (`lib/omr.ts`). Resolve o caso de fichas com ~20 tarefas (antes só ~12
  cabiam). Verificado: ficha de **19 tarefas** cabe numa folha A4.
- **Exemplo real no banco (demo/memory):** nova sede **"Christus — Dionísio
  Torres"** com 4 funcionários reais extraídos da planilha (Aurilene 19 tarefas,
  Naiane pedagogia, Do Vale coleta, Orlando pintura/plantão), 4 locais (setores),
  33 tarefas e 44 rotinas no dia. Gerado a partir do `.xlsx` via script (one-off)
  e inserido no `lib/memoryStore.ts`.
- **OMR validado na carga real:** gabarito da Aurilene (19 tarefas) lido 19/19 +
  4/4 EPIs, QR ok, 0 revisar — leitura bate com a impressão na densidade alta.
- PDFs em Downloads: `Fichas-Christus-DT.pdf` e `-Gabarito.pdf`.
- Arquivos: `lib/fichaGeometria.ts`, `services/fichaPdf.ts`, `lib/omr.ts`,
  `lib/memoryStore.ts`.

---

## 2026-06-22 — Estudo das rotas reais Christus (docs/12)

- Analisadas 3 planilhas de rota ASG (DT, Eusébio, Benfica): **37 rotas, 500+
  linhas-tarefa**. Novo `docs/12-estudo-rotas-christus.md` consolida os padrões.
- Confirmam o modelo atual (granularidade fina, presença/plantão, apoio
  não-limpeza, periodicidade, deslocamento) e trazem 3 insumos novos: **POP**
  (padrão de procedimento A–G, legenda inferida — confirmar com a DAC), **m² por
  local** (Benfica — valores a validar) e **regras periódicas/condicionais** (OBS:
  mensal, por dia da semana, entrada condicional).
- Achado importante: os **3 arquivos têm layouts diferentes** (offset de coluna,
  campos distintos) → um importador precisa ser afinado ao layout, tratado como
  projeto próprio (testar em memory). Só estudo/documentação — nada de código.
- Arquivo: `docs/12-estudo-rotas-christus.md` (novo).

---

## 2026-06-22 — Onda 5 marcada como concluída (docs + tela "Da ata")

- `docs/08`: Onda 5 passou de 🟡 parcial → ✅ **feito** (parte de produto:
  cadastro de grupo/tipo + visão agregada `/panorama`); RH registrado como
  **fora do sistema** (decisão de direção, não é item de dev).
- Tela **`/da-ata`** atualizada: "visão agregada por grupo" virou **entregue**
  (aponta o Panorama) e a confirmação por ficha/OMR ganhou a nota de **validado
  em scan real**. Placar agora: **20 entregue · 0 parcial · 4 decisão** (24).
- Sem mudança de código de produto — só docs/conteúdo da tela.
- Arquivos: `docs/08-plano-evolucao.md`, `app/(app)/da-ata/page.tsx`.

---

## 2026-06-22 — Panorama de sedes (visão agregada — Onda 5)

- Novo painel **`/panorama`** (menu Painéis): agrega ocupação e ociosidade de
  **todas as sedes**, agrupando por **grupo** (ex.: "Centro"/"Sul") ou por
  **tipo de sede** (educação infantil, escola, faculdade…). Por grupo mostra:
  ocupação média (ponderada por funcionário, com cor de classificação),
  ociosidade prevista total, nº de sobrecarga, barras de ocupação por sede e uma
  dica de remanejo (sede com mais folga × mais cheia).
- Só **leitura** — reusa `jornadaLiquidaMin`/`classificarOcupacao` e os endpoints
  existentes (`/api/sedes|funcionarios|rotinas|parametros`); não toca em dados de
  pessoas nem muda cálculo. Sedes sem planejamento no período aparecem como "—".
- Fecha a parte de produto da **Onda 5** (visão agregada). A discussão jurídica
  de atributos de RH segue **fora do sistema**, por decisão de direção.
- Verificado em memory: agrupou Centro/Sul e Faculdade/Escola/Educação infantil,
  métricas corretas, console limpo.
- Arquivos: `app/(app)/panorama/page.tsx` (novo), `components/AppShell.tsx`.

---

## 2026-06-22 — OMR validado em scan real (fecha a Onda 4)

- Teste de ponta a ponta com **scan real**: ficha impressa, preenchida à mão e
  fotografada (celular, imagem torta 1070×1500). O leitor `lib/omr.ts` rodado
  sobre a foto **acertou tudo**: QR decodificado (`ORK1|sede_aldeota|...|f1`),
  **12 tarefas + 10 EPIs** lidos corretamente, alinhamento pelos fiduciais ok.
- **Limiar 0,12 confirmado**: pegou até marcas fracas; os 2 traços mais fininhos
  (1 tarefa + 1 EPI) foram lidos como marcados mas sinalizados **"revisar"** —
  comportamento desejado (não chuta, pede conferência humana).
- Recomendação de uso: orientar a equipe a fazer **X cheio dentro da caixa**
  (ponto/risco fino cai em "revisar").
- `docs/08`: Onda 4 (confirmação por ficha/OMR) passou de 🟡 parcial → ✅ **feito**,
  com o parágrafo atualizado para o que foi entregue de fato (PDF + leitor TS no
  navegador, sem serviço externo). Sem mudança de código — só validação e docs.

---

## 2026-06-22 — Ficha ocupa a folha A4 inteira (+ área de observações)

- O cartão da ficha passou a ocupar **a folha A4 inteira** (antes terminava no
  meio, com vão branco embaixo — ficava feio). `CARD.yBot` desceu de 250 → 42 e
  os fiduciais de baixo acompanharam (`FID.BR/BL` → y56).
- Conteúdo redistribuído ao longo da página: tabela de tarefas no topo (linhas
  um pouco mais espaçadas, `TAREFA.delta` 21→24), **bloco de EPIs mais embaixo**
  (`EPI.linha0` 388→350), nova área **"Observações / ocorrências do dia"** com
  linhas para anotar preenchendo o rodapé, e **assinaturas na base** (`yBot+44`).
- Geometria é fonte única: o leitor OMR (`lib/omr.ts`) acompanhou os fiduciais e
  as caixas automaticamente (homografia agora usa cantos mais distantes — leitura
  até mais robusta).
- Verificado por imagem: ficha curta (2 tarefas) e ficha cheia (12 tarefas + 10
  EPIs) — ambas preenchem a folha sem colisões e sem vão branco no fim.
- Arquivos: `lib/fichaGeometria.ts`, `services/fichaPdf.ts`.

---

## 2026-06-22 — Ficha: bloco de EPIs em 2 colunas + mais EPIs no exemplo

- O bloco de EPIs da ficha virou **2 colunas** (cabe ~10 EPIs sem bater nas
  assinaturas; antes só ~5 em coluna única). Geometria via novo helper
  `epiPos(i)` em `lib/fichaGeometria.ts` (fonte única) — usado pelo **gerador**
  (`services/fichaPdf.ts`) E pelo **leitor OMR** (`lib/omr.ts`), que continuam
  alinhados por construção.
- Dados de exemplo enriquecidos: de 1 para **8 EPIs** no catálogo (luvas, máscara
  PFF2, botas, avental, óculos, touca, luvas de raspa, protetor auricular),
  ligados às tarefas do funcionário-exemplo — a ficha de exemplo agora lista 8.
- Verificado: ficha-gabarito gerada (`?marcar=todas`) renderizada em imagem
  mostra os 8 EPIs em 2 colunas, todos marcados; ordem da tela Conferir bate com
  a do gerador (rotinas por horário + união em ordem). EPI não bloqueia alocação
  (`validations.ts:121`), então ligar EPIs às tarefas é seguro.
- Arquivos: `lib/fichaGeometria.ts`, `services/fichaPdf.ts`, `lib/omr.ts`,
  `lib/memoryStore.ts`.

---

## 2026-06-19 — Removida a cortina de entrada

- A animação de cortina ao logar foi **removida** (decisão do time). O login
  continua indo direto para `/inicio`, sem transição.
- Apagado `components/CortinaEntrada.tsx`; removidos o uso no `AppShell`, o
  bloco CSS `.cortina-*` em `globals.css` e o flag `sessionStorage` no login.
- Arquivos: `components/AppShell.tsx`, `app/login/page.tsx`, `app/globals.css`,
  `components/CortinaEntrada.tsx` (excluído).

---

## 2026-06-19 — Cortina com cara de teatro (bandô drapeado)

- A cortina de entrada ganhou um **bandô (sanca) com swags curvos no topo** —
  a assinatura visual da cortina de teatro — desenhado em SVG (curvas de
  verdade), que **sobe** (`translateY`) ao abrir, enquanto as laterais franzem
  para os lados.
- Laterais ganharam **brilho curvo (sheen)** e **sombra de drapeado** na borda
  interna (radial-gradients) para tirar o aspecto chapado; barra inferior agora
  **reta** (encosta no "chão"), em vez do serrilhado que parecia renda.
- Detalhe técnico: o `<svg>` do bandô vai dentro de um `<div>` wrapper porque,
  com `viewBox`, o SVG tende a se dimensionar pela proporção e não preenchia a
  largura toda; o div dimensiona certo e o svg preenche 100%×100%.
- Arquivos: `app/globals.css` (`.cortina-*`), `components/CortinaEntrada.tsx`.

---

## 2026-06-19 — Cortina mais suave (veludo que franze)

- Refino da cortina de entrada para um gesto mais macio e menos rígido:
  removido o fio dourado reto do centro (agora um vinco suave por gradiente),
  **barra inferior ondulada** em vez de reta (máscara radial), pregas de veludo
  mais sutis, e ao abrir a cortina **franze para os lados** (`scaleX`) enquanto
  desliza — com easing mais lento e macio (1,8s, `cubic-bezier(0.3,0.02,0.12,1)`).
- Arquivos: `app/globals.css` (`.cortina-*`), `components/CortinaEntrada.tsx` (tempo).

---

## 2026-06-19 — Cortina de teatro abre ao entrar (pós-login)

- Toque lúdico no tema "Partitura": ao logar, uma **cortina de veludo amaranto**
  cobre a tela e **abre deslizando para os lados**, revelando a tela inicial.
- Como funciona: o login marca `sessionStorage["ork:cortina"]` e manda para
  `/inicio`; o componente `CortinaEntrada` (montado no `AppShell`) lê o flag no
  mount, desenha as duas metades fechadas, dá um beat e as desliza para fora
  (transição de 1,35s), depois se desmonta. Roda **uma vez por login** e
  **respeita `prefers-reduced-motion`** (não anima).
- Login agora vai para `/inicio` (era `/rotinas`) — coerente com a tela inicial
  orientadora.
- Arquivos: `components/CortinaEntrada.tsx` (novo), `components/AppShell.tsx`,
  `app/login/page.tsx`, `app/globals.css` (estilos `.cortina-*`).

---

## 2026-06-19 — Tela "Da ata ao sistema" (transparência para a direção)

- Nova tela **`/da-ata`**: painel que mostra, lado a lado, cada ponto levantado
  na reunião de alinhamento (16/06/2026) e na pré-análise **× o que o Orkestria
  faz em resposta**, com selo de status (Entregue · Parcial · Decisão/cautela) e
  placar no topo (24 pontos: 19 entregues, 1 parcial, 4 decisão/cautela).
  Conteúdo fiel a `docs/08` e `docs/09` — sem inventar; pendências e decisões em
  aberto ficam explícitas.
- 10 blocos: cálculo de tempo, previsto/realizado, criticidade, faltas/remanejo,
  serviços eventuais, ociosidade por sede, conformidade/EPI, confirmação por
  ficha/OMR, calendário acadêmico e produtividade/dados sensíveis.
- **Acesso:** item "Da ata ao sistema" no menu Sistema + atalho na tela Início.
- Arquivos: `app/(app)/da-ata/page.tsx` (novo), `components/AppShell.tsx`,
  `app/(app)/inicio/page.tsx`.

---

## 2026-06-19 — Passos do dia inteligentes + favicon novo

- **Passos inteligentes** na faixa da agenda: **Faltas** ganha destaque (âmbar)
  e contagem quando há ausências no dia; **Registrar o realizado** vira botão
  primário com a contagem de tarefas ainda não lançadas (`N a registrar`), e
  vira "✓ Realizado lançado" quando tudo já foi lançado. Usa um novo SWR
  `/api/execucoes?de&ate` para saber o que falta.
- **Dedup:** removido o "🖨 Fichas" da barra de filtros (agora só na faixa).
- **Favicon novo** (`app/icon.svg`): tile evergreen + O amaranto + 3 barras
  marfim ascendentes (símbolo do Orkestria), sem a batuta que poluía no tamanho
  pequeno.

**Verificado (DATA_SOURCE=memory):** build/lint ok; faixa mostra "⚠ Faltas (1)"
(ausência do dia) e "✅ Registrar o realizado (3)" em destaque (3 rotinas sem
execução). Console limpo. Screenshot do favicon não capturou (timeout do
ambiente) — geometria conferida; visível no painel de preview. `.env` restaurado.

**Arquivos:** `app/(app)/rotinas/page.tsx`, `components/agenda/FiltersBar.tsx`,
`app/icon.svg`.

---

## 2026-06-19 — Faixa "Passos do dia" na agenda

Reúne o fluxo diário do supervisor numa linha só, no topo da agenda (modo dia):
- **↺ Repetir o dia anterior (DD/MM)** — só aparece quando há dia anterior com
  rotina (o botão de 1 clique já existente).
- **⚠ Faltas (N)** — link para Ausências, com a contagem de ausentes do dia.
- **🖨 Imprimir fichas** — abre o PDF (data/sede atuais).
- **✅ Registrar o realizado** — link para Acompanhamento.
- **❔ Como usar** — a ajuda da agenda.
No modo semana, mostra só a ajuda.

**Verificado (DATA_SOURCE=memory):** build/lint ok; a faixa renderiza com
"Faltas (1)" (ausência do dia), e os links apontam para /ausencias,
/api/fichas/pdf?data&sede e /acompanhamento; console limpo. `.env` restaurado.

**Arquivos:** `app/(app)/rotinas/page.tsx`.

---

## 2026-06-19 — Dia a dia do supervisor: "Repetir o dia anterior" em 1 clique

**Contexto:** o supervisor montou que a rotina **quase sempre se repete**. O
"Duplicar / Modelos" existente é completo mas pesado para o uso diário. Foco no
atalho de todo dia.

**O que mudou (`app/(app)/rotinas/page.tsx`):**
- **Botão "↺ Repetir o dia anterior (DD/MM)"** na barra de ação da agenda:
  copia, num clique, as tarefas do **último dia com rotina** (antes da data
  atual, da sede) para o dia aberto — reusa `POST /api/rotinas/duplicar`
  (conflitos pulados). A data-fonte sai do `historico` já carregado.
- **Aviso de "dia vazio"**: quando o dia não tem rotina e existe um dia anterior
  com rotina, um painel convida a repetir ("Dia ainda vazio… copiar o dia
  anterior — DD/MM · N tarefas").

**Verificado (DATA_SOURCE=memory):** build/lint ok; em 20/06 (vazio), o aviso e
o botão apareceram apontando 19/06 (3 tarefas); ao clicar, **3 tarefas copiadas**
para 20/06 e o aviso sumiu. Console limpo. `.env` restaurado.

**Próximo (mesmo tema, se quiser):** deixar mais à mão os outros passos diários
que o supervisor citou — tratar faltas/ausências, imprimir fichas (já no botão
🖨) e registrar o realizado.

**Arquivos:** `app/(app)/rotinas/page.tsx`.

---

## 2026-06-18 — Usabilidade: tela Início, primeiros passos/telas vazias e ajuda da agenda

Três melhorias de "mais fácil e intuitivo" (escolhidas pelo usuário):

- **Tela Início** (`/inicio`, server component): saudação com o nome, atalhos
  grandes (Rotina do dia, Conferir ficha, Dashboard, Acompanhamento) e um guia
  **"Comece por aqui"** (Sede → Local → Tarefa → Funcionário → Montar a rotina),
  cada passo linkado. O pós-login e o logo agora apontam para `/inicio` (antes
  caía direto na agenda). Item "Início" no menu Operação. Hover nos cartões
  (`globals.css`).
- **Telas vazias acolhedoras** (no `CrudManager`, cobre todos os cadastros):
  sem dados → convite + botão "criar o primeiro"; busca sem resultado →
  "Nada encontrado para …". Prop `vazio` com mensagens sob medida em Sedes,
  Locais, Tarefas e Funcionários.
- **Ajuda da agenda** (`components/agenda/AjudaAgenda.tsx`): botão "❔ Como usar"
  na tela de rotinas abre um modal com legenda — montar/mover/redimensionar,
  blocos de 15 min, cores do card, ocupação/ociosidade, coluna bloqueada e o
  painel "Ficou de fora hoje".

**Verificado (DATA_SOURCE=memory):** build/lint ok; Início renderiza saudação +
atalhos + passos; modal de ajuda abre com todas as seções; busca vazia mostra a
mensagem amigável; console limpo. `.env` restaurado.

**Arquivos:** `app/(app)/inicio/page.tsx` (novo), `app/(app)/page.tsx` (redirect),
`components/AppShell.tsx`, `components/CrudManager.tsx`,
`components/agenda/AjudaAgenda.tsx` (novo), `app/(app)/rotinas/page.tsx`,
`app/(app)/{sedes,locais,tarefas,funcionarios}/page.tsx`, `app/globals.css`.

---

## 2026-06-18 — Fechamento: campo de EPI no realizado, idempotência e remoção da ficha HTML

Fecha as 3 pendências do fluxo da ficha:

- **Campo próprio de EPIs no realizado:** `ExecucaoRealizada.epis_confirmados`
  (CSV de nomes) + coluna no `SCHEMA`. A tela Conferir passa a enviar os EPIs
  confirmados nesse campo (antes iam na observação). `registrarExecucao`
  normaliza para "" quando não informado (Acompanhamento não envia).
- **Idempotência:** `registrarExecucao` virou **upsert por (rotina, data)** —
  reenviar a mesma ficha ATUALIZA a execução em vez de duplicar. Beneficia
  também o Acompanhamento.
- **Removida a página HTML** `app/(app)/rotinas/imprimir` (substituída pelo PDF
  de layout fixo; já estava sem link).

**Verificado (DATA_SOURCE=memory):** build/lint ok; 2 POSTs idênticos para r1 →
**1 execução** (sem duplicar) com `epis_confirmados="Luvas nitrílicas"`; console
limpo. `.env` restaurado.

**Arquivos:** `types/ExecucaoRealizada.ts`, `lib/schema.ts`,
`services/execucoesService.ts`, `app/(app)/conferir/page.tsx`, removido
`app/(app)/rotinas/imprimir/page.tsx`.

---

## 2026-06-18 — Ficha do app vira PDF de layout fixo (geometria unificada com o leitor)

**Contexto:** a ficha do app era HTML (`/rotinas/imprimir`), com geometria que
não casava exatamente com o leitor OMR (calibrado no PDF de exemplo). Para a
leitura ser 100% confiável a partir das fichas impressas pelo sistema, a ficha
passou a ser **PDF de layout fixo gerado no servidor**, usando as MESMAS
constantes do leitor.

**O que mudou:**
- **`lib/fichaGeometria.ts`** (novo): fonte ÚNICA da geometria (cartão,
  fiduciais, coluna "Feito", bloco de EPIs). `lib/omr.ts` foi refatorado para
  importar daqui — gerador e leitor nunca mais divergem.
- **`services/fichaPdf.ts`** (novo): gera o PDF com **pdf-lib** (uma página por
  funcionário com rotina no dia) — fiduciais, QR (`qrcode`), logo recortado,
  tabela com a caixa "Feito" no x/linha exatos, EPIs no rodapé, assinaturas.
  Aceita `marcarTodas` (gabarito de calibração).
- **`/api/fichas/pdf`** (novo): `GET ?data&sede` → PDF (`Content-Type:
  application/pdf`). `&marcar=todas` = gabarito de teste.
- Botão **🖨 Fichas** (FiltersBar) agora abre o PDF, não mais a página HTML.
- Novas deps: **pdf-lib**, **qrcode** (+ @types/qrcode).

**Verificado (DATA_SOURCE=memory):** gerei a ficha PELO APP (curl com sessão) em
2 versões e li com o leitor (determinístico): **gabarito → tudo marcada**
(tarefas+EPI), **normal → tudo vazia**; QR lido. Prova de que cada caixa
desenhada cai exatamente onde o leitor mede. Build/lint ok; `.env` restaurado.

**Notas:** a página HTML `/rotinas/imprimir` ficou sem link (substituída pelo
PDF) — pode ser removida depois. Falta: campo próprio p/ EPIs no realizado e
idempotência ao salvar.

**Arquivos:** `lib/fichaGeometria.ts` (novo), `lib/omr.ts`,
`services/fichaPdf.ts` (novo), `app/api/fichas/pdf/route.ts` (novo),
`components/agenda/FiltersBar.tsx`, `package.json`.

---

## 2026-06-18 — Conferir ficha: grava o realizado (fecha o ciclo) + leitura mais limpa

**Gravar o realizado:** o botão "Salvar realizado" na tela Conferir ficha agora
grava de verdade — uma `execucao_realizada` por rotina, reusando
`POST /api/execucoes` (`registrarExecucao`, que também atualiza o status da
rotina). Marcada → `conforme_planejado` (tempo = previsto); não marcada →
`nao_realizada` com justificativa automática ("Não confirmada na ficha (leitura
OMR)"). Os **EPIs** (sem campo próprio no schema) vão na `observacao`
("[Confirmado via ficha/OMR] · EPIs usados: …").

**Leitura mais limpa:** removidos os `%` e o "linha N" do corpo (eram ruído de
diagnóstico) — % só no tooltip. Tabela casada: Horário · Tarefa · Feito
(feito/não + selo "revisar" só em marca fraca). Leitura bruta (ficha sem
rotinas): contagem + chips numerados verde/cinza.

**Verificado (DATA_SOURCE=memory):** gerei uma ficha apontando para f1 (Maria,
2 rotinas hoje), marquei a tarefa 1 e o EPI, e "Salvar" → 2 execuções gravadas
(r1 conforme_planejado/80min, r2 nao_realizada/0), status das rotinas atualizado
(t1 realizada, t2 não realizada), EPI na observação. Build/lint ok, console
limpo. `.env` restaurado.

**Pendente:** unificação de geometria (ficha do app como PDF de layout fixo,
casando 100% com o leitor); campo próprio p/ EPIs no realizado (hoje na
observação); evitar regravar (idempotência) se salvar a mesma ficha 2×.

**Arquivos:** `app/(app)/conferir/page.tsx`.

---

## 2026-06-18 — OMR lê os EPIs (bloco no rodapé) + EPIs movidos para o rodapé na ficha

**Contexto:** o leitor lia só a coluna "Feito" das tarefas; faltavam os EPIs.
Os EPIs ficavam inline no topo (posições variáveis, difíceis de localizar). A
pedido, foram para o **rodapé** (aproveita o espaço em branco e dá posição fixa).

**O que mudou:**
- **`lib/omr.ts`** + **`omr-service/reader.py`**: nova geometria do bloco de
  EPIs (coluna fixa, `EPI_X=76`, `EPI_LINHA0=382`, `EPI_DELTA=18`) e leitura dos
  EPIs igual às tarefas. `lerFicha` aceita `numEpis` (determinístico) e retorna
  `epis: []`.
- **`app/(app)/conferir/page.tsx`**: deriva os EPIs do dia (união dos requisitos
  tipo `epi` das tarefas), lê com `numTarefas`+`numEpis` e mostra um bloco
  **"EPIs utilizados"** editável (com flag "revisar").
- **`app/(app)/rotinas/imprimir`**: os EPIs saíram do topo e viraram um bloco
  **"EPIs utilizados (marque o que usou)"** no rodapé, antes das assinaturas.
- Novo PDF de exemplo gerado em Downloads com os EPIs no rodapé.

**Verificado (DATA_SOURCE=memory):** build/lint ok; gerei uma ficha de teste com
marcas conhecidas (tarefas 1,3,6 + EPI 1) e rodei o leitor TS no navegador em
modo determinístico — leu tarefas `1:X 2:- 3:X 4:- 5:- 6:X 7:- 8:-` e **EPI
`1:X`**, exato. `.env` restaurado.

**Pendente:** gravar `execucoes_realizadas`; e a unificação de geometria
ficha-do-app × leitor (hoje o leitor casa com o PDF de exemplo; a ficha HTML do
app é visualmente igual mas a leitura fina exige uma geometria única — ideal:
ficha gerada como PDF de layout fixo).

**Arquivos:** `lib/omr.ts`, `omr-service/reader.py`,
`app/(app)/conferir/page.tsx`, `app/(app)/rotinas/imprimir/page.tsx`.

---

## 2026-06-18 — Leitor OMR no NAVEGADOR (TypeScript) + tela "Conferir ficha"

**Contexto:** decidido manter tudo no Vercel (sem serviço externo). Portei o
leitor OMR do Python para **TypeScript rodando no navegador** e criei a tela de
upload. O `omr-service/` Python continua como referência/calibração.

**O que mudou:**
- **`lib/omr.ts`** — porte 1:1 do leitor: cinza + Otsu, detecção dos 4 fiduciais
  por **componentes conectados** (escolhendo os 4 pontos extremos — robusto ao
  cartão não preencher a imagem), **homografia** (PDF→pixel) e medição da tinta
  de cada caixa. QR via **jsQR** (nova dep). Sem WASM/serviço externo.
- **`app/(app)/conferir/page.tsx`** — sobe/fotografa a ficha → canvas → `lib/omr`
  lê QR + caixas → casa com as `rotinas_planejadas` do dia (ordenadas) e mostra
  o realizado **editável** (com flag "revisar" para marca fraca). Sem casamento
  (QR sem rotinas) mostra a leitura bruta para diagnóstico.
- Menu: **Operação → Conferir ficha**.

**Verificado (DATA_SOURCE=memory):** build/lint ok; carreguei uma das fichas
reais escaneadas (Elenice) no navegador → o leitor TS deu **8 caixas · 6
marcadas · 1 a revisar**, idêntico ao Python e ao visual (inclusive sinalizando
o ponto fraco de 16%). QR lido. `.env` restaurado.

**Pendente:** gravar o realizado (`execucoes_realizadas`) — botão "Salvar (em
breve)"; e validar o **casamento QR→rotinas** com dados reais (o QR de exemplo
F001 não existe nos dados de memória).

**Arquivos:** `lib/omr.ts` (novo), `app/(app)/conferir/page.tsx` (novo),
`components/AppShell.tsx`, `package.json` (+jsqr).

---

## 2026-06-18 — Leitor OMR (Python/OpenCV) das fichas — protótipo validado

**Contexto:** o usuário imprimiu as fichas de exemplo, marcou à mão de vários
jeitos (X, tique, risco, ponto, preenchido, vazias) e mandou escaneado
(CamScanner, 4 fichas). Objetivo: provar que dá para ler automaticamente.

**O que foi feito — novo módulo `omr-service/` (roda fora do Vercel):**
- `reader.py` — núcleo: decodifica o **QR** (identifica sede·data·funcionário),
  acha os **4 fiduciais** dos cantos, **endireita** (perspectiva) e mede a
  **tinta dentro de cada caixa "Feito"** → marcada/vazia. Não lê letra; só mede
  tinta, então qualquer estilo de marca funciona. Geometria = a do gerador de
  fichas (pontos PDF). Marca fraca/ambígua → `confianca: "baixa"` (revisão).
- `app.py` — serviço HTTP FastAPI (`POST /ler`).
- `testar.py` — CLI de validação contra PDF/imagem.
- `requirements.txt`, `README.md`, `.gitignore`.

**Validado nas 4 fichas reais escaneadas:** QR lido nas 4; leitura **bateu marca
a marca** — Edineia 6/6, Elenice (vazia, marcada×5, vazia → flag "revisar" no
ponto fraco 0.182), Antônio 6/6, David (feita,vazia,feita,vazia,vazia,feita).
Sem letra, sem padrão de marca exigido.

**Notas:** em produção o `num_tarefas` vem do QR→banco (leitura determinística,
sem adivinhar nº de linhas). Próximo: tela de upload no app + casar com
`rotinas_planejadas` → gravar `execucoes_realizadas`; baixa confiança → revisão.

**Arquivos:** `omr-service/` (novo).

---

## 2026-06-18 — Logos sem margem branca (recorte na fonte) em todo o app

**Contexto:** as logos pareciam pequenas porque os PNGs tinham **margem
transparente embutida** (43–55% da altura desperdiçada). Auditadas todas.

**O que mudou:**
- **Recorte na fonte** dos 4 PNGs em `public/` (sobrescritos na área útil):
  `logo-fundo-claro` 1254² → 1031×686, `logo-fundo-escuro` → 1027×691,
  `logo-horizontal-fundo-claro` 1983×793 → 1637×358, `logo-horizontal-fundo-escuro`
  → 1542×345. (SVGs de símbolo/favicon são vetoriais e não entram como logo na UI.)
- **Reajuste de tamanho** nos 4 usos (a altura caiu, já que agora preenchem):
  - `AppShell` (header escuro): 52→**30 px**, sem o `margin -8px` de compensação.
  - `app/(app)/rotinas/imprimir` (ficha): 44→**34 px**, sem margem.
  - `app/(app)/relatorios` (relatório): 44→**32 px**, sem margem.
  - `app/login` (logo quadrado): removidas as margens negativas `-48/-54px` que
    compensavam o vazio; largura `min(420,78%)`→`min(300,62%)`, `margin 0 auto 8px`.

**Verificado (DATA_SOURCE=memory):** build/lint ok; via DOM, cada `<img>` agora
carrega o natural recortado (login 1027×691→300×202; header 1542×345→134×30;
ficha 1637×358→155×34) sem espaço branco; console limpo. `.env` restaurado.

**Arquivos:** `public/logo-*.png` (4, recortados), `components/AppShell.tsx`,
`app/(app)/rotinas/imprimir/page.tsx`, `app/(app)/relatorios/page.tsx`,
`app/login/page.tsx`.

---

## 2026-06-17 — Distribuição automática (sugestão) no Remanejo

**Contexto:** quando alguém falta, as tarefas viram órfãs e o supervisor
remaneja na mão. Agora há um botão que **sugere a distribuição** das órfãs entre
quem tem folga — o supervisor revisa e confirma (servidor revalida ao aplicar).

**O que mudou em `/remanejo`:**
- Botão **"✨ Distribuir automaticamente (sugestão)"**: encaixe ganancioso —
  ordena as órfãs por **criticidade → prioridade → horário** e, para cada uma,
  escolhe o melhor candidato **elegível**, preenchendo os destinos.
- **Elegibilidade espelha as regras do servidor:** gênero (ex.: banheiro
  feminino só mulher), **conformidade** (aptidão/treinamento não vencidos; EPI
  não bloqueia), **expediente** do candidato (não inicia fora) e **intervalo**,
  e **sem conflito** de horário (considerando atribuições já sugeridas na rodada).
- **Critério de sede:** prefere colega da **mesma sede**; só cruza sede quando
  não há ninguém elegível na sede do ausente.
- O que não consegue encaixar fica **sem candidato** e é avisado na mensagem
  ("N sem candidato disponível") — sem propor quem seria recusado.
- Botão **"Aplicar todas as sugestões"** (sequencial, cada uma revalidada).
- Novas leituras na tela: `/api/requisitos` e `/api/qualificacoes`.

**Verificado (DATA_SOURCE=memory):** build/lint ok. Maria (f1) em falta + José
liberado → sugeriu a "Limpeza concorrente" para **José (mesma sede)** e deixou a
"Higienização de banheiro feminino" **sem candidato** (exige treinamento que só a
Maria tinha; ninguém qualificado/disponível). "Aplicar todas" gravou só a
viável (t1→José), sem erro, e manteve a órfã restante para decisão manual.
Console limpo. `.env` restaurado.

**Arquivo:** `app/(app)/remanejo/page.tsx`.

---

## 2026-06-17 — Duração por dia para presença/plantão (e regra manual)

**Contexto:** tarefas de **presença/plantão** e de **regra manual** têm duração
que varia a cada dia (a ata: "toda quarta a fulana tem plantão, um dia 20 min,
outro 15"). A duração é da **alocação**, não da tarefa.

**O que mudou:**
- Ao **soltar** uma tarefa de presença ou regra manual na agenda, abre o modal
  **"Quanto tempo hoje?"** (presets 15/30/60/90/120 + campo livre em minutos). O
  card entra já com a duração escolhida; cancelar aborta o drop.
- **Servidor passa a respeitar a duração informada** (`duracao_min` em
  `NovaRotina`) — **só** para tarefas `presenca` ou regra `manual`; para as
  demais continua calculando (m² × ambiente × serviço). Antes o servidor sempre
  recalculava e a escolha do supervisor se perdia.
- Tarefas de tempo fixo/manual não recebem fator de intensidade (já vigente), e
  presença não cobra desvio — então o número fica exatamente o escolhido.

**Verificado (DATA_SOURCE=memory):** build/lint ok; soltei "Acompanhamento de
pátio" (presença) às 14:00, escolhi 1h30 → rotina gravada com previsto/visual 90
e fim 15:30; modal aparece e cancelar aborta; console limpo. `.env` restaurado.

**Arquivos:** `app/(app)/rotinas/page.tsx` (modal + duracao_min no POST),
`services/rotinasService.ts` (`NovaRotina.duracao_min` + uso no `createRotina`).

---

## 2026-06-17 — Cabeçalho da ficha enxugado (logo + nome + sede)

A pedido: o cabeçalho de `/rotinas/imprimir` agora mostra só **logo + nome do
funcionário + sede·data**. Removidos "Ficha de rotina diária", a linha de
Expediente/Intervalo e a de Planejado. O **QR de leitura** e os marcadores
fiduciais permanecem (são funcionais, não informação). Imports
`jornadaLiquidaMin`/`tempoPlanejadoMin` removidos (sem uso). Verificado em
memória (build ok, screenshot, console limpo); `.env` restaurado.

**Arquivo:** `app/(app)/rotinas/imprimir/page.tsx`.

---

## 2026-06-17 — Ficha OMR-ready (base para leitura automática por OpenCV)

**Contexto:** decidido o caminho da confirmação por **OMR clássico (OpenCV)** —
como a ficha é gerada por nós, basta detectar marcação (não precisa OCR de
letra). Esta entrega deixa a ficha pronta para leitura; o motor OpenCV é o
próximo spike.

**O que mudou em `/rotinas/imprimir`:**
- **QR code por ficha** (`qrcode.react`) com payload `ORK1|sede|data|funcionario`
  — o leitor decodifica e busca as rotinas dessa data/sede/funcionário na MESMA
  ordem de impressão (por horário) para casar cada linha sem ler texto.
- **Marcadores fiduciais** (4 quadrados pretos nos cantos da ficha) para alinhar/
  endireitar o scan.
- **Caixas de marcação reais** (`<Caixa>`, borda 2px #000, fundo branco): a
  coluna "Feito?" (Sim/Não em texto) virou uma única caixa "Feito" por linha; os
  EPIs viraram caixa + nome. Tudo #000/#fff para sair limpo no scan.
- Instrução curta ("Marque um X… não escreva sobre os quadrados dos cantos").
- Nova dependência: **qrcode.react ^4.2.0**.

**Verificado (DATA_SOURCE=memory):** build/lint ok; ficha renderiza com 4
fiduciais, QR (62px) e caixas reais (2 tarefas + 1 EPI na ficha da Maria);
screenshot confere; console limpo. `.env` restaurado.

**Próximo (spike 4.2):** motor OMR — OpenCV é Python/WASM, roda fora do Next
(worker Python ou OpenCV.js em route Node) recebendo o scan → casa com
`rotinas_planejadas` → gera `execucoes_realizadas`. Precisa de **scans reais**
para calibrar e da decisão de deploy.

**Arquivos:** `app/(app)/rotinas/imprimir/page.tsx`, `package.json`
(+qrcode.react), `docs/08`.

---

## 2026-06-17 — Correção: cards da agenda "sumiam" e geravam sobreposição fantasma

**Sintoma (relatado):** ao montar a agenda de vários funcionários, alguns cards
sumiam da tela; tentar pôr outra tarefa onde o servidor já tinha uma acusava
"Sobreposição com tarefa já planejada às HH:MM" mesmo sem nada visível; **F5
trazia tudo de volta**.

**Causa:** todas as rotinas do dia (todos os funcionários) vivem numa **única
chave SWR**. As mutações otimistas usavam `revalidate: false` — então o cache do
cliente **nunca reconciliava com o servidor**. Numa adição concorrente que se
perdesse no cache (ou num `rollbackOnError` com snapshot defasado), o card
desaparecia da tela embora gravado. Como a validação local só enxerga o cache,
ela não via a tarefa escondida → o servidor recusava por sobreposição → o erro
revertia ainda mais cards. Só o F5 (recarga) ressincronizava.

**Correção:** os quatro handlers (`soltarNova`, `mover`, `redimensionar`,
`remover`) passaram de `revalidate: false` → **`revalidate: true`**. O
`populateCache` continua dando o feedback imediato; a revalidação (deduplicada
pela SWR) reconcilia o cache com o servidor após cada operação. **Sem flicker**,
pois `keepPreviousData` já está ligado no `SWRConfig` global (a grade não
desmonta durante a revalidação).

**Verificado (DATA_SOURCE=memory):** build/lint ok; teste determinístico —
inserida uma rotina "por trás" do cliente via API (servidor=4, tela=3); ao
remover um card pela UI, a revalidação **trouxe o card escondido à tela**
(tela=servidor=3, sem sobreposição fantasma). Console limpo. `.env` restaurado.

**Arquivo:** `app/(app)/rotinas/page.tsx` (4× `revalidate`).

---

## 2026-06-17 — Estudo da planilha real (Aldeota): granularidade 15 min, não-limpeza e refino do tempo

**Contexto:** o usuário enviou a planilha "Rota de Trabalho ASG · Aldeota" (rota
operacional real). Analisada e usada para três ajustes concretos.

**1. Estudo documentado** em `docs/11-estudo-planilha-aldeota.md`: estrutura das
3 abas; descobertas — planejam em blocos de 15/10/5 min; a "Produtividade" deles
é m²÷tempo (resultado, não fórmula); muito tempo é não-limpeza (café, aguação,
recolhimento); "Setor"=Local, "Tipo de atividade"="limpeza de rotina <ambiente>",
"Ação"=POP.

**2. Catálogo de não-limpeza + refino do cálculo:**
- Nova categoria **"Apoio operacional"** (c8) e tarefas de exemplo **Café da
  sede** (fixo 60, crítica), **Recolhimento de materiais** (fixo 20), **Aguação
  de plantas** (fixo 15).
- **Refino:** a **intensidade do ambiente agora só incide em `por_m2`/
  `por_unidade`** (limpeza dimensionada pela área); tarefas de **tempo
  fixo/manual NÃO recebem intensidade** (café na copa = 60, não 78; reposição no
  banheiro = 15, não 23). O **fator de serviço** (rotina/pesada/desincrustante)
  continua em todas as regras (vidros fixo desincrustante = 80). Novo helper
  `multiplicadorTempo(tarefa, local)` compartilhado por `tempoPrevistoMin` e
  `SugestoesAjuste`.

**3. Granularidade fina (Onda 2 revista):** `bloco_agenda_min` 30 → **15**
(padrão + seed); `ALTURA_BLOCO` 40 → 30 px para a grade mais densa não ficar
gigante. Régua e snap da agenda agora de 15 em 15 min. Seed de rotinas
recalculado para 15 min.

**Verificado (DATA_SOURCE=memory):** build/lint ok; `/tarefas` mostra Café=1h,
Reposição=15min, Vidros=1h20, e as 3 tarefas de Apoio operacional; `/rotinas`
com régua 07:00·07:15·07:30…; console limpo. `.env` restaurado para `firebase`.

**Arquivos:** `lib/calculations.ts` (`multiplicadorTempo` + refino + padrão 15),
`components/SugestoesAjuste.tsx`, `components/agenda/AgendaGrid.tsx`
(`ALTURA_BLOCO`), `lib/memoryStore.ts` (categoria c8, tarefas t14–t16, p1=15,
rotinas r1–r3), `docs/03`, `docs/08`, `docs/11` (novo).

---

## 2026-06-17 — Onda 5.1 (pós-ata): tipo e grupo de sede

**Contexto:** base para comparar ociosidade entre unidades parecidas e para
visões agregadas por grupo (ex.: Sul 1/2/3). A 5.2 (dados de RH) segue em
estudo, sem decisão — idade/sexo continuam fora do motor (ver `docs/08`).

**O que mudou:**
- Sede ganhou **`tipo_sede`** (educacao_infantil · escola · faculdade ·
  administrativo · outros) e **`grupo`** (texto livre, ex.: "Sul", "Centro"),
  ambos opcionais. Cadastráveis na tela de Sedes (selos "Tipo / Grupo" na lista).
- `lib/schema.ts` (+2 colunas), seed das 3 sedes com tipo/grupo de exemplo.
- A folga-alvo de ociosidade **já é por sede** (`folga_minima_percentual`); o
  tipo/grupo é para categorização e comparação, não muda cálculo sozinho.

**Verificado (DATA_SOURCE=memory):** build/lint ok; `/sedes` lista a coluna
"Tipo / Grupo" com selos (Aldeota=Faculdade·Centro, DT=Escola·Sul,
Centro=Educação infantil·Centro); console limpo. `.env` restaurado para `firebase`.

**Pendente:** visão agregada por tipo/grupo (dashboard/remanejo); 5.2 dados de
RH (decisão jurídica — Davi Rocha).

**Arquivos:** `types/comum.ts` (+`TipoSede`), `types/Sede.ts` (+`tipo_sede`,
`grupo`), `lib/schema.ts`, `lib/memoryStore.ts`, `app/(app)/sedes/page.tsx`,
`docs/02`, `docs/08`.

---

## 2026-06-17 — Onda 4.1 (pós-ata): ficha de confirmação com EPIs

**Contexto:** o ASG não usa celular — a confirmação do que foi feito será por
**ficha de papel** (e, no futuro, leitura por OCR). Esta entrega cobre a ficha;
o OCR (4.2) fica como spike a decidir (ver `docs/08`).

**O que mudou:**
- A impressão `/rotinas/imprimir` ganhou, por ficha (funcionário/dia):
  - **Lista de EPIs obrigatórios** com caixa de confirmação, derivada dos
    `requisitos` tipo `epi` das tarefas do dia (ex.: "🧤 ( ) Luvas nitrílicas").
  - **Tipo de serviço** ao lado da tarefa quando não é rotina
    (ex.: "Higienização de banheiro · pesada").
  - (Checklist por ambiente "Feito? Sim/Não", anotações e assinaturas já
    existiam — o ASG só **confirma**.)
- Seed: a rotina de exemplo da higienização (r2) foi atualizada para o novo
  modelo de tempo (45 min / 60 visual / 2 blocos) — consistência da demo.

**Verificado (DATA_SOURCE=memory):** build/lint ok; ficha de Maria renderiza o
bloco "EPIS OBRIGATÓRIOS: ( ) Luvas nitrílicas" e a tarefa "Higienização de
banheiro · pesada"; console limpo. `.env` restaurado para `firebase`.

**Pendente:** 4.2 ingestão por OCR (spike — escolher serviço/lib + credenciais);
confirmação automática de EPI e reconhecimento facial dependem dessa ingestão.

**Arquivos:** `app/(app)/rotinas/imprimir/page.tsx`, `lib/memoryStore.ts`
(seed r2), `docs/08`.

---

## 2026-06-17 — Onda 3 (pós-ata): calendário acadêmico (período letivo)

**Contexto:** terceira onda. Tarefas que só fazem sentido com aula (ex.: limpeza
de sala) não devem ser cobradas em férias. (A Onda 2 — granularidade — foi
fechada só com documentação: o deslocamento já é parâmetro por sede e a grade
de 30 min é decisão consciente; ver `docs/08`.)

**O que mudou:**
- **Nova entidade `periodos_letivos`** (calendário acadêmico por sede):
  `sede_id`, `nome` (ex.: "2026.2"), `data_inicio`, `data_fim`, `dias_semana`
  (CSV de dias com aula), `ativo` + auditoria. CRUD completo no padrão do
  projeto: `types/PeriodoLetivo.ts`, `services/periodosLetivosService.ts`,
  rotas `app/api/periodos-letivos` (+`[id]`), tela
  `app/(app)/periodos-letivos/page.tsx` (CrudManager). **Escrita só de
  administrador** (`podeGerenciarCatalogo`); leitura para qualquer sessão.
- Item no menu **Estrutura → Calendário acadêmico** (só admin).
- **Tarefa ganhou `depende_calendario`** (checkbox + selo "📅 letiva"). Helper
  puro **`statusPeriodoLetivo(periodos, sede, data)`** em `lib/calculations.ts`
  retorna `dentro` | `fora` | `sem_calendario`.
- **Cobertura (`PendenciasPanel`)**: recebe `periodos` (a tela de rotinas busca
  por sede via SWR) e, para tarefas `depende_calendario`: **`fora` → não exige**
  (some das pendências); **`sem_calendario` com tarefa letiva devida → aviso
  forte** "Calendário acadêmico não cadastrado…" no topo da agenda.
- Seed: período "2026.1" de Aldeota (02/02–03/07, seg–sex) + `t6` (limpeza
  terminal) marcada como letiva.

**Verificado (DATA_SOURCE=memory):** build/lint ok; CRUD via API (lista, cria
201, edita 200, validação de período 422, exclui 200); cobertura testada nos 3
estados na agenda de Aldeota — **dentro** do período a tarefa letiva é cobrada
(1 periódica) sem aviso; com hoje **fora** (período só fim de semana) ela
**some**; **sem período** ela volta **com o aviso**. `.env` restaurado para
`firebase`.

**Arquivos:** `types/PeriodoLetivo.ts` (novo), `types/index.ts`,
`types/Tarefa.ts` (+`depende_calendario`), `lib/schema.ts` (+tabela +coluna),
`lib/memoryStore.ts` (seed), `lib/calculations.ts` (`statusPeriodoLetivo`),
`services/periodosLetivosService.ts` (novo),
`app/api/periodos-letivos/route.ts` (+`[id]/route.ts`, novos),
`app/(app)/periodos-letivos/page.tsx` (novo), `components/AppShell.tsx`,
`components/agenda/PendenciasPanel.tsx`, `app/(app)/rotinas/page.tsx`,
`app/(app)/tarefas/page.tsx`, `docs/02`, `docs/08`.

---

## 2026-06-17 — Onda 1 (pós-ata): modelo de tempo m²×ambiente×serviço + regra de horário

**Contexto:** primeira onda das evoluções decididas na ata de 16/06/2026. O
cálculo do tempo previsto passou a refletir o que o diretor descreveu:
**m² × tipo de ambiente × tipo de serviço** (base 1 m² ≈ 1 min).

**O que mudou:**
- **Intensidade migrou da CATEGORIA para o LOCAL.** Novo campo
  `Local.fator_intensidade` (leve 0,8 · normal 1,0 · densa 1,5; ausente/≤0 = 1).
  O fator da categoria **deixou de afetar o cálculo** (neutralizado no seed e
  removido do form/coluna de Categorias). A ação **"Recalibrar" continua** —
  ela mexe no `tempo_base_min`, é independente da intensidade.
- **Tarefa ganhou `tipo_servico`** (`rotina` 1,0 · `pesada` 1,5 ·
  `desincrustante` 2,0 — constantes calibráveis `FATOR_TIPO_SERVICO` em
  `lib/calculations.ts`). Select + selo na tela de Tarefas.
- `tempoPrevistoMin(tarefa, local)` **perdeu o 3º argumento** (categoria) e agora
  multiplica `base × fatorIntensidadeLocal(local) × fatorServico(tarefa)`.
  Atualizados os 6 call sites (rotinasService, TaskPalette, tarefas, rotinas,
  SugestoesAjuste, dashboard). `SugestoesAjuste` passou a dividir pelo fator do
  **local × serviço** ao sugerir novo tempo base.
- **Regra de horário (FORA_DO_EXPEDIENTE):** passou a bloquear **só o início**
  fora do expediente (`inicioMin < entrada || inicioMin >= saida`). Uma tarefa
  **pode terminar** depois da saída; **não pode iniciar** às/após a saída.
- Telas: **Locais** ganhou campo "Intensidade (fator)" + coluna; **Tarefas**
  ganhou "Tipo de serviço" + selo; **Categorias** teve o campo de intensidade
  ocultado (legado) com nota no subtítulo.
- Seed (`memoryStore`): banheiros/copa densos (1,5/1,3), área externa leve (0,8),
  higienizações `pesada`, vidros `desincrustante`; fator das categorias = 1.

**Verificado (DATA_SOURCE=memory):** build ok; `/tarefas` mostra os tempos
corretos (banheiro 45 min = 20×1,5×1,5; área externa 64 min = 0,4×200×0,8;
vidros 80 min = 40×2); regra de horário testada via API (inicia 15:30 e termina
17:30 → **passa**; inicia 16:00 = saída → **FORA_DO_EXPEDIENTE**). Console limpo.
`.env` restaurado para `firebase`.

**Pendente (transversal, não-código):** persistir a ata em
`docs/10-ata-2026-06-16.md`; estudar as planilhas das sedes (atividades
não-limpeza); demais ondas (2–5).

**Arquivos:** `types/comum.ts` (+`TipoServico`), `types/Local.ts`
(+`fator_intensidade`), `types/Tarefa.ts` (+`tipo_servico`), `lib/calculations.ts`,
`lib/validations.ts`, `lib/schema.ts`, `lib/memoryStore.ts`,
`components/SugestoesAjuste.tsx`, `components/agenda/TaskPalette.tsx`,
`services/rotinasService.ts`, `app/(app)/tarefas/page.tsx`,
`app/(app)/locais/page.tsx`, `app/(app)/categorias/page.tsx`,
`app/(app)/dashboard/page.tsx`, `docs/02`, `docs/03`, `docs/08`.

---

## 2026-06-16 — Fase F: login com Google (Firebase Auth)

**O que mudou:**
- **"Entrar com Google"** na tela de login (Firebase Auth, provedor Google que o
  usuário habilitou no console). Fluxo: popup do Google no cliente
  (`lib/firebaseWeb.ts`, SDK `firebase`) → ID token → `POST /api/auth/google` →
  **Admin SDK `verifyIdToken`** → e-mail precisa estar **cadastrado e ativo** em
  `usuarios` → cria a sessão normal (perfil/sede do cadastro). E-mail não
  cadastrado → 403. Convive com o login por e-mail/senha (não substitui).
- Helper `lib/firebaseAdmin.ts` (app Admin compartilhado) extraído; `firebaseClient`
  passou a reusá-lo. Config web é pública (hardcoded em `firebaseWeb.ts`).
- `middleware.ts`: `/api/auth/*` já era público (cobre a nova rota).
- Verificado: build ok; rota defensiva (sem token → 400; token inválido → 401 via
  Admin real). **O popup do Google deve ser testado por você no navegador** (não
  dá para automatizar headless).

**Para você testar / publicar:**
- Rodar `npm run dev` (DATA_SOURCE=firebase) e clicar "Entrar com Google" com uma
  conta cujo e-mail esteja cadastrado em `usuarios` (senão dá 403, que é o esperado).
- No deploy (Vercel), adicionar o domínio em **Authentication → Authorized
  domains** no console do Firebase.
- Nova dependência: `firebase` (SDK cliente) no `package.json`.

**Arquivos:** `lib/firebaseAdmin.ts` (novo), `lib/firebaseWeb.ts` (novo),
`lib/firebaseClient.ts`, `app/api/auth/google/route.ts` (novo), `app/login/page.tsx`,
`package.json` (+firebase), `docs/08-plano-evolucao.md`.

---

## 2026-06-16 — Fase F: login individual (senha por usuário)

**O que mudou:**
- **Senha por usuário** (`Usuario.senha_hash`, hash **scrypt** "salt:hash" em
  `lib/senha.ts`). O login verifica a senha individual; quem ainda não tem cai no
  `ACCESS_PASSWORD` como **bootstrap** (migração suave, nada quebra). Definida a
  senha individual, só ela vale.
- **Admin define** a senha de qualquer usuário (ação "Senha" em `/usuarios` +
  `POST /api/usuarios/[id]/senha`). **Self-service** em `/conta`
  (`POST /api/auth/senha`, usa o id da sessão). Link no nome do usuário (cabeçalho).
- **Segurança:** `getUsuarios` **remove `senha_hash`** da resposta (nunca vai ao
  cliente); senha nunca em texto puro.
- Verificado em memória: admin entra no bootstrap (200); senha definida para o
  supervisor → senha única passa a dar **401** e a individual **200**; self-service
  troca a própria e reloga; a API **não expõe** o hash. Build e console limpos.

**Decisão/escopo:** entreguei "login individual" de verdade dentro da sessão
HMAC atual (segura e verificável). **Trocar o provedor para Firebase Auth** segue
pendente — exige habilitar o Authentication no console do projeto e a config web
pública (apiKey etc.), que não está disponível aqui; é passo de produção.

**Arquivos:** `types/Usuario.ts`, `lib/schema.ts`, `lib/senha.ts` (novo),
`services/usuariosService.ts`, `app/api/auth/login/route.ts`,
`app/api/auth/senha/route.ts` (novo), `app/api/usuarios/[id]/senha/route.ts` (novo),
`app/(app)/usuarios/page.tsx`, `app/(app)/conta/page.tsx` (novo), `components/AppShell.tsx`.

---

## 2026-06-16 — Fase F: remanejo entre sedes + correção de conformidade no "mover"

**O que mudou:**
- **Tela `/remanejo`** (admin, multi-sede): lista as tarefas órfãs (de
  funcionários ausentes) de TODAS as sedes e sugere candidatos com folga,
  inclusive de **outra sede** (tag ↗). A movimentação usa o endpoint de mover
  existente, que valida jornada/conflito; respeita restrição de gênero no filtro
  de candidatos. Cruzar sedes é destacado (há deslocamento — combinar transporte).
- **Correção:** o caminho de "mover" (`updateRotina`) **não checava requisitos
  de conformidade** (só o `criarRotina` checava). Agora também valida aptidão/
  treinamento (faltando/vencido) no destino — fecha a brecha e protege o remanejo.
- Verificado em memória: Maria marcada ausente → r1/r2 órfãs; r1 → Carlos (DT,
  cross-sede) **200**; r2 (Higienização exige química) → Francisca (sem química)
  **422 REQUISITO_FALTANDO**; a tela lista a órfã e só oferece candidata feminina
  de outra sede (↗). Build e console limpos.

**Arquivos:** `services/rotinasService.ts` (conformidade no mover),
`app/(app)/remanejo/page.tsx` (novo), `components/AppShell.tsx`,
`docs/08-plano-evolucao.md`.

---

## 2026-06-16 — Fase F (parcial): score de produtividade por funcionário

**O que mudou:**
- **Tela `/produtividade`**: indicador OPERACIONAL derivado do previsto ×
  realizado. Por funcionário (período + sede): nº de serviços realizados, tempo
  realizado e **aderência** (% das execuções comparáveis dentro de ±X% do
  previsto). Ranking (🥇🥈🥉) e export CSV (apoia o processo de premiação).
- **Salvaguardas do diretor**: banner explícito — não usa idade/sexo, não é
  punitivo, não substitui avaliação de gestão; tarefas de referência/presença
  ficam de fora (a variação é esperada). "Sem base" para quem não tem execuções
  comparáveis.
- Verificado em memória: Maria (real ≈ previsto) 🥇 100%; José (real bem acima)
  🥈 0%; demais "sem base". Build e console limpos.

**Fase F — em aberto (decisões da direção / produção):** os outros 3 itens não
foram feitos por exigirem decisão sua e/ou configuração de produção:
- **Login individual (Firebase Auth)**: troca a autenticação de produção (hoje
  senha única + cookie HMAC) — precisa do Firebase Auth habilitado no console.
- **Confirmação pelo funcionário (app/QR)** + **EPI confirmado**: fluxo voltado
  ao ASG; depende do login individual.
- **Remanejo entre sedes**: visão de gerência multi-sede + como o deslocamento
  entre sedes entra na conta.

**Arquivos:** `app/(app)/produtividade/page.tsx` (novo), `components/AppShell.tsx`,
`docs/08-plano-evolucao.md`.

---

## 2026-06-16 — Fase E: conformidade (aptidão, treinamento, EPI) — Fase E concluída

**O que mudou (bloco jurídico de conformidade):**
- **Catálogo `requisitos`** (incremento 1): aptidão | treinamento | epi
  (global, admin). `Tarefa.requisitos` (CSV) define o que a tarefa exige —
  campo **multiselect** novo no CrudManager; selos por tipo (🩺/🎓/🧤) na tela de
  Tarefas. Tela `/requisitos`.
- **Qualificações do funcionário** (incremento 2): tabela
  `qualificacoes_funcionario` (funcionário possui aptidão/treinamento, com
  **validade**). Tela `/qualificacoes` (selo verde válido / vermelho vencido).
- **Validação na alocação** (`validarAlocacao`): bloqueia (erro) quem não tem um
  requisito de aptidão/treinamento exigido pela tarefa, ou cujo requisito está
  **vencido** na data. EPI **não bloqueia** (exibido como lembrete; a confirmação
  de uso é a Fase F). Cliente e servidor; não é contornável por "forçar".
- Seed: rq1 química (treinamento), rq2 NR-35 (aptidão), rq3 luvas (EPI);
  Higienização exige rq1+rq3, Limpeza de vidros exige rq2; Maria tem NR-35 (ok) e
  química vencida; José tem química válida.
- Verificado em memória: Maria+vidros (tem NR-35) **201**; José+vidros (sem
  NR-35) **bloqueado** (REQUISITO_FALTANDO); Maria+higienização (química vencida)
  **bloqueado** (REQUISITO_VENCIDO). Selos e telas OK. Build e console limpos.

**Fase E concluída** — matriz de aptidão e treinamento com validade completas;
EPI exigido pela tarefa entregue, faltando só a *confirmação de uso* (Fase F,
depende do app/QR). Próximo: Fase F (Auth individual, app/QR, remanejo entre
sedes, score).

**Decisão de modelagem:** um catálogo único `requisitos` com `tipo` cobre os três
itens; aptidão/treinamento são possuídos pelo funcionário e bloqueiam; EPI é
exigência da tarefa exibida como lembrete. Requisitos exigidos guardados como CSV
em `Tarefa.requisitos` (espelha colunas escalares; multiselect na UI).

**Arquivos:** `types/{comum,Requisito,QualificacaoFuncionario,Tarefa,index}.ts`,
`lib/schema.ts`, `lib/validations.ts`, `services/{requisitos,qualificacoes,rotinas}Service.ts`,
`app/api/{requisitos,qualificacoes}/...`, `app/(app)/{requisitos,qualificacoes,tarefas,rotinas}/page.tsx`,
`components/CrudManager.tsx` (multiselect), `components/AppShell.tsx`,
`app/globals.css` (selo-roxo), `lib/memoryStore.ts`, `docs/08-plano-evolucao.md`.

---

## 2026-06-16 — Fase D (3/3): deslocamento — Fase D concluída

**O que mudou (último item do enriquecimento do cálculo):**
- **Tempo de deslocamento** (`deslocamento_min_por_tarefa`, parâmetro por sede,
  **default 0**): minutos de transição atribuídos por tarefa alocada. Entra na
  ocupação como tempo real (`resumoFuncionario`: ocupado = planejado + nº tarefas
  × param; ociosidade e ocupação recalculadas), SEM poluir o desvio de cada
  tarefa. Linha "Deslocamento estimado" no resumo quando > 0. Default 0 = neutro
  até a sede calibrar.
- Seed: p11 (Aldeota 5min/tarefa).
- Verificado em memória (servidor fixado no boot, sem tocar Firestore): Maria com
  2 tarefas → "Deslocamento estimado 10min", ociosidade 6h10 (480 − 100 − 10).
  Build e console limpos.

**Fase D concluída** (3/3): criticidade (incremento 1), tempo por pessoa
(incremento 2) e deslocamento (este). Próximo: Fase E (conformidade: aptidão,
treinamento, EPI).

**Arquivos:** `types/Parametro.ts`, `lib/calculations.ts` (`resumoFuncionario`),
`components/agenda/OccupancySummary.tsx`, `lib/memoryStore.ts`,
`docs/08-plano-evolucao.md`.

> Nota: a folga/ociosidade do **dashboard** (agregado) ainda soma só tempo de
> tarefa; o deslocamento é um overlay por funcionário/dia exibido no resumo da
> agenda. Unificar no dashboard fica para quando o parâmetro for calibrado.

---

## 2026-06-16 — Fase D (2/3): tempo padrão por funcionário × atividade (só planejamento)

**O que mudou:** tabela `tempos_personalizados` (funcionário × tarefa → minutos).
Na alocação (cliente e servidor), o tempo pessoal **substitui** o padrão
calculado — reconhece o ritmo de cada pessoa. Tela `/tempos`, service e rotas
com permissão por sede e unicidade por (funcionário, tarefa). **Só planejamento**
— nunca avaliação/score (planejar ≠ avaliar). Verificado: Maria 70 / José 95 /
Ana (sem override) 80; duplicata bloqueada.

**Arquivos:** `types/TempoPersonalizado.ts` (novo), `types/index.ts`,
`lib/schema.ts`, `services/temposPersonalizadosService.ts` (novo),
`app/api/tempos-personalizados/{route,[id]/route}.ts` (novos),
`app/(app)/tempos/page.tsx` (novo), `services/rotinasService.ts`,
`app/(app)/rotinas/page.tsx`, `components/AppShell.tsx`, `lib/memoryStore.ts`.

---

## 2026-06-16 — Fase D (1/3): criticidade / circuito essencial

**O que mudou:** `Tarefa.critica` — tarefas que não podem deixar de ser feitas.
Quando uma crítica fica sem cobertura no dia, o `PendenciasPanel` mostra uma
seção "Circuito essencial descoberto" em vermelho, separada e acima das demais
pendências. Campo + selo "⛔ crítica" na tela de Tarefas. Seed: t2 e t8 críticas.
Verificado: Coleta (crítica, não alocada) aparece no circuito; Higienização
(crítica, alocada hoje) não aparece.

**Arquivos:** `types/Tarefa.ts`, `lib/schema.ts`,
`components/agenda/PendenciasPanel.tsx`, `app/(app)/tarefas/page.tsx`,
`lib/memoryStore.ts`.

---

## 2026-06-16 — Fase C (2/2): presença/plantão + buffer calibrado — Fase C concluída

**O que mudou (fecha o segundo eixo):**
- **Presença/plantão** (`Tarefa.presenca`): classificação de tarefa para tempo de
  permanência (ex.: acompanhar pátio). NÃO cobra desvio — criamos o helper
  `cobraDesvio(tarefa) = !(tempo_referencia || presenca)` e o aplicamos em TODOS
  os pontos de desvio (execucoesService, SugestoesAjuste, dashboard, acompanhamento).
  Campo no form de Tarefas + selo "presença".
- **Buffer calibrado por sede** (`components/CalibracaoFolga.tsx`, no dashboard):
  painel que sugere a folga de cada sede = tempo médio de imprevistos por dia ÷
  capacidade diária (soma das jornadas líquidas). Sugestão transparente, NÃO
  aplica sozinha — fecha o ciclo do Tema 6 da pré-análise.
- Seed: t13 "Acompanhamento de pátio" (presença).
- Verificado em memória: presença com real 120 / previsto 60 sem justificativa →
  201 (não cobra); tarefa normal igual → 422 (exige justificativa). Calibração:
  Aldeota 45min de imprevisto / cap. 24h, DT 30min / 16h — cálculo correto. Selo
  "presença" na tela. Build e console limpos.

**Fase C concluída** (4/4). Próximo: Fase D (deslocamento, tempo por pessoa,
criticidade) — toca o cálculo de tempo e tem decisões de modelagem em aberto.

**Arquivos:** `types/Tarefa.ts`, `lib/schema.ts`, `lib/calculations.ts`
(`cobraDesvio`), `services/execucoesService.ts`, `components/SugestoesAjuste.tsx`,
`components/CalibracaoFolga.tsx` (novo), `app/(app)/{tarefas,dashboard,acompanhamento}/page.tsx`,
`lib/memoryStore.ts`, `docs/08-plano-evolucao.md`.

---

## 2026-06-16 — Fase C (1/2): serviços eventuais e imprevistos (2º eixo)

**O que mudou (a porta de entrada do trabalho não-rotineiro):**
- **Nova entidade `servicos_eventuais`** (separada de `execucoes_realizadas`,
  que sempre parte de uma rotina): registro a posteriori de trabalho fora da
  rotina, com `tipo` distinguindo **eventual** (trabalho avulso produtivo) de
  **imprevisto** (ocorrência que consumiu tempo). Campos: sede, funcionário
  (opcional), local/categoria (opcionais), data, descrição, início/fim, tempo
  em minutos, observação, supervisor.
- **Tela /eventuais** (supervisor+admin): CRUD via CrudManager, selos
  Eventual/Imprevisto, tempo formatado. Link no menu após Acompanhamento.
- **Service + rotas** (`/api/servicos-eventuais`): GET por intervalo de data
  (campo único) + filtro de sede em memória; POST/PUT/DELETE com permissão de
  sede (supervisor só na própria sede). Escritas logadas no histórico.
- Seed demo: 3 registros (1 eventual + 2 imprevistos em Aldeota/DT).
- Verificado em memória: seed 3 → cria → 4; filtro por sede DT retorna só o da
  DT; supervisor Aldeota recebe 403 ao registrar em outra sede e 201 na própria;
  tela lista os 5 com selos; form completo. Build e console limpos.

**Decisão de modelagem:** eventuais e imprevistos compartilham uma tabela
(distintos por `tipo`), separados das execuções de rotina — o "2º modo" do
produto. Isso prepara o **buffer calibrado por sede** (próximo incremento), que
deriva a folga a partir do volume de imprevistos por sede.

**Falta na Fase C (2/2):** presença/plantão como classificação de tarefa (não
cobra desvio, não é ociosidade) + buffer calibrado por sede a partir dos
imprevistos registrados.

**Arquivos:** `types/comum.ts`, `types/ServicoEventual.ts` (novo), `types/index.ts`,
`lib/schema.ts`, `services/servicosEventuaisService.ts` (novo),
`app/api/servicos-eventuais/{route,[id]/route}.ts` (novos),
`app/(app)/eventuais/page.tsx` (novo), `components/AppShell.tsx`, `lib/memoryStore.ts`.

---

## 2026-06-16 — Fase B (2/2): intensidade de limpeza no cálculo — Fase B (quase) concluída

**O que mudou (incremento que toca a fórmula de tempo):**
- **Fator de intensidade na categoria** (`Categoria.fator_intensidade`, padrão
  1,0): multiplica o tempo previsto de TODAS as tarefas da categoria. Presets
  leve 0,8 · normal 1,0 · densa 1,5 (calibráveis). `tempoPrevistoMin` ganhou um
  3º parâmetro opcional `categoria` e aplica o fator no fim; helper
  `fatorIntensidade` blinda contra valor ausente/≤0 (→ 1).
- Aplicado em TODOS os pontos que calculam tempo previsto: servidor
  (`rotinasService` busca a categoria ao alocar), paleta, tela de Tarefas,
  alocação na agenda. `SugestoesAjuste` usa o fator no previsto E **divide por
  ele** ao sugerir o novo tempo base (senão a sugestão super-corrigiria).
- Tela Categorias: campo "Fator de intensidade" + selo "×1,5 densa / ×0,8 leve"
  na lista. Seed: Higienização e Limpeza terminal densas (1,5); Organização e
  Reposição leves (0,8).
- Verificado em memória: alocar Higienização (base 20 ×1,5) → previsto **30**;
  Organização (30 ×0,8) → **24**; Reposição (15 ×0,8) → **12** — na tela e no
  servidor. SugestoesAjuste com 3 execuções de 45min (previsto 30) sugeriu base
  **30** (= 45 ÷ 1,5), confirmando a divisão do fator. Build e console limpos.

**Decisão de modelagem (sua):** intensidade fica na **categoria** (multiplicador
único), não por tarefa/local. Consequência: o item "tipo de uso do local →
exigência de nível" da Fase B fica **em aberto** (pressupõe nível por
local/tarefa) — documentado em `docs/08`. Fase B entrega 3 de 4 itens; o 4º é
decisão de modelagem futura, não pendência de esforço.

**Arquivos:** `types/Categoria.ts`, `lib/schema.ts`, `lib/calculations.ts`,
`services/rotinasService.ts`, `components/SugestoesAjuste.tsx`,
`components/agenda/TaskPalette.tsx`, `app/(app)/{tarefas,rotinas,dashboard,categorias}/page.tsx`,
`lib/memoryStore.ts`, `docs/08-plano-evolucao.md`.

---

## 2026-06-16 — Fase B (1/2): categoria de atividade + recalibração em cascata

**O que mudou (fundação estrutural da Fase B, sem mexer na fórmula de tempo):**
- **Entidade `categorias`** (catálogo global, compartilhado entre sedes):
  id, nome, descricao, cor, ativo. Formaliza o antigo campo livre
  `tipo_tarefa`. `Tarefa` ganhou `categoria_id` (opcional p/ compat).
- **Tela Categorias** (`/categorias`, só admin): CRUD padrão + ação
  **Recalibrar** — aplica um fator ao `tempo_base_min` de TODAS as tarefas da
  categoria de uma vez (presets ±10/±20% ou fator manual). Cada ajuste é logado
  no histórico pelo decorator. Bloqueia exclusão de categoria com tarefas.
- **Tela Tarefas**: novo select **Categoria** (catálogo) + coluna com selo
  colorido; `tipo_tarefa` rebaixado a "Tipo (texto livre)" legado.
- **Paleta da agenda**: filtro "Tipo" (texto livre) virou **Categoria** (só as
  usadas na sede); cada card mostra a pílula colorida da categoria.
- **Permissões**: catálogo global → só administrador cria/edita/exclui/recalibra
  (`podeGerenciarCatalogo`); supervisor/visualizador apenas leem (para escolher
  ao cadastrar tarefa). Verificado: supervisor recebe 403.
- Schema dirige tudo (setup/migração Firestore incluem `categorias`
  automaticamente). Seed: 7 categorias (c1–c7) e todas as tarefas vinculadas.
- Verificado em memória: GET 7 categorias; recalibrar c2 ×1.2 → 3 tarefas
  20→24min, 3 registros no histórico; modal mostra "N tarefa(s) ajustada(s)";
  filtro da paleta e selos coloridos OK. Build e console limpos.

**Decisão de modelagem:** categoria é **catálogo global** (não por sede) — a
questão "catálogo mestre por sede" do plano fica em aberto. Recalibração é uma
**ação** (multiplica tempo_base_min), não um campo herdado, evitando acoplar a
fórmula a esta etapa.

**Arquivos:** `types/Categoria.ts` (novo), `types/index.ts`, `types/Tarefa.ts`,
`lib/schema.ts`, `lib/permissions.ts`, `services/categoriasService.ts` (novo),
`app/api/categorias/{route,[id]/route,recalibrar/route}.ts` (novos),
`components/CrudManager.tsx` (prop `acoesExtra`), `app/(app)/categorias/page.tsx`
(novo), `app/(app)/tarefas/page.tsx`, `components/agenda/TaskPalette.tsx`,
`app/(app)/rotinas/page.tsx`, `components/AppShell.tsx`, `lib/memoryStore.ts`,
`docs/08-plano-evolucao.md`.

**Falta na Fase B (2/2):** nível/intensidade de limpeza entrando no cálculo de
tempo + tipo de uso do local → exigência de nível (mexem na fórmula
`tempoPrevistoMin` — próximo incremento).

---

## 2026-06-16 — Fase A: periodicidade fina (dias fixos da semana) — Fase A concluída

**O que mudou (último item da Fase A):**
- **Periodicidade fina** (`Tarefa.dias_semana`, CSV "0".."6", 0=dom): uma tarefa
  **semanal** pode fixar os dias da semana em que é devida (ex.: "2,4" = terça e
  quinta; marcar 2 dias = "2× por semana"). Vazio mantém o comportamento antigo
  (janela deslizante de 7 dias). Advisory — não bloqueia a agenda.
- **Painel "Ficou de fora hoje"** ganhou um terceiro grupo: **"do dia (dia
  fixo)"** — tarefas semanais cujo dia da semana de hoje está marcado e que não
  foram alocadas. Aparece com selo do dia (ex.: "terça"). As semanais sem dias
  fixos continuam na regra de vencimento por janela.
- **Tela de Tarefas**: novo seletor de dias (linha de toggles D-S-T-Q-Q-S-S),
  que só aparece quando a frequência é "Semanal" (campo condicional via
  `mostrarSe` no `CrudManager`). Selo "ter, qui" na coluna "Regras".
- Helpers de data em `lib/dateUtils.ts` (`DIAS_SEMANA`, `parseDiasSemana`,
  `serializarDiasSemana`, `rotularDiasSemana`, `diaDaSemana`).
- Seed demo: t12 "Limpeza de vidros" semanal terça/quinta (Aldeota).
- Verificado em memória: na terça o painel mostra "1 do dia (dia fixo)" com selo
  "terça"; na quarta a tarefa não é cobrada (contraprova); seletor traz terça+
  quinta marcados e some ao trocar para Diária. Build e console OK.

**Decisão de modelagem:** `dias_semana` ficou como **string CSV** (não array)
para espelhar colunas escalares do Sheets/Firestore (regra do schema) e evitar
serialização de array; a UI/lógica usa `parse/serializarDiasSemana`. Escopo
fino e advisory de propósito — não vira bloqueio de alocação.

**Arquivos:** `types/Tarefa.ts`, `lib/schema.ts`, `lib/dateUtils.ts`,
`components/CrudManager.tsx`, `app/(app)/tarefas/page.tsx`,
`components/agenda/PendenciasPanel.tsx`, `lib/memoryStore.ts`,
`docs/08-plano-evolucao.md`.

**Fase A concluída** (5/5). Próximo: Fase B (categoria de atividade), a primeira
fundação estrutural do plano.

---

## 2026-06-16 — Fase A (2/2): folga mínima por sede + relatório mensal

**O que mudou (conclui os itens viáveis da Fase A):**
- **Folga mínima por sede** (`folga_minima_percentual`): parâmetro que reserva
  uma fatia da jornada como buffer para imprevistos. Define a **ocupação-alvo**
  da sede = 100 − folga. No resumo do funcionário e nas barras da equipe
  aparece um marcador (tick) na barra de ocupação na posição-alvo, mais a
  legenda "Folga reservada X% · ocupação-alvo ≤ Y%". Puramente informativo
  (não bloqueia). Seed demo: 10% geral.
- **Relatório mensal por funcionário** (nova tela `/relatorios`): consolida as
  execuções do mês (a partir do que foi marcado no Acompanhamento) em folhas
  imprimíveis, uma por funcionário, com data/tarefa/local/status/tempo real,
  totais (nº de serviços realizados + tempo) e linhas de assinatura
  (responsável pela sede / cliente). Filtros de mês e sede; botão Imprimir.
  Para o cliente assinar — atende o pedido do diretor de "formalizar a saída".
- Verificado em memória: registradas 2 execuções (conforme + com atraso) →
  relatório lista as 2 linhas, resumo "2 serviço(s) · 1h45", só aparece quem
  teve execução; folga: tick em left:90% e legenda ≤ 90%. Build e console OK.

**Arquivos:** `types/Parametro.ts`, `lib/calculations.ts`, `lib/memoryStore.ts`,
`components/agenda/OccupancySummary.tsx`, `app/(app)/relatorios/page.tsx` (novo),
`components/AppShell.tsx`.

**Falta na Fase A:** periodicidade fina (tarefas em dias fixos da semana) —
adiada por exigir decisão de modelagem à parte. Próximo: Fase B (categoria de
atividade) por `docs/08-plano-evolucao.md`.

---

## 2026-06-12 — Fase A (1/2): janela de horário + "tempo é referência"

**O que mudou (primeiros itens do plano de evolução):**
- **Janela de horário por tarefa** (`janela_inicio`/`janela_fim`): a tarefa só
  pode ser alocada dentro do intervalo (ex.: refeitório só após o almoço). A
  agenda bloqueia fora (`JANELA_HORARIO`), cliente e servidor.
- **Flag "tempo é referência"** (`tempo_referencia`): tarefas cuja execução
  varia muito (ex.: montagem de palco) não cobram justificativa de desvio, não
  entram no "Top 10 desvios" do dashboard nem nas sugestões de ajuste de tempo.
- Tela de Tarefas: campos novos (com dicas), selos na coluna "Regras"
  (♀/♂, janela, referência). Seed demo com exemplos (t5 janela 13–16h, t6
  referência).
- Verificado em memória: janela bloqueia 09:00 / aceita 13:30; execução de
  tarefa-referência com desvio 3× passa sem justificativa, tarefa normal é
  bloqueada (contraprova). Build e console OK.

**Arquivos:** `types/Tarefa.ts`, `lib/schema.ts`, `lib/validations.ts`,
`lib/memoryStore.ts`, `services/execucoesService.ts`, `components/SugestoesAjuste.tsx`,
`app/(app)/{tarefas,dashboard,acompanhamento}/page.tsx`.

**Falta na Fase A:** folga mínima por sede, periodicidade fina, relatório
mensal por funcionário.

---

## 2026-06-12 — Plano de evolução (pós pré-análise do diretor)

**O que mudou:** o diretor enviou uma pré-análise classificando ideias de
evolução (JÁ EXISTE / MELHORIA / LACUNA / DIREÇÃO / RISCO) em 9 temas. Conferi
contra o código (classificações batem; e registrei que a "periodicidade por dia
da semana" já avançou via `escala`). Criado `docs/08-plano-evolucao.md`:
sequencia tudo em fases A–F por dependência/risco (ganhos rápidos → categoria de
atividade → serviços eventuais/eventualidades → deslocamento/tempo por pessoa →
conformidade/aptidão → direção: Auth, app/QR, remanejo entre sedes), com as
decisões em aberto que travam cada fase e os guarda-corpos de risco
(tempo individual planejar≠avaliar; idade/sexo fora de produtividade).
Nada implementado ainda — é o mapa de execução.

**Arquivos:** `docs/08-plano-evolucao.md`.

---

## 2026-06-12 — Consultas filtradas (corta leituras do Firestore)

**O que mudou:** novo método `DataSource.consultar(tabela, condicoes)` que no
Firestore vira `where` — sempre por **um único campo** (igualdade ou intervalo
no mesmo campo), usando só índices automáticos (zero índice composto p/ criar).
Filtros secundários (ex.: sede além da data) ficam em memória sobre o conjunto
já reduzido. Aplicado nos caminhos quentes: rotinas por data/período,
ausências por sede e por funcionário (`ausenteEm`), funcionários/tarefas/locais
por sede, usuários por e-mail (login), modelos por sede, execuções por período,
histórico por tabela. Antes cada carga lia coleções **inteiras** (causa do
estouro de cota); agora lê só o recorte. Memory/Sheets filtram em JS (mesmo
resultado).

**Verificado** em modo memória (mesma lógica): login, funcionários/tarefas/
rotinas retornam só o recorte correto da sede/data; agenda renderiza. (Firebase
ao vivo não testado por causa da cota esgotada hoje — caminho `where` é padrão
e usa índices automáticos.)

**Arquivos:** `lib/datasource.ts`, `lib/{memoryStore,firebaseClient,googleSheetsClient,historico}.ts`,
`services/{rotinas,ausencias,funcionarios,tarefas,locais,usuarios,modelos,execucoes}Service.ts`,
`app/api/historico/route.ts`.

---

## 2026-06-12 — Agenda instantânea (otimista) + alerta de cota Firestore

**O que mudou:** soltar/mover/redimensionar/remover tarefa na agenda agora é
**otimista** — o card aparece/muda na hora (SWR `optimisticData`), o servidor
valida em 2º plano, a resposta substitui o provisório (sem rebuscar a lista) e,
se o servidor recusar, `rollbackOnError` reverte. Antes: ~3-4s (esperava o POST
+ uma rebusca da coleção inteira). Agora instantâneo e com **menos leituras**.

**⚠️ Observação importante (cota):** durante os testes de hoje o **limite
gratuito de leituras do Firestore (50k/dia) foi esgotado** (RESOURCE_EXHAUSTED)
— porque cada carregamento lê coleções inteiras (`listar` + filtro em memória).
Reseta à meia-noite (Pacífico). Reforça a pendência de **consultas indexadas
por data/sede** (reduzir leituras por carga) e/ou avaliar o plano Blaze. A
mudança otimista já ajuda (remove a rebusca por ação). Verificação ao vivo do
otimista ficou pendente por causa da cota; build/typecheck OK.

**Arquivos:** `app/(app)/rotinas/page.tsx`.

---

## 2026-06-12 — Agenda: faixa "fora do turno" com mais destaque

**O que mudou:** as células fora do horário do funcionário (ex.: manhã de
quem trabalha à tarde) estavam quase invisíveis (hachura rgba 0,05). Agora têm
fundo acinzentado leve (0,06) + hachura mais marcada (0,13) — claramente
"indisponível", mas ainda mais suave que o intervalo (verde-escuro), mantendo
a hierarquia visual. Verificado na coluna da Ana (13:00–22:00).

**Arquivos:** `app/globals.css`.

---

## 2026-06-12 — Ajuste: blocos do login sumiam / caíam rápido demais

**O que mudou (bug do efeito anterior):** (1) "Sumindo" — o `forwards` só
preserva propriedades declaradas no quadro 100%, e eu só pus `transform` lá;
a opacidade revertia ao base (0). Corrigido fixando `opacity: 1` de 40% a
100%. (2) "Rápido demais" — duração 0,95s → **1,5s** e cascata mais espaçada
(delays 0,15s → 1,6s); brilho passa a iniciar em 3,4s+ (após assentarem).
Confirmado forçando a animação ao fim no preview: todos terminam em opacity 1
e posição final (o preview headless pausa animações, por isso parecia sumir lá).

**Arquivos:** `app/globals.css`, `app/login/page.tsx`.

---

## 2026-06-12 — Login: blocos caem com gravidade e quicam (Tetris)

**O que mudou (pedido fru-fru do usuário):** os blocos da partitura agora
**caem de cima (-220px) com aceleração de gravidade e quicam 2x** ao bater na
pauta, em cascata — como peças de Tetris assentando perto do texto/logo.
Keyframe `bloco-cai` (0,95s, timing-functions por segmento p/ gravidade +
ricochete), gated em `prefers-reduced-motion: no-preference`; fallback é um
fade simples (`bloco-aparece`). Optei pela queda-com-quique em CSS no lugar de
colisão física literal (seria pesado/arriscado numa tela de login).
Verificado: keyframe ativo, delays 0,1–0,65s. (Screenshot trava por causa do
brilho infinito — limitação do capturador, não do código.)

**Arquivos:** `app/globals.css`.

---

## 2026-06-12 — Login: logo maior e centralizada no palco

**O que mudou:** a logo do palco estava pequena e encostada no canto. Agora o
palco é centralizado (alignItems/textAlign center), a logo cresceu para
`min(420px, 78%)` e ficou centralizada no topo, com headline, partitura e
rótulo também centralizados — presença "onipotente" pedida pelo usuário.

**Arquivos:** `app/login/page.tsx`.

---

## 2026-06-12 — Jornada por escala (sábado de 4h / 44h) + loaders espalhados

**Jornada variável:** funcionário agora tem `escala` (seg_sex / seg_sab /
todos) e horário próprio de sábado (`entrada_sabado`/`saida_sabado`, ex.: turno
de 4h sem intervalo). `jornadaDoDia(f, data)` resolve o horário efetivo por
data; `funcionarioNoDia` aplica na agenda/validação; `cargaSemanalMin` mostra
a carga (ex.: 44h) na tabela. A agenda usa o horário do dia, marca **Folga**
nos dias fora da escala (coluna bloqueada, como ausência) e o servidor bloqueia
alocação em folga (`FOLGA`) e valida o expediente do sábado. Padrão p/ dados
sem escala = seg_sex. **Verificado no Firebase real:** domingo→folga (422),
sábado 11:30→fora do expediente 07:00–11:00 (422), sábado 08:00→ok.
*Obs.: o dashboard ainda usa jornada padrão na média (aproximação).*

**Loaders Tetris espalhados:** carregamento inicial da Rotina do dia e do
Dashboard, e ação de salvar nos modais (CrudManager) agora mostram o
`<Carregando>` (bloquinhos caindo) em vez de nada/"Salvando…".

**Arquivos:** `types/comum.ts`, `types/Funcionario.ts`, `lib/schema.ts`,
`lib/memoryStore.ts`, `lib/calculations.ts`, `services/rotinasService.ts`,
`app/(app)/rotinas/page.tsx`, `app/(app)/funcionarios/page.tsx`,
`app/(app)/dashboard/page.tsx`, `components/CrudManager.tsx`.

---

## 2026-06-12 — Loading "Tetris" (bloquinhos caindo) no lugar do spinner

**O que mudou:** componente `Carregando` com bloquinhos coloridos
(azul/amarelo/verde/vinho, estilo tijolo do sistema) que caem com gravidade e
empilham num loop — remete à agenda de blocos do Orkestria. Substitui o texto
"Carregando…" no `CrudManager` (vale para todas as listas: funcionários,
sedes, locais, tarefas, ausências, parâmetros, usuários, histórico). Tem texto
opcional e um `role=status` oculto p/ leitores de tela. Verificado: keyframe
`tetris-cai` ativo (1,8s), 4 blocos empilhando (screenshot).

**Reutilizável** em outros loadings (rotinas/dashboard) — basta importar
`<Carregando />`.

**Arquivos:** `components/Carregando.tsx`, `app/globals.css`,
`components/CrudManager.tsx`.

---

## 2026-06-12 — Animações mais suaves na Rotina do dia

**O que mudou (feedback "tá muito seco"):** entrada da página mais macia e
viva, sem atrapalhar o uso. (1) `.entra*` com easing cubic-bezier suave e
0,42s (antes 0,25s ease-out), + `.entra-4`. (2) Colunas de funcionário
surgem em **cascata** na agenda (`.col-agenda`, delay via `--d` por índice,
limitado a 8). (3) Cards da paleta com **leve elevação no hover** (afinidade
de arraste). (4) Cards de rotina **nascem com pop** ao serem criados/soltos
(`.pop-card`; só anima no mount, não a cada re-render). Mantido `backwards`
em tudo (não quebra os modais). Verificado: cascata 0/0,05/0,1s, pop nos 3
cards de 12/06, 0 erros.

**Arquivos:** `app/globals.css`, `components/agenda/AgendaGrid.tsx`.

---

## 2026-06-12 — Brilho animado nos blocos da partitura (login)

**O que mudou:** os blocos da partitura, além de entrarem em sequência,
agora têm um brilho suave que os varre em cascata (loop lento de 5,5s,
delays escalonados via `--brilho-delay` inline) — como uma batuta passando
pela partitura. Implementado com `::after` + `overflow:hidden`, dentro de
`@media (prefers-reduced-motion: no-preference)` para respeitar quem prefere
menos animação. Verificado: ::after com `bloco-brilho`, delays 1,2s→3,9s.

**Arquivos:** `app/globals.css`, `app/login/page.tsx`.

---

## 2026-06-12 — Tela de login redesenhada (split + Google)

**O que mudou:** login virou split-screen. Esquerda = "palco" evergreen com a
logo (versão marfim), headline "A rotina da sua equipe, orquestrada." e uma
**partitura animada** (blocos de agenda azul/verde/amarelo/vinho sobre pautas,
revelados em sequência) — amarra o nome à função. Direita = formulário limpo
(e-mail/senha, Entrar) + divisor "ou" + **botão "Entrar com Google"** com o G
oficial. Responsivo: <880px empilha e esconde a partitura. Verificado:
2 colunas no desktop, 1 no mobile, sem estouro, 0 erros de console.

**Importante:** o botão do Google é **só visual por enquanto** — ao clicar
mostra aviso "será habilitado em breve". Tornar funcional = item de Firebase
Authentication (verificar ID token no servidor + casar com a tabela usuarios).

**Arquivos:** `app/login/page.tsx`, `app/globals.css`.

---

## 2026-06-12 — Correção: fichas saíam 2 por página na impressão

**O que mudou (bug reportado):** ao imprimir, duas fichas caíam na mesma
página. O `page-break-after: always` não era respeitado de forma consistente.
Trocado pelo padrão confiável de "um por página": `page-break-before: always`
em cada ficha após a primeira (`.ficha-impressao + .ficha-impressao`) +
`break-inside: avoid` para não partir uma ficha no meio. Também adicionado
`print-color-adjust: exact` para as faixas coloridas do cabeçalho saírem na
impressão. Verificar via Ctrl+P (mudança só em @media print).

**Arquivos:** `app/globals.css`.

---

## 2026-06-12 — Balão de ajuda no estilo "Partitura"

**O que mudou:** o balão flutuante do (?) ganhou a identidade do sistema —
fundo marfim (--cartao), borda firme em tinta evergreen, barra vinho de 5px à
esquerda (assinatura dos alertas) e sombra dura (offset 4px sem blur), no
lugar do balão escuro genérico. Verificado via estilos computados.

**Arquivos:** `components/CrudManager.tsx`.

---

## 2026-06-12 — Ajuda (?) virou balão flutuante no hover

**O que mudou (preferência do usuário):** a ajuda dos campos deixou de
expandir uma caixa inline (que empurrava o formulário) e passou a ser um
**balão flutuante** que aparece ao passar o mouse (ou focar pelo teclado) no
(?). Renderizado em portal no `<body>` com posição fixed calculada a partir
do ícone (centralizado, com flip para cima quando perto do rodapé), z-index
alto e `pointer-events:none` — nunca é cortado pelo modal. Some ao tirar o
mouse/foco. Conteúdo das dicas inalterado.

**Arquivos:** `components/CrudManager.tsx`.

---

## 2026-06-12 — Ajuda contextual (?) nos campos dos modais

**O que mudou (pedido do usuário, foco em leigos):** todo campo de cadastro
pode ter uma `dica` que aparece como um botão **(?)** ao lado do rótulo;
clicar abre/fecha uma caixa com a explicação em linguagem simples. Mecanismo
único no `CrudManager` (vale para todos os modais). Dicas escritas para os
campos com jargão: Tarefas (regra de cálculo, tempo base, quantidade,
frequência, restrição de gênero, etc.), Funcionários (jornada/intervalo),
Locais (metragem/tipo), Parâmetros (chave/valor/escopo) e Usuários (perfil).
Reseta ao abrir/trocar registro. Verificado: 9 campos com (?) no modal de
tarefa, explicação expande ao clicar.

**Arquivos:** `components/CrudManager.tsx`, `app/(app)/tarefas/page.tsx`,
`app/(app)/funcionarios/page.tsx`, `app/(app)/locais/page.tsx`,
`app/(app)/parametros/page.tsx`, `app/(app)/usuarios/page.tsx`.

---

## 2026-06-12 — PDF de apresentação para a diretoria

**O que mudou:** gerado `Orkestria-Contexto.pdf` (na raiz) — versão formatada
do contexto do sistema para o diretor, com a identidade visual (capa com o
símbolo vetorial, cores vinho/evergreen sobre marfim, tabelas e caixas).
Conteúdo fiel ao `CONTEXTO-IA.md`, em linguagem de gestão. Gerador
reproduzível em `scripts/gerar-pdf-contexto.py` (reportlab) — basta rodar
`python scripts/gerar-pdf-contexto.py` para regenerar quando o sistema evoluir.
Cuidado registrado: fonte Helvetica não tem `→`/`−` (usar `›`/`-`) e o texto
de cabeçalho de tabela precisa de cor clara (senão some no fundo verde).

**Arquivos:** `scripts/gerar-pdf-contexto.py`, `Orkestria-Contexto.pdf`.

---

## 2026-06-12 — Restrição de gênero por tarefa (ex.: banheiro feminino)

**O que mudou (pedido do usuário):** tarefas podem exigir gênero específico do
executante. Campo `restricao_genero` na Tarefa (`""`/`feminino`/`masculino`,
opcional p/ compatibilidade). A agenda **bloqueia** (erro `RESTRICAO_GENERO`,
não autorizável) alocar tarefa restrita para funcionário de gênero
incompatível — no cliente e no servidor (`validarAlocacao`).
- Tela de Tarefas: select "Restrição de gênero" + coluna/selo (♀/♂).
- Paleta: marcador ♀/♂ no card da tarefa restrita.
- Cobertura de ausência: só sugere colegas de gênero compatível.
- Seed demo: banheiro feminino → mulheres, masculino → homens.
- Verificado no Firebase real: José (masc.) bloqueado (422), Maria (fem.)
  permitida (201), campo persistido.
- **Nota**: tarefas migradas antes deste campo não têm restrição — definir
  editando a tarefa (ex.: "Higienização de banheiro").

**Arquivos:** `types/comum.ts`, `types/Tarefa.ts`, `lib/schema.ts`,
`lib/memoryStore.ts`, `lib/validations.ts`, `app/(app)/tarefas/page.tsx`,
`components/agenda/TaskPalette.tsx`, `components/agenda/CoberturaPanel.tsx`.

---

## 2026-06-12 — Correção: filtros da paleta estouravam a caixa

**O que mudou:** os `<select>` de Andar/Tipo/Prioridade na paleta de tarefas
vazavam para fora do painel. Causa: colunas `1fr 1fr` têm `min-width:auto`,
então o select (que não encolhe abaixo da maior opção) empurrava a coluna.
Corrigido com `minmax(0,1fr)` nas colunas e `width:100%/minWidth:0/
box-sizing:border-box` nos selects e no input. Verificado: nenhum elemento
ultrapassa a borda da paleta (260px).

**Arquivos:** `components/agenda/TaskPalette.tsx`.

---

## 2026-06-12 — Deploy na Vercel + correção da logo (middleware 307)

**O que mudou:** sistema publicado em https://orkestria-christus.vercel.app
(repositório renomeado para `napa14-design/Orkestria`; remote atualizado).
- **Bug corrigido**: o `matcher` do middleware não excluía arquivos da pasta
  `public/`, então requisições de imagens por usuário deslogado (a logo na
  própria tela de login) eram redirecionadas para `/login` com HTTP 307 em
  vez de servir o PNG. Adicionadas extensões estáticas (png/jpg/svg/…/woff)
  à exceção do matcher. Verificado no ar: todos os assets agora HTTP 200.
- **Lembrete de produção**: na Vercel as variáveis do `.env` são cadastradas
  uma a uma (Environment Variables); `FIREBASE_PRIVATE_KEY` com `\n` literais
  e sem aspas; `COOKIE_SECURE=true` (HTTPS).

**Arquivos:** `middleware.ts`.

---

## 2026-06-12 — Correção: modal colado no menu superior

**O que mudou (bug reportado pelo usuário):** os modais abriam "colados" no
menu e sem escurecer o cabeçalho. Causa raiz: o transform residual das
classes de animação `.entra` (containing block para `position:fixed` — o
modal se posicionava em relação ao conteúdo, não à janela). Correções:
- **Modal agora renderiza em portal no `<body>`** (`createPortal`) — imune a
  qualquer ancestral com transform/animação. Vale para todos os modais
  (cadastros, acompanhamento, planejamento).
- Animações `.entra*` trocadas de `both` para `backwards` (não deixam
  transform residual após terminar).
- **Título do modal agora é sticky**: ao rolar formulários longos em telas
  de 700px, "Novo — X" e o botão fechar continuam visíveis.

Verificado em 1300×700: overlay cobre a janela inteira (cabeçalho escurece),
modal centralizado com folga acima/abaixo, título fixo na rolagem.

**Arquivos:** `components/Modal.tsx`, `app/globals.css`.

---

## 2026-06-12 — Sedes grandes (50+ ASGs) e logos horizontais

**O que mudou:**
- **Paginação de colunas na agenda**: a tela de rotina agora mostra **8
  funcionários por vez** (ordenados alfabeticamente), com barra
  "‹ Funcionários 1–8 de N ›" que só aparece quando a sede tem mais que 8.
  Equipe/cobertura continuam considerando todos; clicar num nome na lista da
  equipe **pula automaticamente para a página** daquela coluna.
- **Busca por funcionário** nos filtros do topo (filtra colunas, equipe e
  cobertura; reseta a página).
- Testado de ponta a ponta com 7 funcionários temporários criados no
  Firestore real (10 no total → 2 páginas, busca, salto de página) e
  removidos ao final.
- **Logos horizontais** (novas artes do usuário) copiadas para
  `public/logo-horizontal-fundo-{claro,escuro}.png` (nomeadas pelo fundo de
  uso): a versão para fundo escuro substituiu símbolo+texto no **cabeçalho**
  (52px) e a clara entrou no cabeçalho das **fichas impressas**.

**Arquivos:** `app/(app)/rotinas/page.tsx`, `components/agenda/FiltersBar.tsx`,
`components/AppShell.tsx`, `app/(app)/rotinas/imprimir/page.tsx`,
`public/logo-horizontal-*.png`.

---

## 2026-06-12 — Responsividade (alvo: notebook 1366×768)

**O que mudou:** breakpoints adicionados ao design system
(`app/globals.css`). Alvo principal confirmado pelo usuário: notebooks
~1300×700 — verificado: paleta 260 + agenda 682 (3 colunas de funcionários)
+ resumo 280, sem estouro.
- **< 1000px**: a tela de rotina empilha (`.linha-rotina` vira coluna) —
  paleta e resumo em largura total, agenda inteira visível (antes ficava com
  4px). Classes novas: `.paleta-tarefas`, `.resumo-lateral`.
- **< 720px**: utilitários `.so-desktop`/`.so-mobile` — o **Acompanhamento
  vira cards empilhados** (funcionário, tarefa, horários, desvio, botão
  registrar em largura total), pensado para o supervisor andando pelo prédio
  com o celular; a tabela some. Nome do usuário some do cabeçalho.
- **< 560px**: formulários de modal (`.form-grade`) viram 1 coluna.
- **Limitação conhecida**: montar rotina por toque (drag-and-drop não existe
  em touch) ficou de fora por decisão — caso de uso real é desktop.

**Arquivos:** `app/globals.css`, `components/agenda/TaskPalette.tsx`,
`components/agenda/OccupancySummary.tsx`, `components/CrudManager.tsx`,
`components/AppShell.tsx`, `app/(app)/rotinas/page.tsx`,
`app/(app)/acompanhamento/page.tsx`.

---

## 2026-06-12 — Arte oficial da logo (PNG) no login

**O que mudou:** o usuário colocou os PNGs da logo na raiz do projeto.
Copiados para `public/` com nomes pelo fundo de uso (atenção — os nomes
originais eram pelo tom do texto, o inverso):
- `public/logo-fundo-claro.png` ← `Logo-escuro.png` (wordmark evergreen,
  para fundos claros/marfim)
- `public/logo-fundo-escuro.png` ← `Logo-claro.png` (wordmark marfim,
  para fundos escuros)

Ambos 1254×1254 com fundo transparente (alpha verificado). O **login agora
usa a arte oficial completa** (símbolo + wordmark + tagline) no lugar do
conjunto recriado em vetor; h1 ficou visualmente oculto para acessibilidade.
O cabeçalho e as fichas seguem com o símbolo vetorial (sem tagline).
Os PNGs originais continuam na raiz (podem ser apagados).

**Arquivos:** `public/logo-fundo-{claro,escuro}.png`, `app/login/page.tsx`.

---

## 2026-06-12 — Conjunto da logo fiel à arte + fantasma de drop na agenda

**O que mudou (feedback do usuário):**
- **Logo como conjunto fiel à arte**: o login agora mostra o lockup completo
  centralizado — símbolo 112px, wordmark "Orkestria" em cor única (sem o "ia"
  destacado) e a tagline "Planeje · Distribua · Otimize · Evolua" com filetes
  vinho laterais, como na arte original. O cabeçalho usa símbolo + wordmark
  sem a tagline. (A arte PNG veio pelo chat — sem o arquivo, o conjunto foi
  recriado em vetor; se o usuário salvar em `public/logo.png` dá para usar a
  arte exata.)
- **Fantasma de drop**: ao arrastar uma tarefa, em vez do tracejado na coluna
  inteira, agora aparece um fantasma tracejado **do tamanho exato da tarefa
  (blocos × altura)** no slot onde ela cairá, com o horário de início no
  canto. Segue o mouse, some ao soltar ou cancelar o arrasto. Implementação:
  estado `blocosArrasto` na página (setado no dragstart da paleta e dos
  cards), prévia `{funcionarioId, slot}` no AgendaGrid; o fantasma só
  renderiza enquanto há item em arrasto.

**Arquivos:** `components/agenda/AgendaGrid.tsx`,
`components/agenda/TaskPalette.tsx`, `app/(app)/rotinas/page.tsx`,
`app/login/page.tsx`, `components/AppShell.tsx`, `app/globals.css`
(removido `.coluna-drop-ativa`).

---

## 2026-06-12 — Logo oficial integrada (símbolo vetorial + favicon)

**O que mudou:** o usuário criou a logo da Orkestria (o "O" em vinho
atravessado pela batuta de maestro, com barras de crescimento dentro;
tagline "Planeje. Distribua. Otimize. Evolua."). Integração feita:
- **Símbolo recriado em SVG vetorial** como componente React
  (`components/LogoOrkestria.tsx`) com variantes `claro` (barras evergreen)
  e `escuro` (barras marfim) + arquivos standalone em
  `public/logo-simbolo-{claro,escuro}.svg` para uso externo.
- **Favicon** (`app/icon.svg`): versão simplificada do símbolo (O + batuta,
  sem barras — que somem em 16px), servida automaticamente pelo Next.
- **Aplicada em**: cabeçalho do app (símbolo 30px + wordmark), tela de login
  (símbolo 88px + tagline em vinho) e fichas de rotina impressas (símbolo 40px
  no cabeçalho de cada ordem de serviço).

**Arquivos:** `components/LogoOrkestria.tsx`, `app/icon.svg`,
`public/logo-simbolo-*.svg`, `components/AppShell.tsx`,
`app/login/page.tsx`, `app/(app)/rotinas/imprimir/page.tsx`.

---

## 2026-06-12 — 🎼 Novo nome (Orkestria) e identidade visual "Partitura"

**O que mudou:**
- **Rename completo**: o sistema agora se chama **Orkestria** ("porque ele
  orquestra as rotinas") — substituído em código, UI (logo "Orkestr·ia"),
  docs, package.json e launch.json.
- **Nova identidade "Partitura"** (escolhida pelo usuário entre 3 direções
  propostas a partir das paletas que ele enviou): marfim de papel de partitura
  (#F5F1E6), tinta evergreen (#223127), **vinho amaranto (#9C0D38)** como
  acento/marca; status retonalizados (azul #2F5D9E, verde #2E7D52, vermelho
  #C73A2B, laranja #D97C26). Fontes: **Fraunces** (display serif), **Albert
  Sans** (corpo), **Spline Sans Mono** (números). Direções descartadas:
  "Maestro" (dark + latão) e "Pauta serena" (slate + celadon).
- **Bug corrigido**: as classes de fonte do next/font estavam no `<body>`,
  mas os tokens `--fonte-*` do globals.css vivem no `:root` — as fontes nunca
  renderizaram desde o início do projeto (caíam no fallback do navegador).
  Movidas para o `<html>`; agora Fraunces/Albert Sans/Spline Sans Mono
  carregam de verdade.

**Arquivos:** `app/layout.tsx` (fontes + fix), `app/globals.css` (paleta),
`components/AppShell.tsx` e `app/login/page.tsx` (marca), rename em ~16
arquivos, `CLAUDE.md`/`CONTEXTO-IA.md`/`docs/05` (identidade e nome).

---

## 2026-06-12 — 🚀 Firebase Firestore EM PRODUÇÃO

**O que mudou:** o usuário ativou o Firestore no console e a configuração foi
concluída de ponta a ponta. **`DATA_SOURCE=firebase` é agora a fonte oficial
de dados** — os dados persistem de verdade (reiniciar o servidor não zera mais
nada).

- Banco "(default)" confirmado no projeto `ociosidade-88ce4`.
- Migração executada (`POST /api/migrar-firebase`): 3 usuários, 3 sedes,
  5 funcionários, 9 locais, 11 tarefas, 9 parâmetros, 3 rotinas, 1 ausência.
- Verificado contra o Firestore real: login (usuarios na nuvem), leituras,
  criação de rotina com validação (conflito → 422), exclusão e histórico de
  auditoria gravado.
- **Os dados atuais são os de demonstração** — basta editar/cadastrar por cima
  pelas telas do sistema.
- Pendência seguinte da Fase 3: Firebase Authentication (senha individual).

**Arquivos:** `.env` (DATA_SOURCE=firebase — não versionado).

---

## 2026-06-12 — Configuração do Firebase real (em andamento)

**O que mudou:** o usuário forneceu o service account do projeto Firebase
`ociosidade-88ce4`. Criado o `.env` com as credenciais (DATA_SOURCE ainda em
`memory`) e o script `scripts/firestore-setup.mjs`, que verifica/cria o banco
Firestore "(default)" em southamerica-east1 e tenta ativar a API.

**Bloqueio encontrado:** a **Cloud Firestore API está desativada** no projeto
e o service account não tem permissão para ativá-la (exige Editor/Owner).
Aguardando o usuário ativar a API (1 clique) ou criar o banco pelo console do
Firebase. **Próximo passo após o desbloqueio:** rodar
`node scripts/firestore-setup.mjs`, depois `POST /api/migrar-firebase` logado
como admin, e por fim trocar `DATA_SOURCE=firebase` no `.env`.

**Arquivos:** `.env` (não versionado), `scripts/firestore-setup.mjs`.

---

## 2026-06-12 — Diário de mudanças e documentação para IA

**O que mudou:** criados o próprio `DIARIO.md` (este arquivo), o `CLAUDE.md`
(instruções automáticas para sessões do Claude Code neste projeto) e o
`CONTEXTO-IA.md` (documento autocontido para uma IA entender o sistema inteiro,
voltado à gerência).

**Arquivos:** `DIARIO.md`, `CLAUDE.md`, `CONTEXTO-IA.md`, `README.md`.

---

## 2026-06-12 — Fase 2 concluída: histórico, redimensionar, override e pendências

**O que mudou:**
- **Histórico de alterações** (tela `/historico` + 11ª aba/coleção `historico`):
  toda escrita em qualquer tabela é registrada automaticamente com autor, ação,
  campos alterados e horário. Implementado como decorator do `DataSource`
  (`lib/historico.ts`) + AsyncLocalStorage com o e-mail da sessão
  (`lib/contextoUsuario.ts`) — nenhum serviço precisa logar manualmente.
- **Redimensionar card na agenda**: alça inferior (⠿⠿) arrastável em incrementos
  de bloco; servidor recalcula blocos/fim e revalida conflitos.
- **Autorização manual** (regras 6 e 7): conflito de intervalo/sobreposição
  agora pode ser autorizado com confirmação; a rotina recebe a marca
  "[Autorizado manualmente]" na observação. Demais bloqueios continuam rígidos.
- **Alerta de dias sem registro**: banner no Acompanhamento lista os dias da
  última semana com tarefas planejadas sem status; clique abre o dia.

**Arquivos:** `lib/historico.ts`, `lib/contextoUsuario.ts`, `lib/api.ts`,
`app/api/historico/`, `app/(app)/historico/`, `components/agenda/AgendaGrid.tsx`,
`services/rotinasService.ts` (forcar + tempo_previsto_min),
`app/(app)/rotinas/page.tsx`, `app/(app)/acompanhamento/page.tsx`.

---

## 2026-06-12 — Ajuste de tempos padrão, visão semanal e proteção contra exclusão

**O que mudou:**
- **Sugestão de ajuste de tempo padrão** (dashboard): com ≥3 execuções reais e
  mediana desviando ≥15% do previsto atual (parâmetros `min_execucoes_ajuste` e
  `desvio_ajuste_percentual`), o sistema sugere o novo tempo base respeitando a
  regra de cálculo (min/m², min/unidade, fixo) — aplicável com 1 clique.
- **Visão semanal**: alternância Dia/Semana na tela de rotina; grade
  funcionário × dia com resumo (tarefas, tempo, ocupação colorida, ausência);
  clique na célula abre o dia.
- **Inativar em vez de excluir**: exclusão de sede/funcionário/local/tarefa é
  bloqueada (HTTP 422) quando há histórico vinculado, com orientação a inativar.

**Arquivos:** `components/SugestoesAjuste.tsx`, `components/agenda/SemanaGrid.tsx`,
`components/agenda/FiltersBar.tsx`, `app/(app)/dashboard/page.tsx`,
`services/{funcionarios,tarefas,locais,sedes}Service.ts`, `types/Parametro.ts`,
`lib/calculations.ts` (mediana).

---

## 2026-06-12 — Ausências/cobertura, fichas imprimíveis e cobertura de frequência

**O que mudou:**
- **Ausências** (tela `/ausencias` + 10ª aba `ausencias`): falta, atestado,
  férias, folga por período. Coluna do ausente fica hachurada/bloqueada na
  agenda; alocação rejeitada no cliente e no servidor; duplicação/modelos pulam
  ausentes no destino.
- **Painel de cobertura**: tarefas planejadas de ausentes viram "órfãs", com
  sugestão de colegas ordenados por ociosidade e botão "Mover →".
- **Fichas de rotina imprimíveis** (`/rotinas/imprimir`, botão "🖨 Fichas"):
  ordem de serviço em papel por funcionário, com assinaturas, uma página por
  ficha (os ASGs não usam o sistema).
- **Painel "Ficou de fora hoje"**: tarefas diárias sem alocação + periódicas
  vencidas (semanal 7d, quinzenal 14d, mensal 30d, janela de 31 dias).

**Arquivos:** `types/Ausencia.ts`, `services/ausenciasService.ts`,
`app/api/ausencias/`, `app/(app)/ausencias/`, `components/agenda/CoberturaPanel.tsx`,
`components/agenda/PendenciasPanel.tsx`, `app/(app)/rotinas/imprimir/`,
`app/globals.css` (@media print).

---

## 2026-06-12 — Banco definitivo trocado para Firebase Firestore

**O que mudou:** a pedido do usuário, a Fase 3 deixou de ser Supabase e passou
a ser **Firebase Firestore**. Implementado `FirebaseDataSource`
(`lib/firebaseClient.ts`, firebase-admin, transação no atualizar),
`DATA_SOURCE=firebase` no factory, endpoint `POST /api/migrar-firebase`
(admin; copia todas as tabelas da fonte atual para o Firestore, idempotente) e
documentação `docs/07-migracao-firebase.md` (substituiu a de Supabase).
**Atenção:** ainda não testado contra um projeto Firestore real (sem
credenciais na máquina) — o primeiro `migrar-firebase` real é o teste final.

**Arquivos:** `lib/firebaseClient.ts`, `lib/datasource.ts`,
`app/api/migrar-firebase/`, `.env.example`, `docs/07-migracao-firebase.md`.

---

## 2026-06-12 — Modelos de rotina, exportação CSV e gestão de usuários

**O que mudou:**
- **Modelos de rotina** (9ª aba `modelos_rotina`): salvar o dia montado com um
  nome e aplicá-lo em qualquer período (datas + dias da semana); conflitos no
  destino são pulados e contados. Modal "⧉ Duplicar / Modelos" na tela de rotina.
- **Duplicar para período** (substituiu o prompt de data única).
- **Exportação CSV** (Excel pt-BR: separador `;`, BOM UTF-8) no dashboard e no
  acompanhamento, incluindo desvio e justificativa.
- **Tela de usuários** (`/usuarios`, só admin) com perfis e sede.

**Arquivos:** `services/modelosService.ts`, `app/api/modelos/`,
`components/agenda/ModalPlanejamento.tsx`, `lib/csv.ts`,
`app/(app)/usuarios/`, `app/api/usuarios/`.

---

## 2026-06-12 — Fase 2 iniciada: acompanhamento realizado × previsto

**O que mudou:** tela `/acompanhamento` para registrar o que de fato aconteceu:
status realizado (6 opções), horários/tempo real (com "calcular pelo horário"),
desvio em tempo real no modal e **justificativa obrigatória** quando o desvio
passa do parâmetro (30%) ou o status é crítico — validado no cliente e no
servidor. Dashboard ganhou KPI "Tempo realizado" e "Top 10 desvios previsto ×
realizado". Registrar execução sincroniza o status da rotina na agenda.

**Arquivos:** `app/(app)/acompanhamento/`, `services/execucoesService.ts`,
`app/(app)/dashboard/page.tsx`.

---

## 2026-06-12 — MVP completo (criação do projeto)

**O que mudou:** projeto criado do zero — Next.js 15 + React 19 + TypeScript.
- **Arquitetura**: frontend → API interna → serviços → `DataSource`
  (interface única; implementações em memória/demo e Google Sheets). A
  interface nunca sabe de onde vêm os dados.
- **Cadastros**: sedes, funcionários (jornada líquida automática), locais
  (sempre com sede), tarefas (sempre com local, sede herdada, 4 regras de
  cálculo), parâmetros (globais/por sede, com auditoria).
- **Agenda visual** (`/rotinas`): blocos de 30min parametrizáveis,
  drag-and-drop nativo, intervalo hachurado, validação dupla
  (cliente + servidor) de conflito/intervalo/expediente, alerta de sobrecarga,
  salvamento automático por ação, painel de ocupação
  (subutilizado/adequado/alta/sobrecarga).
- **Dashboard** com KPIs e rankings; **login** por e-mail cadastrado + senha
  única (cookie HMAC); permissões por perfil e por sede.
- **Modo demo** (`DATA_SOURCE=memory`) com dados de exemplo; setup automático
  das abas do Sheets (`POST /api/setup`).
- Documentação completa em `docs/01..07`.

**Decisões importantes:** campos em snake_case (espelham Sheets/Firestore);
cálculos puros em `lib/calculations.ts` (rodam no cliente e no servidor);
rotina guarda `tempo_previsto_min` (real, para produtividade) e
`tempo_visual_min` (arredondado em blocos, só para a agenda); cookie sem flag
`Secure` por padrão (uso interno em HTTP/LAN — ativar `COOKIE_SECURE=true`
atrás de HTTPS).

**Credenciais demo:** `admin@empresa.com` / `supervisor.aldeota@empresa.com` /
`gerencia@empresa.com` — senha `mudar123`.
