"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import CrudManager from "@/components/CrudManager";
import { useSessao } from "@/components/SessaoContexto";
import { podeAlterarSede, podeCriarNoCatalogo, podeEscrever, sedesPermitidas } from "@/lib/permissions";
import { nivelPrioridade, rotuloPrioridade, tempoPrevistoMin } from "@/lib/calculations";
import { apiPut, ErroApi, fetcher } from "@/lib/clientApi";
import { formatarDuracao, rotularDiasSemana } from "@/lib/dateUtils";
import { escolhaDoHorario } from "@/lib/remanejoAuto";
import type {
  TipoLocalCatalogo, Categoria, Local, Requisito, Sede, Tarefa } from "@/types";

/**
 * Marcar "pesada" num clique, na própria lista (19/11/2026): é o que alimenta o "Serviço pesado"
 * do Dashboard, e abrir o formulário tarefa por tarefa era o que impedia o catálogo de ser
 * classificado. A rota padrão guarda a duração de cada item, então o tempo gerado não muda.
 */
function EsforcoDaTarefa({ tarefa, pode }: { tarefa: Tarefa; pode: boolean }) {
  const [salvando, setSalvando] = useState(false);
  // O que acabou de ser salvo vale na hora: a lista do CrudManager não se refaz com o mutate.
  const [salvo, setSalvo] = useState<Tarefa["tipo_servico"]>();
  // Se a lista se refizer (ex.: edição pelo formulário), vale o que veio do banco.
  useEffect(() => setSalvo(undefined), [tarefa.tipo_servico]);
  const natureza = salvo ?? tarefa.tipo_servico;
  if (natureza === "desincrustante") return <span className="selo selo-laranja">desincrustante ×2,0</span>;
  const pesada = natureza === "pesada";
  if (!pode) return pesada ? <span className="selo selo-laranja">pesada ×1,5</span> : <span style={{ color: "var(--tinta-3)", fontSize: 12 }}>rotina</span>;
  async function alternar() {
    setSalvando(true);
    try {
      const nova = pesada ? "rotina" : "pesada";
      await apiPut(`/api/tarefas/${tarefa.id}`, { tipo_servico: nova });
      setSalvo(nova);
    } catch (e) {
      alert(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }
  return (
    <button
      type="button"
      className={`btn btn-mini${pesada ? "" : " btn-fantasma"}`}
      aria-pressed={pesada}
      disabled={salvando}
      onClick={() => void alternar()}
      title={pesada ? "Marcada como pesada. Clique para voltar a rotina." : "Clique para marcar como pesada: carga, mobiliário, laboratório, lavagem pesada…"}
    >
      {pesada ? "◼ pesada" : "◻ pesada"}
    </button>
  );
}

const REGRAS = [
  { valor: "fixo", rotulo: "Tempo fixo" },
  { valor: "por_m2", rotulo: "Por m² (× metragem do local)" },
  { valor: "por_unidade", rotulo: "Por unidade (× quantidade)" },
  { valor: "manual", rotulo: "Manual" },
];

const TIPOS_SERVICO = [
  { valor: "rotina", rotulo: "Rotina (manutenção) ×1,0" },
  { valor: "pesada", rotulo: "Pesada (reforçada) ×1,5" },
  { valor: "desincrustante", rotulo: "Desincrustante (encardido) ×2,0" },
];

const FREQUENCIAS = [
  { valor: "diaria", rotulo: "Diária" },
  { valor: "semanal", rotulo: "Semanal" },
  { valor: "quinzenal", rotulo: "Quinzenal" },
  { valor: "mensal", rotulo: "Mensal" },
  { valor: "sob_demanda", rotulo: "Sob demanda" },
];

const PRIORIDADES = [
  { valor: "alta", rotulo: "Alta" },
  { valor: "media", rotulo: "Média (ou a do tipo do local)" },
  { valor: "baixa", rotulo: "Baixa" },
];

const RESTRICOES_GENERO = [
  { valor: "", rotulo: "Sem restrição (qualquer ASG)" },
  { valor: "feminino", rotulo: "Apenas mulheres" },
  { valor: "masculino", rotulo: "Apenas homens" },
];

export default function PaginaTarefas() {
  const sessao = useSessao();
  // O atalho "+ novo" só existe para quem o servidor deixaria criar — senão
  // seria um botão que promete e devolve 403.
  const podeCriarCatalogo = !sessao || podeCriarNoCatalogo(sessao);
  const { data: sedes } = useSWR<Sede[]>("/api/sedes", fetcher);
  // Locais de TODAS as sedes que a pessoa opera. `/api/locais` sem `?sede` só
  // devolve a principal para quem tem escopo: o coordenador com sede extra não
  // achava o local da outra sede e o "+ novo" o levava a duplicá-lo (auditoria,
  // 20/10/2026). Quem vê todas as sedes continua numa chamada só.
  const sedesDoEscopo = sessao ? sedesPermitidas(sessao) : null;
  const chaveLocais =
    sedesDoEscopo && sedesDoEscopo.length > 1 ? `locais-das-sedes:${sedesDoEscopo.join(",")}` : "/api/locais";
  const { data: locais, mutate: mutateLocais } = useSWR<Local[]>(chaveLocais, (chave: string): Promise<Local[]> =>
    chave === "/api/locais"
      ? (fetcher(chave) as Promise<Local[]>)
      : Promise.all(sedesDoEscopo!.map((id) => fetcher(`/api/locais?sede=${encodeURIComponent(id)}`) as Promise<Local[]>)).then(
          (listas) => listas.flat(),
        ),
  );
  const { data: tiposLocal } = useSWR<TipoLocalCatalogo[]>("/api/tipos-local", fetcher);
  // Mesmo mapa que o servidor monta: o número da tela tem de bater com o gravado.
  const fatorDoTipo = useMemo(
    () =>
      new Map(
        (tiposLocal ?? [])
          .filter((t) => Number(t.fator_intensidade) > 0)
          .map((t) => [t.id, Number(t.fator_intensidade)] as const),
      ),
    [tiposLocal],
  );
  const { data: categorias, mutate: mutateCategorias } = useSWR<Categoria[]>(
    "/api/categorias",
    fetcher,
  );
  const { data: requisitos } = useSWR<Requisito[]>("/api/requisitos", fetcher);

  const nomeSede = (id: string) => sedes?.find((s) => s.id === id)?.nome_sede ?? id;
  const localPorId = (id: string) => locais?.find((l) => l.id === id);
  const categoriaPorId = (id?: string) => categorias?.find((c) => c.id === id);
  const requisitosDe = (csv?: string) =>
    (csv ?? "").split(",").filter(Boolean).map((id) => requisitos?.find((r) => r.id === id)).filter(Boolean) as Requisito[];

  /**
   * A multiplicação escrita com os números que a pessoa acabou de digitar.
   *
   * É a cura da dúvida em "tempo base" e "quantidade": explicar a regra por
   * escrito não convence ninguém — ver `20 min × 3 = 60 min` convence.
   * Não inclui os multiplicadores de intensidade/serviço de propósito: aqui o
   * objetivo é a conta da regra, e a soma de fatores viraria outra confusão.
   */
  function contaDoTempo(form: Record<string, unknown>): string {
    const base = Number(form.tempo_base_min ?? 0);
    if (!base) return "";
    const regra = String(form.regra_calculo ?? "");
    if (regra === "por_unidade") {
      const qtd = Number(form.quantidade ?? 1) || 1;
      return `${base} min × ${qtd} unidade${qtd === 1 ? "" : "s"} = ${formatarDuracao(base * qtd)}`;
    }
    if (regra === "por_m2") {
      const local = localPorId(String(form.local_id ?? ""));
      if (!local) return `${base} min por m² — escolha o local para ver o total`;
      if (!local.metragem)
        return `${local.nome_local} está sem metragem — o total sairia zero`;
      return `${base} min/m² × ${local.metragem} m² = ${formatarDuracao(base * local.metragem)}`;
    }
    return `Tempo total da tarefa: ${formatarDuracao(base)}`;
  }

  return (
    <CrudManager<Tarefa>
      titulo="Tarefas"
      subtitulo="Serviços atribuíveis. A sede é herdada automaticamente do local selecionado."
      endpoint="/api/tarefas"
      porSede
      textoNovo="+ Nova tarefa"
      vazio="Cadastre os serviços que a equipe executa. Cada tarefa pertence a um local (a sede vem dele)."
      campos={[
        {
          key: "nome_tarefa",
          rotulo: "Nome da tarefa",
          tipo: "texto",
          obrigatorio: true,
          dica: "O nome do serviço que será feito, como aparecerá na agenda. Ex.: \"Limpeza concorrente\", \"Higienização de banheiro\", \"Coleta de resíduos\".",
        },
        {
          key: "categoria_id",
          rotulo: "Categoria",
          tipo: "select",
          opcoes: (categorias ?? [])
            .filter((c) => c.ativo)
            .map((c) => ({ valor: c.id, rotulo: c.nome })),
          ajuda: "Catálogo gerenciado em Categorias (admin) · dá para criar aqui",
          criarInline: !podeCriarCatalogo ? undefined : {
            titulo: "Nova categoria",
            endpoint: "/api/categorias",
            campos: [
              { key: "nome", rotulo: "Nome", tipo: "texto", obrigatorio: true, inteira: true },
              { key: "descricao", rotulo: "Descrição", tipo: "texto", inteira: true },
              {
                key: "cor",
                rotulo: "Cor",
                tipo: "texto",
                padrao: "#2f6f4f",
                ajuda: "Hex, ex.: #2f6f4f — pinta a espinha do card na agenda",
              },
              { key: "ativo", rotulo: "Ativa", tipo: "checkbox", padrao: true },
            ],
            paraOpcao: (novo) => ({ valor: String(novo.id), rotulo: String(novo.nome) }),
            aoCriado: () => void mutateCategorias(),
          },
          dica: "A categoria de atividade que agrupa esta tarefa (ex.: Higienização, Coleta). Usada nos filtros da paleta e na recalibração em cascata. O catálogo é gerenciado na tela Categorias.",
        },
        {
          key: "tipo_tarefa",
          rotulo: "Tipo (texto livre)",
          tipo: "texto",
          ajuda: "Rótulo livre opcional — prefira a Categoria acima",
          dica: "Campo de texto livre legado, anterior à camada de Categorias. Pode usar para uma observação fina de tipo, mas o agrupamento oficial agora é a Categoria.",
        },
        {
          key: "local_id",
          rotulo: "Local",
          tipo: "select",
          obrigatorio: true,
          opcoes: (locais ?? []).map((l) => ({
            valor: l.id,
            rotulo: `${l.nome_local} (${l.andar}) — ${nomeSede(l.sede_id)}`,
          })),
          ajuda: "Obrigatório — a sede vem do local · dá para criar aqui",
          inteira: true,
          // Faltou o local? Cria aqui mesmo, em vez de largar o formulário e ir a
          // Estrutura › Locais (pedido da reunião de 19/10/2026). Só o essencial;
          // metragem e intensidade se completam depois em Locais.
          criarInline: !sessao || !podeEscrever(sessao) ? undefined : {
            titulo: "Novo local",
            endpoint: "/api/locais",
            campos: [
              {
                key: "sede_id",
                rotulo: "Sede",
                tipo: "select",
                obrigatorio: true,
                inteira: true,
                opcoes: (sedes ?? []).map((s) => ({ valor: s.id, rotulo: s.nome_sede })),
              },
              { key: "nome_local", rotulo: "Nome do local", tipo: "texto", obrigatorio: true, inteira: true },
              { key: "andar", rotulo: "Andar", tipo: "texto", padrao: "Térreo" },
              {
                key: "tipo_local",
                rotulo: "Tipo",
                tipo: "select",
                obrigatorio: true,
                opcoes: (tiposLocal ?? []).filter((t) => t.ativo).map((t) => ({ valor: t.id, rotulo: t.nome })),
              },
              { key: "metragem", rotulo: "Metragem (m²)", tipo: "numero", passo: "0.1", padrao: 0 },
              { key: "ativo", rotulo: "Ativo", tipo: "checkbox", padrao: true },
            ],
            paraOpcao: (novo) => ({
              valor: String(novo.id),
              rotulo: `${String(novo.nome_local)} (${String(novo.andar ?? "")}) — ${nomeSede(String(novo.sede_id))}`,
            }),
            aoCriado: () => void mutateLocais(),
          },
          dica: "Onde a tarefa é executada. Ao escolher o local, o sistema já sabe automaticamente a sede e a metragem (m²) dele — por isso não existe tarefa sem local.",
        },
        {
          key: "regra_calculo",
          rotulo: "Regra de cálculo",
          tipo: "select",
          obrigatorio: true,
          opcoes: REGRAS,
          dica: "Como o sistema descobre quanto tempo a tarefa leva. • FIXO: sempre o mesmo tempo (ex.: repor material = 15 min). • POR M²: multiplica o tempo pela metragem do local (ex.: 1 min/m² numa sala de 80 m² = 80 min). • POR UNIDADE: multiplica pela quantidade (ex.: 20 min × 3 banheiros = 60 min). • MANUAL: você digita o tempo na mão.",
        },
        {
          key: "tipo_servico",
          rotulo: "Tipo de serviço",
          tipo: "select",
          padrao: "rotina",
          opcoes: TIPOS_SERVICO,
          ajuda: "Multiplica o tempo previsto pela natureza do esforço",
          dica: "A natureza do esforço de limpeza, que multiplica o tempo previsto. • ROTINA: manutenção do dia a dia (×1,0). • PESADA: limpeza reforçada/profunda (×1,5). • DESINCRUSTANTE: remover sujeira aderida/encardido (×2,0). Combina-se com a intensidade do ambiente (cadastrada no Local): o tempo final = m² × intensidade do local × tipo de serviço.",
        },
        {
          key: "tempo_base_min",
          // O rótulo muda com a regra: "tempo base" não diz de quê, e a mesma
          // caixa significa total, min/m² ou min por unidade.
          rotulo: "Tempo base (min)",
          tipo: "numero",
          passo: "0.1",
          obrigatorio: true,
          // A conta ao vivo é o que mata a dúvida: em vez de explicar a regra,
          // mostrar a multiplicação com os números que a pessoa acabou de pôr.
          ajuda: (form) => contaDoTempo(form),
          dica: "O número que entra na conta da regra acima, sempre em minutos. Se a regra é FIXO ou MANUAL, é o tempo total da tarefa. Se é POR M², é quantos minutos cada m² leva (ex.: 1). Se é POR UNIDADE, é quantos minutos cada unidade leva (ex.: 20).",
        },
        {
          key: "quantidade",
          rotulo: "Quantas unidades",
          tipo: "numero",
          padrao: 1,
          // Sem repetir a conta: ela já aparece no campo ao lado, e duplicar
          // faria a ajuda quebrar em duas linhas sem dizer nada novo.
          ajuda: "Ex.: 3 banheiros, 5 lixeiras, 30 carteiras",
          dica: "Quantas unidades a tarefa cobre. O tempo base é multiplicado por este número: 20 min × 3 banheiros = 60 min.",
          // Só aparece na regra que a usa. Antes ficava visível sempre, e campo
          // que aparece sem servir ensina a preencher no chute.
          mostrarSe: (f) => f.regra_calculo === "por_unidade",
        },
        {
          key: "espera",
          rotulo: "A pessoa fica livre durante a tarefa",
          tipo: "checkbox",
          padrao: false,
          inteira: true,
          ajuda: "Ex.: café — coloca a água e sai. Não gera conflito de horário",
          dica: "Marque quando o equipamento trabalha e a pessoa não: o café na cafeteira, a máquina em ciclo. Assim ela pode ter outra tarefa no mesmo horário, sem o sistema acusar conflito. IMPORTANTE: no tempo base informe os minutos QUE A PESSOA GASTA (colocar a água, ligar), não o tempo do equipamento — é o tempo dela que entra na ocupação e na ociosidade.",
        },
        {
          key: "frequencia",
          rotulo: "Frequência",
          tipo: "select",
          opcoes: FREQUENCIAS,
          padrao: "diaria",
          dica: "Com que regularidade a tarefa deveria ser feita. Ajuda o painel \"Ficou de fora hoje\" a avisar quando uma tarefa diária não foi alocada ou uma semanal/mensal está vencida. Não cria a tarefa sozinho — é o coordenador que monta a agenda.",
        },
        {
          key: "dias_semana",
          rotulo: "Dias da semana",
          tipo: "dias_semana",
          inteira: true,
          mostrarSe: (f) => f.frequencia === "semanal",
          ajuda: "Opcional — deixe sem marcar para \"1× por semana\" (janela de 7 dias).",
          dica: "Periodicidade fina: marque os dias fixos em que a tarefa deve ser feita (ex.: terça e quinta). O painel \"Ficou de fora hoje\" passa a cobrar a tarefa exatamente nesses dias, em vez de uma vez a cada 7 dias. Marcar 2 dias equivale a \"2× por semana\". Vale só para frequência Semanal.",
        },
        {
          key: "prioridade",
          rotulo: "Prioridade",
          tipo: "select",
          opcoes: PRIORIDADES,
          padrao: "media",
          dica: "Quando alguém falta e ninguém tem o horário livre, a Central propõe que quem está numa tarefa de prioridade MENOR cubra a da falta (baixa é cedida antes de média). Deixe em Média para seguir o tipo do local: banheiro, copa e consultório contam como alta; escada, área externa, almoxarifado e auditório como baixa. Marque Alta ou Baixa para a exceção — ex.: a sala de aula (alta) e a sala de judô sem aula (baixa).",
        },
        {
          key: "restricao_genero",
          rotulo: "Restrição de gênero",
          tipo: "select",
          padrao: "",
          opcoes: RESTRICOES_GENERO,
          ajuda: "Ex.: banheiro feminino → só ASG mulheres podem ser alocadas",
          dica: "Restringe quem pode executar a tarefa por gênero. Ex.: limpeza de banheiro feminino marcada como \"Apenas mulheres\" — a agenda bloqueia alocar essa tarefa para um homem. Deixe \"Sem restrição\" quando qualquer ASG pode fazer.",
        },
        {
          key: "qualquer_horario",
          rotulo: "Qualquer horário",
          tipo: "checkbox",
          padrao: true,
          // Caixa que já vem marcada não é escolha (auditoria): a tarefa antiga sem
          // escolha abre DESMARCADA e com `null`, que o servidor não grava. Só clicar
          // grava. A tarefa nova vem marcada (`padrao`), como o dono desenhou.
          valorInicial: escolhaDoHorario,
          ajuda: (f) =>
            f.qualquer_horario === null
              ? "Ainda não escolhido. Até escolher, se alguém faltar, uma tarefa crítica só passa a outra pessoa no mesmo horário."
              : f.critica === true && f.qualquer_horario === true
                ? "Crítica em qualquer horário: se alguém faltar, o sistema pode passá-la a outra pessoa em outro horário do dia."
                : "",
          dica: "Marcado, a tarefa pode ser feita em qualquer hora do expediente. Desmarque para dizer a janela em que ela tem de ser feita (ex.: café entre 06:30 e 07:30). A agenda não deixa alocar fora da janela, e o remanejo automático da tarefa crítica também respeita: com janela, ela só muda de horário dentro dela; com \"qualquer horário\", pode ir para outro horário do dia.",
        },
        {
          key: "janela_inicio",
          rotulo: "Janela: início",
          tipo: "hora",
          mostrarSe: (f) => f.qualquer_horario !== true,
          // Obrigatória só com a caixa desmarcada de propósito (o servidor confere);
          // na tarefa antiga ainda sem escolha, preencher é opcional.
          ajuda: (f) => (f.qualquer_horario === false ? "Obrigatória: a tarefa não é de qualquer horário." : "Opcional enquanto não escolher."),
          dica: "Se a tarefa só pode ocorrer num horário específico, informe o início da janela (ex.: 13:00 para limpar o refeitório só após o almoço).",
        },
        {
          key: "janela_fim",
          rotulo: "Janela: fim",
          tipo: "hora",
          mostrarSe: (f) => f.qualquer_horario !== true,
          dica: "Fim da janela em que a tarefa pode ocorrer. A agenda bloqueia alocar a tarefa fora desse intervalo.",
        },
        {
          key: "tempo_referencia",
          rotulo: "Tempo é só referência",
          tipo: "checkbox",
          padrao: false,
          dica: "Marque quando o tempo previsto é apenas uma base e a execução varia muito (ex.: montagem de palco). Assim o sistema NÃO cobra justificativa de desvio, não inclui a tarefa no \"Top desvios\" nem nas sugestões de ajuste — evita poluir os indicadores com falsos desvios.",
        },
        {
          key: "presenca",
          rotulo: "Presença / plantão",
          tipo: "checkbox",
          padrao: false,
          dica: "Marque para atividades de permanência (ex.: acompanhar alunos no intervalo, plantão). É tempo ocupado e necessário: o sistema NÃO cobra desvio (a duração varia por contexto, não é erro de estimativa). Diferente de \"tempo é referência\" só no sentido — aqui é tempo de permanência, não de produção.",
        },
        {
          key: "critica",
          rotulo: "Crítica (circuito essencial)",
          tipo: "checkbox",
          padrao: false,
          dica: "Marque tarefas que NÃO podem deixar de ser feitas (ex.: higienização de banheiro). Quando uma crítica fica sem alocação no dia, o painel \"Ficou de fora hoje\" mostra um alerta de “Circuito essencial descoberto” em destaque máximo (vermelho), separado das demais pendências. Diferente de prioridade, que só ordena.",
        },
        {
          key: "critica_dias",
          rotulo: "Crítica em quais dias",
          tipo: "dias_semana",
          inteira: true,
          mostrarSe: (f) => f.critica === true,
          ajuda: "Sem marcar nenhum dia, é crítica todo dia.",
          dica: "Marque só os dias em que a tarefa não pode faltar (ex.: refeitório só na sexta). Nos outros dias ela é uma tarefa comum: pode ceder lugar numa troca e não entra no circuito essencial. Quando alguém falta, a tarefa crítica do dia passa sozinha para outra pessoa, e a Central e a Agenda avisam quem assumiu.",
        },
        {
          key: "depende_calendario",
          rotulo: "Depende do calendário acadêmico",
          tipo: "checkbox",
          padrao: false,
          dica: "Marque para tarefas que só fazem sentido em período letivo (ex.: limpeza de sala de aula). Fora do período (férias/recesso), elas deixam de ser cobradas no painel \"Ficou de fora hoje\". O calendário é cadastrado em Estrutura → Calendário acadêmico, por sede.",
        },
        {
          key: "requisitos",
          rotulo: "Requisitos de execução",
          tipo: "multiselect",
          inteira: true,
          opcoes: (requisitos ?? []).filter((r) => r.ativo).map((r) => ({ valor: r.id, rotulo: r.nome })),
          ajuda: "Catálogo gerenciado em Requisitos (admin)",
          dica: "Aptidões/treinamentos que o executante precisa ter (a agenda bloqueia quem não tem ou está vencido) e EPIs exigidos (lembrete). Selecione os que esta tarefa demanda. Tarefa nova sem EPI marcado recebe os EPIs padrão do tipo do local; para tirar, edite depois.",
        },
        { key: "ativo", rotulo: "Ativa", tipo: "checkbox", padrao: true },
        { key: "observacoes", rotulo: "Observações", tipo: "textarea", inteira: true },
      ]}
      exportar={{
        nome: "Tarefas",
        colunas: [
          { titulo: "Tarefa", valor: (t) => t.nome_tarefa, largura: 42 },
          { titulo: "Sede", valor: (t) => nomeSede(t.sede_id), largura: 22 },
          { titulo: "Local", valor: (t) => localPorId(t.local_id)?.nome_local ?? "", largura: 30 },
          { titulo: "Categoria", valor: (t) => categoriaPorId(t.categoria_id)?.nome ?? "", largura: 20 },
          { titulo: "Regra", valor: (t) => REGRAS.find((r) => r.valor === t.regra_calculo)?.rotulo.split(" (")[0] ?? t.regra_calculo, largura: 14 },
          { titulo: "Tempo previsto (min)", valor: (t) => tempoPrevistoMin(t, localPorId(t.local_id), fatorDoTipo), tipo: "inteiro", largura: 19 },
          {
            titulo: "m²/hora",
            tipo: "inteiro",
            valor: (t) => {
              const l = localPorId(t.local_id);
              const min = tempoPrevistoMin(t, l, fatorDoTipo);
              return l?.metragem && min ? Math.round(l.metragem / (min / 60)) : null;
            },
          },
          { titulo: "Prioridade", valor: (t) => rotuloPrioridade(nivelPrioridade(t, localPorId(t.local_id))), largura: 11 },
          { titulo: "Esforço", valor: (t) => TIPOS_SERVICO.find((x) => x.valor === t.tipo_servico)?.rotulo.split(" (")[0] ?? "", largura: 14 },
          { titulo: "Frequência", valor: (t) => FREQUENCIAS.find((f) => f.valor === t.frequencia)?.rotulo ?? t.frequencia, largura: 12 },
          { titulo: "Dias", valor: (t) => (t.frequencia === "semanal" && t.dias_semana ? rotularDiasSemana(t.dias_semana) : ""), largura: 14 },
          { titulo: "Janela", valor: (t) => (t.janela_inicio && t.janela_fim ? `${t.janela_inicio}–${t.janela_fim}` : ""), largura: 12 },
          { titulo: "Crítica", valor: (t) => (t.critica ? (t.critica_dias ? `Sim (${rotularDiasSemana(t.critica_dias)})` : "Sim") : ""), largura: 12 },
          { titulo: "Só para", valor: (t) => (t.restricao_genero === "feminino" ? "Mulheres" : t.restricao_genero === "masculino" ? "Homens" : ""), largura: 10 },
          { titulo: "Status", valor: (t) => (t.ativo ? "Ativa" : "Inativa"), largura: 9 },
          { titulo: "Observações", valor: (t) => t.observacoes, largura: 40 },
        ],
      }}
      colunas={[
        { key: "nome_tarefa", rotulo: "Tarefa" },
        {
          key: "local_id",
          rotulo: "Local / Sede",
          ordenar: (t) => localPorId(t.local_id)?.nome_local ?? "",
          render: (t) => {
            const l = localPorId(t.local_id);
            return l ? `${l.nome_local} — ${nomeSede(l.sede_id)}` : t.local_id;
          },
        },
        {
          key: "categoria_id",
          rotulo: "Categoria",
          ordenar: (t) => categoriaPorId(t.categoria_id)?.nome ?? "",
          render: (t) => {
            const c = categoriaPorId(t.categoria_id);
            if (!c) return <span style={{ color: "var(--tinta-3)", fontSize: 12 }}>—</span>;
            return (
              <span
                className="selo"
                style={{ background: c.cor || "var(--papel-3)", color: "#fff", borderColor: c.cor || "var(--tinta)" }}
              >
                {c.nome}
              </span>
            );
          },
        },
        {
          key: "regra_calculo",
          rotulo: "Regra",
          render: (t) => REGRAS.find((r) => r.valor === t.regra_calculo)?.rotulo.split(" (")[0] ?? t.regra_calculo,
        },
        {
          key: "tempo_base_min",
          rotulo: "Tempo previsto",
          ordenar: (t) => tempoPrevistoMin(t, localPorId(t.local_id), fatorDoTipo),
          render: (t) => (
            <strong className="num">
              {formatarDuracao(tempoPrevistoMin(t, localPorId(t.local_id), fatorDoTipo))}
            </strong>
          ),
        },
        {
          key: "produtividade",
          rotulo: "m²/hora",
          ordenar: (t) => {
            const l = localPorId(t.local_id);
            const min = tempoPrevistoMin(t, l, fatorDoTipo);
            return l?.metragem && min ? l.metragem / (min / 60) : null;
          },
          /**
           * A produtividade que RESULTA do tempo, não a que foi arbitrada.
           *
           * É o mesmo número que a planilha do Pré Sul calculava numa coluna à
           * mão, e é o que revela onde o tempo não fecha: 4 m²/h num banheiro
           * ao lado de 1.292 m²/h num corredor não é produtividade variando, é
           * tempo escolhido em bloco de conveniência. Sem esta coluna a
           * conversa de metodologia é opinião; com ela, é dado.
           */
          render: (t) => {
            const local = localPorId(t.local_id);
            const minutos = tempoPrevistoMin(t, local, fatorDoTipo);
            if (!local?.metragem || !minutos)
              return <span style={{ color: "var(--tinta-3)", fontSize: 12 }}>—</span>;
            const porHora = local.metragem / (minutos / 60);
            return (
              <span className="num" title={`${local.metragem} m² em ${formatarDuracao(minutos)}`}>
                {porHora.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}
              </span>
            );
          },
        },
        {
          key: "prioridade",
          rotulo: "Prioridade",
          ordenar: false,
          // A prioridade que a Central de fato usa — a "média" cede ao tipo do local.
          render: (t) => {
            const rotulo = rotuloPrioridade(nivelPrioridade(t, localPorId(t.local_id)));
            return (
              <span
                className={`selo ${
                  rotulo === "crítica" || rotulo === "alta" ? "selo-vermelho" : rotulo === "média" ? "selo-amarelo" : "selo-cinza"
                }`}
                title={t.prioridade === "media" && rotulo !== "média" ? "Pelo tipo do local" : undefined}
              >
                {rotulo}
              </span>
            );
          },
        },
        {
          key: "tipo_servico",
          rotulo: "Esforço",
          render: (t) => <EsforcoDaTarefa tarefa={t} pode={!!sessao && podeEscrever(sessao) && podeAlterarSede(sessao, t.sede_id)} />,
        },
        {
          key: "restricao_genero",
          rotulo: "Regras",
          ordenar: false,
          render: (t) => (
            <span style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {t.restricao_genero && (
                <span className={`selo ${t.restricao_genero === "feminino" ? "selo-vermelho" : "selo-azul"}`}>
                  {t.restricao_genero === "feminino" ? "♀ Mulheres" : "♂ Homens"}
                </span>
              )}
              {t.janela_inicio && t.janela_fim && (
                <span className="selo selo-laranja num">
                  {t.janela_inicio}–{t.janela_fim}
                </span>
              )}
              {t.frequencia === "semanal" && t.dias_semana && (
                <span className="selo selo-azul">{rotularDiasSemana(t.dias_semana)}</span>
              )}
              {t.tempo_referencia && <span className="selo selo-cinza">referência</span>}
              {t.presenca && <span className="selo selo-azul">presença</span>}
              {t.critica && (
                <span className="selo selo-vermelho">⛔ crítica{t.critica_dias ? ` · ${rotularDiasSemana(t.critica_dias)}` : ""}</span>
              )}
              {/* Some quando alguém abre a tarefa e salva: aí o horário foi escolhido. */}
              {t.critica && !(t.janela_inicio && t.janela_fim) && t.qualquer_horario !== true && (
                <span
                  className="selo selo-laranja"
                  title="Ninguém disse se esta crítica pode mudar de horário. Até dizer, quando alguém falta o sistema só a passa a outra pessoa no mesmo horário. Abra a tarefa e escolha “Qualquer horário” ou a janela."
                >
                  horário a definir
                </span>
              )}
              {t.depende_calendario && <span className="selo selo-azul">📅 letiva</span>}
              {requisitosDe(t.requisitos).map((r) => (
                <span key={r.id} className="selo selo-roxo" title={`Requisito: ${r.tipo}`}>
                  {r.tipo === "epi" ? "🧤" : r.tipo === "aptidao" ? "🩺" : "🎓"} {r.nome}
                </span>
              ))}
              {!t.restricao_genero &&
                !t.tempo_referencia &&
                !t.presenca &&
                !t.critica &&
                !t.depende_calendario &&
                !(t.requisitos && requisitosDe(t.requisitos).length) &&
                !(t.janela_inicio && t.janela_fim) &&
                !(t.frequencia === "semanal" && t.dias_semana) && (
                  <span style={{ color: "var(--tinta-3)", fontSize: 12 }}>—</span>
                )}
            </span>
          ),
        },
        {
          key: "ativo",
          rotulo: "Status",
          render: (t) => (
            <span className={`selo ${t.ativo ? "selo-verde" : "selo-cinza"}`}>
              {t.ativo ? "Ativa" : "Inativa"}
            </span>
          ),
        },
      ]}
    />
  );
}
