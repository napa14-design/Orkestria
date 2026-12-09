"use client";

/**
 * Tela principal: paleta de tarefas (esquerda) + agenda drag-and-drop
 * (centro) + resumo de ocupação (direita).
 *
 * Container: cuida do estado de UI (filtros, seleção, modais) e das mutações.
 * Os dados (SWR + derivações) vêm de useRotinaData; toolbar e modais são
 * componentes próprios. Conflitos são validados aqui (resposta imediata) e de
 * novo no servidor antes de gravar.
 */
import { useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import AgendaGrid from "@/components/agenda/AgendaGrid";
import AjudaAgenda from "@/components/agenda/AjudaAgenda";
import AlertPanel from "@/components/agenda/AlertPanel";
import BarraPassosDoDia from "@/components/agenda/BarraPassosDoDia";
import CoberturaPanel from "@/components/agenda/CoberturaPanel";
import AvisoCessoes from "@/components/agenda/AvisoCessoes";
import AvisosRemanejo from "@/components/AvisosRemanejo";
import { avisosDeRemanejo } from "@/lib/remanejoAuto";
import FiltersBar from "@/components/agenda/FiltersBar";
import ModaisRotina, { type TextoConfirmacao } from "@/components/agenda/ModaisRotina";
import ModalPlanejamento from "@/components/agenda/ModalPlanejamento";
import NovaTarefaRapida from "@/components/agenda/NovaTarefaRapida";
import OccupancySummary from "@/components/agenda/OccupancySummary";
import PendenciasPanel from "@/components/agenda/PendenciasPanel";
import SemanaGrid from "@/components/agenda/SemanaGrid";
import TaskPalette from "@/components/agenda/TaskPalette";
import TrocarTarefas from "@/components/agenda/TrocarTarefas";
import Carregando from "@/components/Carregando";
import RegistrarAtividadeAdicional from "@/components/RegistrarAtividadeAdicional";
import RemanejosDoDia from "@/components/RemanejosDoDia";
import { useSessao } from "@/components/SessaoContexto";
import {
  blocosOcupados,
  feriadoDoDia,
  funcionarioNoDia,
  PARAMETROS_PADRAO,
  tempoPrevistoMin,
  fimPlanejadoMin,
  tempoVisualMin,
  ocupaHorario,
} from "@/lib/calculations";
import { apiDelete, apiPost, apiPut, ErroApi } from "@/lib/clientApi";
import { formatarDataBR, hhmmParaMin, hojeISO, minParaHHMM } from "@/lib/dateUtils";
import { noQuadro } from "@/lib/desligamento";
import { blocoCobertoPorCedida, type FuncionarioNaAgenda } from "@/lib/emprestimo";
import { podeEscrever } from "@/lib/permissions";
import { podeAutorizar, temErro, validarAlocacao } from "@/lib/validations";
import { useRotinaData } from "./useRotinaData";
import type { AlertaValidacao, RotinaPlanejada, Tarefa } from "@/types";

interface RespostaRotina {
  rotina: RotinaPlanejada;
  alertas: AlertaValidacao[];
}

export default function PaginaRotinas() {
  // Supervisor (perfil de chão) vê a rota e troca data/sede; quem monta é a
  // coordenação. Uma flag só, repassada aos componentes — o servidor recusa
  // a escrita de qualquer jeito (403), isto só não oferece o que ele não pode.
  const sessao = useSessao();
  const somenteLeitura = sessao?.perfil === "supervisor";
  const [data, setData] = useState(hojeISO());
  const [sedeEscolhida, setSedeEscolhida] = useState("");
  const [turno, setTurno] = useState("");
  const [selecionado, setSelecionado] = useState<string | null>(null);
  /** De quem é a troca de tarefas aberta; `null` = fechada. */
  const [trocaDe, setTrocaDe] = useState<string | null>(null);
  const [alertas, setAlertas] = useState<AlertaValidacao[]>([]);
  const [planejamentoAberto, setPlanejamentoAberto] = useState(false);
  const [modo, setModo] = useState<"dia" | "semana">("dia");
  // Blocos do item em arrasto — dimensiona o fantasma de drop na agenda.
  const [blocosArrasto, setBlocosArrasto] = useState<number | null>(null);
  // Sedes grandes (50+ ASGs): busca por nome + paginação de colunas.
  const [buscaFuncionario, setBuscaFuncionario] = useState("");
  const [paginaFunc, setPaginaFunc] = useState(0);
  // Modal de "autorizar conflito manualmente" (substitui o confirm() nativo).
  const [confirmacao, setConfirmacao] = useState<{
    mensagens: string[];
    texto?: TextoConfirmacao;
    resolver: (ok: boolean) => void;
  } | null>(null);
  // Modal "quanto tempo hoje?" para tarefas de presença/plantão e regra manual,
  // cuja duração varia a cada dia (definida na alocação, não na tarefa).
  const [duracaoPrompt, setDuracaoPrompt] = useState<{
    nome: string;
    resolver: (min: number | null) => void;
  } | null>(null);
  const [duracaoInput, setDuracaoInput] = useState("");
  // "+ Nova tarefa" da paleta: null = fechado; texto = nome sugerido (a busca).
  const [novaTarefaNome, setNovaTarefaNome] = useState<string | null>(null);
  const { mutate: mutateGlobal } = useSWRConfig();

  const {
    sedes,
    sedeId,
    funcionarios,
    tarefas,
    locais,
    fatorDoTipo,
    categorias,
    periodosLetivos,
    temposPessoais,
    requisitos,
    qualificacoes,
    parametros,
    rotinas,
    eventuais,
    mutateEventuais,
    eventuaisSemana,
    feriados,
    mutateRotinas,
    historico,
    mutateModelos,
    temRotaPadrao,
    datasSemana,
    rotinasSemana,
    mutateSemana,
    ausencias,
    ausenciasSemana,
    ausentesMap,
    cedidasDoDia,
    fonteRepetir,
    nFaltas,
    faltamRegistrar,
  } = useRotinaData(sedeEscolhida, data, modo, somenteLeitura);

  const params = parametros ?? PARAMETROS_PADRAO;
  const blocoMin = params.bloco_agenda_min || 30;

  const FUNC_POR_PAGINA = 8;

  /** Todos os funcionários da sede/turno/busca — alimenta equipe e cobertura. */
  const funcionariosVisiveis = useMemo(() => {
    const q = buscaFuncionario.trim().toLowerCase();
    return (funcionarios ?? [])
      .filter(
        (f) =>
          f.ativo &&
          // Desligado com data futura (aviso prévio) segue ativo hoje, mas na
          // agenda de um dia a partir do desligamento ele não tem coluna.
          noQuadro(f, data) &&
          (!turno || f.turno === turno) &&
          (!q || f.nome.toLowerCase().includes(q)),
      )
      .toSorted((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [funcionarios, turno, buscaFuncionario, data]);

  /** Página de colunas exibida na agenda (8 por vez). */
  const totalPaginasFunc = Math.max(
    1,
    Math.ceil(funcionariosVisiveis.length / FUNC_POR_PAGINA),
  );
  const paginaAtual = Math.min(paginaFunc, totalPaginasFunc - 1);
  const funcionariosPagina = useMemo(
    () =>
      funcionariosVisiveis.slice(
        paginaAtual * FUNC_POR_PAGINA,
        (paginaAtual + 1) * FUNC_POR_PAGINA,
      ),
    [funcionariosVisiveis, paginaAtual],
  );

  // Funcionários com o horário daquela data aplicado (sábado de 4h, etc.).
  const efetivosPagina = useMemo(
    () => funcionariosPagina.map((f) => funcionarioNoDia(f, data)),
    [funcionariosPagina, data],
  );
  const efetivosVisiveis = useMemo(
    () => funcionariosVisiveis.map((f) => funcionarioNoDia(f, data)),
    [funcionariosVisiveis, data],
  );
  // Sem os filtros da tela: cobrir uma falta olha a equipe toda, como a Central.
  // Com o filtro de turno, o painel oferecia outra pessoa, e a busca escondia quem faltou.
  const equipeDoDia = useMemo(
    () => (funcionarios ?? []).filter((f) => f.ativo && noQuadro(f, data)).map((f) => funcionarioNoDia(f, data)),
    [funcionarios, data],
  );

  /** Seleciona e garante que a coluna do funcionário esteja na página visível. */
  function selecionarFuncionario(id: string) {
    setSelecionado(id);
    const idx = funcionariosVisiveis.findIndex((f) => f.id === id);
    if (idx >= 0) setPaginaFunc(Math.floor(idx / FUNC_POR_PAGINA));
  }

  function mostrarErro(err: unknown) {
    if (err instanceof ErroApi && err.alertas.length > 0) setAlertas(err.alertas);
    else
      setAlertas([
        {
          nivel: "erro",
          codigo: "API",
          mensagem: err instanceof Error ? err.message : "Erro inesperado.",
        },
      ]);
  }

  /** Bloqueio imediato para funcionário ausente (o servidor também valida). */
  function bloquearSeAusente(funcionarioId: string): boolean {
    const motivo = ausentesMap.get(funcionarioId);
    if (!motivo) return false;
    const nome = funcionariosVisiveis.find((f) => f.id === funcionarioId)?.nome ?? "Funcionário";
    setAlertas([
      {
        nivel: "erro",
        codigo: "FUNCIONARIO_AUSENTE",
        mensagem: `${nome} está ausente hoje (${motivo}) — use o painel de cobertura para remanejar.`,
      },
    ]);
    return true;
  }

  /**
   * Conflitos que o supervisor pode autorizar manualmente (regras 6 e 7).
   * Abre um modal estilizado e devolve a escolha (sem o confirm() do navegador).
   */
  function pedirAutorizacao(validacao: AlertaValidacao[]): Promise<boolean> {
    const erros = validacao.filter((a) => a.nivel === "erro");
    // A lista está em `lib/validations`, não aqui: quando era escrita à mão nos
    // dois lados, acrescentar um código na tela dava uma caixa que pergunta e um
    // servidor que recusa.
    if (!podeAutorizar(validacao)) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      setConfirmacao({ mensagens: erros.map((e) => e.mensagem), resolver: resolve });
    });
  }

  /**
   * Confirmação genérica, no mesmo modal da autorização de conflito — nada de
   * `window.confirm`, que o navegador deixa a pessoa silenciar e aí a ação
   * simplesmente para de funcionar (lição de 05/08, na exclusão dos cadastros).
   */
  function pedirConfirmacao(mensagens: string[], texto?: TextoConfirmacao): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      setConfirmacao({ mensagens, texto, resolver: resolve });
    });
  }

  function responderConfirmacao(ok: boolean) {
    confirmacao?.resolver(ok);
    setConfirmacao(null);
  }

  /** Pergunta a duração (min) ao soltar tarefa de presença/manual. */
  function pedirDuracao(nome: string, sugestaoMin: number): Promise<number | null> {
    setDuracaoInput(String(Math.max(5, Math.round(sugestaoMin))));
    return new Promise<number | null>((resolve) => {
      setDuracaoPrompt({ nome, resolver: resolve });
    });
  }

  function responderDuracao(min: number | null) {
    duracaoPrompt?.resolver(min);
    setDuracaoPrompt(null);
  }

  /** Validação local imediata; o servidor revalida antes de gravar. */
  function validarLocalmente(
    funcionarioId: string,
    inicio: string,
    tempoPrevisto: number,
    tarefa?: Tarefa,
    ignorarRotinaId?: string,
  ): AlertaValidacao[] {
    const funcionario = efetivosVisiveis.find((f) => f.id === funcionarioId);
    if (!funcionario)
      return [{ nivel: "erro", codigo: "SEM_FUNCIONARIO", mensagem: "Funcionário não encontrado." }];
    const local = tarefa ? (locais ?? []).find((l) => l.id === tarefa.local_id) : undefined;
    const iniMin = hhmmParaMin(inicio);
    return validarAlocacao({
      funcionario,
      rotinasExistentes: (rotinas ?? []).filter(
        (r) => r.funcionario_id === funcionarioId && r.id !== ignorarRotinaId,
      ),
      inicioMin: iniMin,
      fimMin: fimPlanejadoMin(iniMin, tempoPrevisto),
      tarefa,
      local,
      parametros: params,
      tempoPrevistoNovo: tempoPrevisto,
      requisitosCatalogo: requisitos ?? [],
      qualificacoesFuncionario: (qualificacoes ?? []).filter((q) => q.funcionario_id === funcionarioId),
      data,
      // Tarefas de espera não disputam a pessoa (café: coloca a água e sai).
      tarefasEspera: new Set((tarefas ?? []).filter((t) => t.espera).map((t) => t.id)),
    });
  }

  async function soltarNova(tarefaId: string, funcionarioId: string, inicio: string) {
    if (bloquearSeAusente(funcionarioId)) return;
    const tarefa = (tarefas ?? []).find((t) => t.id === tarefaId);
    if (!tarefa) return;
    const local = (locais ?? []).find((l) => l.id === tarefa.local_id);
    const pessoal = (temposPessoais ?? []).find(
      (tp) => tp.funcionario_id === funcionarioId && tp.tarefa_id === tarefaId,
    );
    const base = pessoal ? pessoal.tempo_min : tempoPrevistoMin(tarefa, local, fatorDoTipo);

    // Presença/plantão e regra manual têm duração variável por dia: pergunta
    // "quanto tempo hoje?" em vez de assumir o tempo base.
    const duracaoVariavel = tarefa.presenca || tarefa.regra_calculo === "manual";
    let previsto = base;
    if (duracaoVariavel) {
      const escolhido = await pedirDuracao(tarefa.nome_tarefa, base > 0 ? base : blocoMin * 2);
      if (escolhido == null) return; // supervisor cancelou
      previsto = escolhido;
    }

    const validacao = validarLocalmente(funcionarioId, inicio, previsto, tarefa);
    let forcar = false;
    if (temErro(validacao)) {
      if (!(await pedirAutorizacao(validacao))) {
        setAlertas(validacao);
        return;
      }
      forcar = true;
    }
    // Card aparece na hora (otimista); o servidor valida em 2º plano e a
    // resposta substitui o provisório. Se o servidor recusar, reverte sozinho.
    const visual = tempoVisualMin(previsto, blocoMin);
    const iniMin = hhmmParaMin(inicio);
    const otimista: RotinaPlanejada = {
      id: crypto.randomUUID(),
      data,
      funcionario_id: funcionarioId,
      sede_id: tarefa.sede_id,
      tarefa_id: tarefaId,
      local_id: tarefa.local_id,
      inicio_planejado: inicio,
      fim_planejado: minParaHHMM(fimPlanejadoMin(iniMin, previsto)),
      tempo_previsto_min: previsto,
      tempo_visual_min: visual,
      blocos_ocupados: blocosOcupados(previsto, blocoMin),
      status: "planejada",
      observacao: forcar ? "[Autorizado manualmente]" : "",
      supervisor_id: "",
      criado_em: "",
      atualizado_em: "",
    };
    setSelecionado(funcionarioId);
    try {
      let real: RotinaPlanejada | null = null;
      await mutateRotinas(
        async (cur) => {
          const res = await apiPost<RespostaRotina>("/api/rotinas", {
            data,
            funcionario_id: funcionarioId,
            tarefa_id: tarefaId,
            inicio_planejado: inicio,
            forcar,
            duracao_min: duracaoVariavel ? previsto : undefined,
          });
          setAlertas(res.alertas ?? []);
          real = res.rotina;
          return [...(cur ?? []).filter((r) => r.id !== otimista.id), res.rotina];
        },
        {
          optimisticData: (cur) => [...(cur ?? []), otimista],
          // Mescla no cache MAIS RECENTE: troca o card provisório pelo real sem
          // descartar outros adicionados ao mesmo tempo ("somem ao colocar rápido").
          populateCache: (_res, atual) => {
            const rr = real;
            const base = (atual ?? []).filter((r) => r.id !== otimista.id && (!rr || r.id !== rr.id));
            return rr ? [...base, rr] : base;
          },
          rollbackOnError: true,
          // Reconcilia com o servidor após a operação (deduplicado pela SWR).
          // populateCache dá o feedback imediato; esta revalidação corrige
          // qualquer divergência de cache em adições/edições concorrentes —
          // sem flicker, pois keepPreviousData está ligado globalmente.
          revalidate: true,
        },
      );
    } catch (err) {
      mostrarErro(err);
    }
  }

  async function mover(rotinaId: string, funcionarioId: string, inicio: string) {
    if (bloquearSeAusente(funcionarioId)) return;
    const rotina = (rotinas ?? []).find((r) => r.id === rotinaId);
    if (!rotina) return;
    if (rotina.funcionario_id === funcionarioId && rotina.inicio_planejado === inicio) return;

    const tarefa = (tarefas ?? []).find((t) => t.id === rotina.tarefa_id);
    const validacao = validarLocalmente(
      funcionarioId,
      inicio,
      rotina.tempo_previsto_min,
      tarefa,
      rotinaId,
    );
    let forcar = false;
    if (temErro(validacao)) {
      if (!(await pedirAutorizacao(validacao))) {
        setAlertas(validacao);
        return;
      }
      forcar = true;
    }
    const fim = minParaHHMM(fimPlanejadoMin(hhmmParaMin(inicio), rotina.tempo_previsto_min));
    const otimista = { ...rotina, funcionario_id: funcionarioId, inicio_planejado: inicio, fim_planejado: fim };
    setSelecionado(funcionarioId);
    try {
      let real: RotinaPlanejada | null = null;
      await mutateRotinas(
        async (cur) => {
          const res = await apiPut<RespostaRotina>(`/api/rotinas/${rotinaId}`, {
            funcionario_id: funcionarioId,
            inicio_planejado: inicio,
            forcar,
          });
          setAlertas(res.alertas ?? []);
          real = res.rotina;
          return (cur ?? []).map((r) => (r.id === rotinaId ? res.rotina : r));
        },
        {
          optimisticData: (cur) => (cur ?? []).map((r) => (r.id === rotinaId ? otimista : r)),
          // Aplica sobre o cache MAIS RECENTE — não desfaz outros movimentos simultâneos.
          populateCache: (_res, atual) => {
            const rr = real;
            return (atual ?? []).map((r) => (r.id === rotinaId && rr ? rr : r));
          },
          rollbackOnError: true,
          // Reconcilia com o servidor após a operação (deduplicado pela SWR).
          // populateCache dá o feedback imediato; esta revalidação corrige
          // qualquer divergência de cache em adições/edições concorrentes —
          // sem flicker, pois keepPreviousData está ligado globalmente.
          revalidate: true,
        },
      );
    } catch (err) {
      mostrarErro(err);
    }
  }

  /** Redimensionamento pela alça do card; conflitos podem ser autorizados. */
  async function redimensionar(rotinaId: string, novoTempoMin: number) {
    const visual = tempoVisualMin(novoTempoMin, blocoMin);
    const aplicar = (forcar: boolean) => {
      let real: RotinaPlanejada | null = null;
      return mutateRotinas(
        async (cur) => {
          const res = await apiPut<RespostaRotina>(`/api/rotinas/${rotinaId}`, {
            tempo_previsto_min: novoTempoMin,
            forcar,
          });
          setAlertas(res.alertas ?? []);
          real = res.rotina;
          return (cur ?? []).map((r) => (r.id === rotinaId ? res.rotina : r));
        },
        {
          optimisticData: (cur) =>
            (cur ?? []).map((r) =>
              r.id === rotinaId
                ? {
                    ...r,
                    tempo_previsto_min: novoTempoMin,
                    tempo_visual_min: visual,
                    blocos_ocupados: blocosOcupados(novoTempoMin, blocoMin),
                    fim_planejado: minParaHHMM(
                      fimPlanejadoMin(hhmmParaMin(r.inicio_planejado), novoTempoMin),
                    ),
                  }
                : r,
            ),
          // Aplica sobre o cache MAIS RECENTE — preserva outras edições simultâneas.
          populateCache: (_res, atual) => {
            const rr = real;
            return (atual ?? []).map((r) => (r.id === rotinaId && rr ? rr : r));
          },
          rollbackOnError: true,
          // Reconcilia com o servidor após a operação (deduplicado pela SWR).
          // populateCache dá o feedback imediato; esta revalidação corrige
          // qualquer divergência de cache em adições/edições concorrentes —
          // sem flicker, pois keepPreviousData está ligado globalmente.
          revalidate: true,
        },
      );
    };
    try {
      await aplicar(false);
    } catch (err) {
      if (err instanceof ErroApi && (await pedirAutorizacao(err.alertas))) {
        try {
          await aplicar(true);
        } catch (err2) {
          mostrarErro(err2);
        }
        return;
      }
      mostrarErro(err);
    }
  }

  /**
   * Muda hora e duração de um bloco numa tacada — o "Editar" do balãozinho.
   *
   * Uma chamada só, e não `redimensionar` seguido de `mover`: em duas, a
   * segunda valida contra o estado da primeira ainda não confirmado, e a pessoa
   * levaria duas caixas de conflito para uma edição só. `updateRotina` já
   * aceita os dois campos juntos e valida o resultado final.
   */
  async function editarBloco(rotinaId: string, inicio: string, tempoMin: number) {
    const aplicar = (forcar: boolean) =>
      mutateRotinas(async (cur) => {
        const res = await apiPut<RespostaRotina>(`/api/rotinas/${rotinaId}`, {
          inicio_planejado: inicio,
          tempo_previsto_min: tempoMin,
          forcar,
        });
        setAlertas(res.alertas ?? []);
        return (cur ?? []).map((r) => (r.id === rotinaId ? res.rotina : r));
      }, { revalidate: true });
    try {
      await aplicar(false);
    } catch (err) {
      if (err instanceof ErroApi && (await pedirAutorizacao(err.alertas))) {
        try {
          await aplicar(true);
        } catch (err2) {
          mostrarErro(err2);
        }
        return;
      }
      mostrarErro(err);
    }
  }

  async function remover(rotinaId: string) {
    try {
      await mutateRotinas(
        async (cur) => {
          await apiDelete(`/api/rotinas/${rotinaId}`);
          return (cur ?? []).filter((r) => r.id !== rotinaId);
        },
        {
          optimisticData: (cur) => (cur ?? []).filter((r) => r.id !== rotinaId),
          // Filtra sobre o cache MAIS RECENTE (currentData) — evita que exclusões
          // rápidas concorrentes reintroduzam um card já removido ("some e volta").
          populateCache: (_res, atual) => (atual ?? []).filter((r) => r.id !== rotinaId),
          rollbackOnError: true,
          // Reconcilia com o servidor após a operação (deduplicado pela SWR).
          // populateCache dá o feedback imediato; esta revalidação corrige
          // qualquer divergência de cache em adições/edições concorrentes —
          // sem flicker, pois keepPreviousData está ligado globalmente.
          revalidate: true,
        },
      );
    } catch (err) {
      mostrarErro(err);
    }
  }

  const [repetindo, setRepetindo] = useState(false);
  async function repetirDiaAnterior() {
    if (!fonteRepetir || !sedeId) return;
    setRepetindo(true);
    try {
      const r = await apiPost<{ copiadas: number; puladas: number }>("/api/rotinas/duplicar", {
        data_origem: fonteRepetir.data,
        datas_destino: [data],
        sede_id: sedeId,
      });
      await mutateRotinas();
      setAlertas([
        {
          nivel: "alerta",
          codigo: "REPETIR",
          mensagem: `${r.copiadas} tarefa(s) copiadas de ${formatarDataBR(fonteRepetir.data)}${
            r.puladas > 0 ? ` · ${r.puladas} puladas por conflito` : ""
          }.`,
        },
      ]);
    } catch (err) {
      mostrarErro(err);
    } finally {
      setRepetindo(false);
    }
  }

  const [denso, setDenso] = useState(false); // grade compacta (vê o dia todo com menos rolagem)
  const [gerando, setGerando] = useState(false);
  async function gerarDia() {
    if (!sedeId) return;
    setGerando(true);
    try {
      const r = await apiPost<{
        semRota?: boolean;
        fechado?: string;
        geradas: number;
        atualizadas?: number;
        puladas: number;
        detalhes: string[];
      }>("/api/rotinas/gerar", { sede: sedeId, data });
      await mutateRotinas();
      if (r.semRota) {
        setAlertas([
          {
            nivel: "alerta",
            codigo: "GERAR",
            mensagem: "Esta sede ainda não tem rota padrão. Monte um dia e salve como rota padrão.",
          },
        ]);
      } else if (r.fechado) {
        // **Dia fechado é estado resolvido, não erro.** Era `nivel: "erro"` —
        // vermelho, cara de falha — para uma situação em que o sistema fez
        // exatamente o certo.
        setAlertas([
          {
            nivel: "alerta",
            codigo: "GERAR",
            mensagem: `Em ${formatarDataBR(data)} a sede não opera: ${r.fechado}. Nada a montar. Se houver trabalho nesta data, ajuste em Estrutura › Feriados e recessos.`,
          },
        ]);
      } else {
        setAlertas([
          {
            nivel: "alerta",
            codigo: "GERAR",
            mensagem: `${r.geradas} tarefa(s) geradas da rota padrão${
              r.atualizadas ? ` · ${r.atualizadas} alinhada(s) ao horário novo da rota` : ""
            }${
              r.puladas > 0 ? ` · ${r.puladas} puladas (já existiam, ausência ou conflito)` : ""
            }. Revise as exceções abaixo.`,
          },
        ]);
      }
    } catch (err) {
      mostrarErro(err);
    } finally {
      setGerando(false);
    }
  }

  /**
   * Gera a semana inteira da visão semanal — cada dia com a rota que vale nele.
   *
   * Vale para quem gravou **uma rota por dia da semana**: quem decide qual
   * camada entra numa data é a projeção, olhando o dia da semana dela. Por isso
   * isto é um laço sobre a mesma geração de um dia, e NÃO "aplicar um modelo no
   * período" — que jogaria a mesma rota em todos os dias.
   *
   * Pede confirmação porque são até 7 dias de uma vez e o desfazer é por dia.
   */
  const [gerandoSemana, setGerandoSemana] = useState(false);
  async function gerarSemana() {
    if (!sedeId || datasSemana.length === 0) return;
    const primeiro = formatarDataBR(datasSemana[0]);
    const ultimo = formatarDataBR(datasSemana[datasSemana.length - 1]);
    if (
      !(await pedirConfirmacao(
        [
          `Montar os ${datasSemana.length} dias de ${primeiro} a ${ultimo}.`,
          "Cada dia recebe a rota que vale nele — segunda a de segunda, sábado a de sábado.",
          "Dia que já tem tarefa não é duplicado, e feriado da sede é pulado.",
        ],
        {
          titulo: "Gerar a semana inteira?",
          intro: "O sistema vai montar, de uma vez:",
          nota: "Para desfazer, abra o dia e use \"↺ Desfazer a geração\" — o desfazer é por dia.",
          confirmar: "Gerar a semana",
        },
      ))
    )
      return;
    setGerandoSemana(true);
    try {
      const r = await apiPost<{
        diasGerados: number;
        geradas: number;
        atualizadas: number;
        puladas: number;
        semRota?: boolean;
        fechados: string[];
        detalhes: string[];
      }>("/api/rotinas/gerar", { sede: sedeId, datas: datasSemana });
      // A grade da semana lê de outro SWR: sem revalidar as duas, a pessoa
      // gera 200 blocos e a tela continua vazia.
      await Promise.all([mutateSemana(), mutateRotinas()]);
      setAlertas([
        {
          nivel: "alerta",
          codigo: "GERAR_SEMANA",
          mensagem: r.semRota
            ? "Esta sede ainda não tem rota padrão. Monte um dia e ensine a rota primeiro."
            : `${r.geradas} tarefa(s) geradas em ${r.diasGerados} dia(s)` +
              `${r.atualizadas ? ` · ${r.atualizadas} alinhada(s) à rota` : ""}` +
              `${r.puladas ? ` · ${r.puladas} puladas (já existiam, ausência ou conflito)` : ""}` +
              `${r.fechados.length ? ` · sede fechada em ${r.fechados.join(", ")}` : ""}.`,
        },
      ]);
    } catch (err) {
      mostrarErro(err);
    } finally {
      setGerandoSemana(false);
    }
  }

  /**
   * Desfaz a semana inteira — o caminho de volta do "gerar a semana".
   *
   * Mesmas travas do desfazer de um dia, porque é o mesmo serviço por baixo:
   * bloco com realizado registrado nunca sai, e o escopo "geradas" não toca no
   * que foi montado à mão. A confirmação nomeia o período, e o relatório diz o
   * que ficou — desfazer 7 dias sem dizer o que sobrou seria pior que não ter.
   */
  const [limpandoSemana, setLimpandoSemana] = useState(false);
  async function limparSemana() {
    if (!sedeId || datasSemana.length === 0) return;
    const primeiro = formatarDataBR(datasSemana[0]);
    const ultimo = formatarDataBR(datasSemana[datasSemana.length - 1]);
    if (
      !(await pedirConfirmacao(
        [
          `Remover as tarefas geradas automaticamente de ${primeiro} a ${ultimo}.`,
          "Blocos com realizado registrado são mantidos.",
          "O que você montou à mão fica onde está.",
        ],
        {
          titulo: "Desfazer a semana inteira?",
          intro: "Os blocos abaixo saem dos 7 dias:",
          confirmar: "Remover os blocos",
        },
      ))
    )
      return;
    setLimpandoSemana(true);
    try {
      const r = await apiPost<{
        diasLimpos: number;
        removidas: number;
        preservadas: number;
        manuais: number;
        detalhes: string[];
      }>("/api/rotinas/limpar", { sede: sedeId, datas: datasSemana, escopo: "geradas" });
      await Promise.all([mutateSemana(), mutateRotinas()]);
      setAlertas([
        {
          nivel: "alerta",
          codigo: "LIMPAR_SEMANA",
          mensagem:
            r.removidas === 0
              ? `Nada foi removido.${r.detalhes.length ? " " + r.detalhes.join(" ") : ""}`
              : `${r.removidas} bloco(s) removido(s) em ${r.diasLimpos} dia(s).${
                  r.detalhes.length ? " " + r.detalhes.join(" ") : ""
                }`,
        },
      ]);
    } catch (err) {
      mostrarErro(err);
    } finally {
      setLimpandoSemana(false);
    }
  }


  /**
   * Desfazer o dia — o caminho de volta que faltava para o "Gerar o dia".
   *
   * Reportado da tela: *"cliquei em gerar a rota padrão sem querer, podia ter a
   * opção de limpar o dia"*. Gerar cria dezenas de blocos de uma vez, e desfazer
   * significava apagar um a um no × de cada card.
   *
   * `escopo: "geradas"` remove só o que a máquina criou (id determinístico) —
   * o que foi arrastado à mão fica. O servidor também preserva bloco que já
   * tenha realizado registrado, sempre.
   */
  const [limpando, setLimpando] = useState(false);
  async function limparDia(escopo: "geradas" | "todas") {
    if (!sedeId) return;
    const rotulo = escopo === "todas" ? "TODAS as tarefas do dia" : "as tarefas geradas automaticamente";
    if (
      !(await pedirConfirmacao(
        [
          `Remover ${rotulo} de ${formatarDataBR(data)}.`,
          "Blocos com realizado registrado são mantidos.",
          escopo === "geradas" ? "O que você montou à mão fica onde está." : "Isso inclui o que foi montado à mão.",
        ],
        {
          titulo: "Desfazer a geração do dia?",
          intro: "Os blocos abaixo saem da agenda deste dia:",
          confirmar: "Remover os blocos",
        },
      ))
    )
      return;
    setLimpando(true);
    try {
      const r = await apiPost<{
        removidas: number;
        preservadas: number;
        manuais: number;
        detalhes: string[];
      }>("/api/rotinas/limpar", { sede: sedeId, data, escopo });
      await mutateRotinas();
      setAlertas([
        {
          nivel: "alerta",
          codigo: "LIMPAR",
          mensagem:
            r.removidas === 0
              ? `Nada foi removido.${r.detalhes.length ? " " + r.detalhes.join(" ") : ""}`
              : `${r.removidas} bloco(s) removido(s).${r.detalhes.length ? " " + r.detalhes.join(" ") : ""}`,
        },
      ]);
    } catch (err) {
      mostrarErro(err);
    } finally {
      setLimpando(false);
    }
  }

  const [salvandoPadrao, setSalvandoPadrao] = useState(false);
  async function salvarRotaPadrao() {
    if (!sedeId) return;
    setSalvandoPadrao(true);
    try {
      const r = await apiPost<{ itens: number }>("/api/modelos", {
        nome: "Rota padrão",
        data_origem: data,
        sede_id: sedeId,
        padrao: true,
        com_duracao: true,
      });
      await mutateModelos();
      setAlertas([
        {
          nivel: "alerta",
          codigo: "ROTA_PADRAO",
          mensagem: `Rota padrão salva com ${r.itens} tarefa(s). A partir de agora, dias vazios podem ser gerados em 1 clique.`,
        },
      ]);
    } catch (err) {
      mostrarErro(err);
    } finally {
      setSalvandoPadrao(false);
    }
  }

  function concluirPlanejamento(mensagem: string) {
    setAlertas([{ nivel: "alerta", codigo: "PLANEJAMENTO", mensagem }]);
    void mutateRotinas();
    void mutateModelos();
  }

  const temRotinas = (rotinas?.length ?? 0) > 0;
  // Feriado/recesso da sede na data aberta: avisa ao abrir o dia, sem esperar o
  // "Gerar o dia" recusar, e some com o que cobra trabalho (16/11/2026).
  const feriadoDaData = sedeId ? feriadoDoDia(feriados ?? [], sedeId, data) : null;

  return (
    <div>
      <FiltersBar
        data={data}
        sedeId={sedeId}
        turno={turno}
        sedes={sedes ?? []}
        aoMudarData={setData}
        aoMudarSede={(v) => {
          setSedeEscolhida(v);
          setSelecionado(null);
          setBuscaFuncionario("");
          setPaginaFunc(0);
        }}
        modo={modo}
        busca={buscaFuncionario}
        aoMudarModo={setModo}
        aoMudarTurno={(v) => {
          setTurno(v);
          setPaginaFunc(0);
        }}
        aoMudarBusca={(v) => {
          setBuscaFuncionario(v);
          setPaginaFunc(0);
        }}
        aoPlanejarPeriodo={() => setPlanejamentoAberto(true)}
        somenteLeitura={somenteLeitura}
      />

      {modo === "dia" && (
        <AvisoCessoes
          data={data}
          eventuais={eventuais ?? []}
          funcionarios={funcionarios ?? []}
          sedes={sedes ?? []}
          podeMexer={!!sessao && podeEscrever(sessao)}
          aoMudar={() => {
            void mutateRotinas();
            void mutateEventuais();
          }}
        />
      )}
      {modo === "dia" && (temRotinas || nFaltas > 0) ? (
        <BarraPassosDoDia
          sedeId={sedeId}
          data={data}
          temRotaPadrao={temRotaPadrao}
          temRotinas={temRotinas}
          nFaltas={nFaltas}
          faltamRegistrar={faltamRegistrar}
          denso={denso}
          salvandoPadrao={salvandoPadrao}
          limpando={limpando}
          aoLimparDia={limparDia}
          aoSalvarRotaPadrao={salvarRotaPadrao}
          aoAlternarDenso={() => setDenso((v) => !v)}
          somenteLeitura={somenteLeitura}
          atividadeAdicional={
            sedeId && sessao && podeEscrever(sessao) ? (
              <>
                <RegistrarAtividadeAdicional
                  sedeId={sedeId}
                  data={data}
                  pessoas={(funcionarios ?? []).filter((f) => f.ativo !== false && !f.desligado_em).map((f) => ({ id: f.id, nome: f.nome }))}
                  pessoaInicial={selecionado ?? undefined}
                  aoSalvar={() => void mutateEventuais()}
                  classeBotao="btn btn-mini"
                />
                <RemanejosDoDia sedeId={sedeId} data={data} classeBotao="btn btn-mini" />
              </>
            ) : undefined
          }
        />
      ) : modo === "semana" ? (
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            alignItems: "center",
            gap: 10,
            marginBottom: 8,
          }}
        >
          {/* O "gerar" da semana mora AQUI, e não na barra do dia: é a tela em
              que a semana inteira está à vista, e é onde dá para conferir o
              resultado sem trocar de data sete vezes. */}
          {!somenteLeitura && temRotaPadrao && (
            <button className="btn btn-primario" onClick={gerarSemana} disabled={gerandoSemana}>
              {gerandoSemana ? "Gerando…" : "⚡ Gerar a semana da rota padrão"}
            </button>
          )}
          {/* O caminho de volta, do lado da ida. Só aparece quando a semana tem
              algo — no vazio não há o que desfazer. */}
          {!somenteLeitura && (rotinasSemana?.length ?? 0) > 0 && (
            <button
              className="btn btn-fantasma"
              onClick={limparSemana}
              disabled={limpandoSemana}
              title="Remove os blocos criados por Gerar/Repetir/Aplicar modelo na semana. O que você montou à mão e o que já tem realizado ficam."
            >
              {limpandoSemana ? "Limpando…" : "↺ Desfazer a semana"}
            </button>
          )}
          {/* A semana inteira num PDF, dia a dia — em vez de imprimir sete vezes
              (pedido do dono, 22/10/2026). Mesma regra do "Imprimir fichas" do dia. */}
          {!somenteLeitura && sedeId && (rotinasSemana ?? []).some(ocupaHorario) && (
            <a
              href={`/api/fichas/pdf?de=${datasSemana[0]}&ate=${datasSemana[datasSemana.length - 1]}&sede=${sedeId}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-fantasma"
            >
              Imprimir fichas da semana
            </a>
          )}
          <AjudaAgenda aoComecarTutorial={() => setModo("dia")} somenteLeitura={somenteLeitura} />
        </div>
      ) : null}

      {modo === "semana" ? (
        <SemanaGrid
          funcionarios={funcionariosVisiveis}
          rotinas={rotinasSemana ?? []}
          eventuais={eventuaisSemana ?? []}
          feriados={feriados ?? []}
          ausencias={ausenciasSemana ?? []}
          tarefas={tarefas ?? []}
          parametros={params}
          datas={datasSemana}
          dataSelecionada={data}
          aoAbrirDia={(dia) => {
            setData(dia);
            setModo("dia");
          }}
        />
      ) : !funcionarios || !tarefas || !locais ? (
        <div className="painel">
          <Carregando texto="Carregando agenda…" style={{ padding: 64 }} />
        </div>
      ) : (
        <>
          {feriadoDaData && (
            <div className="painel entra agenda-proximo-passo" role="status">
              <span style={{ flex: 1, minWidth: 220 }}>
                <strong>
                  {formatarDataBR(data)} · {feriadoDaData.nome}.
                </strong>{" "}
                A sede não opera nesta data: a rota padrão não é gerada e nada é cobrado como pendente.
                {temRotinas &&
                  ` Este dia já tem ${(rotinas ?? []).length} tarefa${(rotinas ?? []).length === 1 ? "" : "s"} na agenda — confira se a sede vai mesmo abrir.`}{" "}
                Se houver trabalho, ajuste em Estrutura › Feriados e recessos.
              </span>
            </div>
          )}

          {!somenteLeitura && !feriadoDaData && !temRotinas && temRotaPadrao && (
            <div
              className="painel entra agenda-proximo-passo"
            >
              <span style={{ flex: 1, minWidth: 220 }}>
                <strong>Dia ainda vazio.</strong> Esta sede tem uma <strong>rota padrão</strong> — gere o dia
                em 1 clique e depois ajuste só o que mudou (faltas, eventos…).
              </span>
              <button className="btn btn-primario" data-tour="gerar-dia" onClick={gerarDia} disabled={gerando}>
                {gerando ? "Gerando…" : "⚡ Gerar o dia da rota padrão"}
              </button>
            </div>
          )}

          {!somenteLeitura && !feriadoDaData && !temRotinas && !temRotaPadrao && fonteRepetir && (
            <div
              className="painel entra agenda-proximo-passo"
            >
              <span style={{ flex: 1, minWidth: 220 }}>
                <strong>Dia ainda vazio.</strong> A rotina costuma repetir — comece copiando o dia anterior
                ({formatarDataBR(fonteRepetir.data)} · {fonteRepetir.n} tarefa{fonteRepetir.n === 1 ? "" : "s"}) e ajuste o que mudou.
              </span>
              <button className="btn btn-primario" onClick={repetirDiaAnterior} disabled={repetindo}>
                {repetindo ? "Repetindo…" : "↺ Repetir o dia anterior"}
              </button>
            </div>
          )}

          <AvisosRemanejo
            avisos={avisosDeRemanejo(
              (rotinas ?? []).filter((r) => r.status !== "cancelada"),
              (id) => (funcionarios ?? []).find((f) => f.id === id)?.nome ?? "Pessoa indisponível",
              (id) => (tarefas ?? []).find((t) => t.id === id)?.nome_tarefa ?? "Tarefa",
            )}
            aoMudar={() => void mutateRotinas()}
            podeDesfazer={!!sessao && podeEscrever(sessao)}
          />

          <CoberturaPanel
            funcionarios={equipeDoDia}
            ausencias={ausentesMap}
            rotinas={rotinas ?? []}
            // Tomada de volta no meio do dia: a coluna vira ausente, mas o que ficou dentro da janela
            // ela fez aqui — não é órfã (remanejar daria "feito" no nome de quem não fez; auditoria).
            // Só as órfãs: o painel usa a lista inteira para o livre e o choque dos candidatos.
            naoOrfa={(r) => blocoCobertoPorCedida(r, cedidasDoDia)}
            tarefas={tarefas ?? []}
            locais={locais ?? []}
            requisitos={requisitos ?? []}
            qualificacoes={qualificacoes ?? []}
            parametros={params}
            aoMover={somenteLeitura ? undefined : mover}
          />

          {!feriadoDaData && (
          <PendenciasPanel
            tarefas={tarefas ?? []}
            locais={locais ?? []}
            rotinasDoDia={rotinas ?? []}
            historico={historico ?? []}
            data={data}
            periodos={periodosLetivos ?? []}
            ausentes={ausentesMap}
          />
          )}

          {/* paginação de colunas — só aparece em sedes grandes */}
          {funcionariosVisiveis.length > FUNC_POR_PAGINA && (
            <div
              className="painel entra"
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 16, padding: "6px 12px", marginBottom: 14 }}
            >
              <button
                className="btn btn-mini"
                disabled={paginaAtual === 0}
                onClick={() => setPaginaFunc(paginaAtual - 1)}
              >
                ‹ Anteriores
              </button>
              <span className="rotulo">
                Funcionários{" "}
                <span className="num">
                  {paginaAtual * FUNC_POR_PAGINA + 1}–
                  {Math.min((paginaAtual + 1) * FUNC_POR_PAGINA, funcionariosVisiveis.length)}
                </span>{" "}
                de <span className="num">{funcionariosVisiveis.length}</span>
              </span>
              <button
                className="btn btn-mini"
                disabled={paginaAtual >= totalPaginasFunc - 1}
                onClick={() => setPaginaFunc(paginaAtual + 1)}
              >
                Próximos ›
              </button>
            </div>
          )}

          <div className={`linha-rotina${somenteLeitura ? " sem-paleta" : ""}`}>
            {!somenteLeitura && (
              <TaskPalette
                tarefas={tarefas ?? []}
                locais={locais ?? []}
                categorias={categorias ?? []}
                blocoMin={blocoMin}
                fatorDoTipo={fatorDoTipo}
                funcionarios={funcionarios ?? []}
                qualificacoes={qualificacoes ?? []}
                requisitos={requisitos ?? []}
                data={data}
                ausentes={ausentesMap}
                aoIniciarArrasto={setBlocosArrasto}
                aoTerminarArrasto={() => setBlocosArrasto(null)}
                // Só quem escreve no planejado: a gerência também vê a paleta,
                // e o botão lhe daria 403 (auditoria, 20/10/2026).
                aoNovaTarefa={sedeId && sessao && podeEscrever(sessao) ? setNovaTarefaNome : undefined}
              />
            )}
            {novaTarefaNome !== null && sedeId && (
              <NovaTarefaRapida
                aberto
                aoFechar={() => setNovaTarefaNome(null)}
                sedeId={sedeId}
                nomeInicial={novaTarefaNome}
                locais={locais ?? []}
                aoLocalCriado={() => void mutateGlobal(`/api/locais?sede=${sedeId}`)}
                aoCriada={() => {
                  setNovaTarefaNome(null);
                  // A tarefa (e o local, se nasceu junto) aparece na paleta já
                  // pronta para arrastar.
                  void mutateGlobal(`/api/tarefas?sede=${sedeId}`);
                  void mutateGlobal(`/api/locais?sede=${sedeId}`);
                }}
              />
            )}

            <AgendaGrid
              funcionarios={efetivosPagina}
              rotinas={rotinas ?? []}
              tarefas={tarefas ?? []}
              locais={locais ?? []}
              categorias={categorias ?? []}
              blocoMin={blocoMin}
              funcionarioSelecionado={selecionado}
              ausencias={ausentesMap}
              aoSelecionarFuncionario={selecionarFuncionario}
              aoSoltarNova={soltarNova}
              aoMover={mover}
              aoRemover={remover}
              aoRedimensionar={redimensionar}
              aoEditarBloco={editarBloco}
              blocosArrasto={blocosArrasto}
              aoIniciarArrasto={setBlocosArrasto}
              aoTerminarArrasto={() => setBlocosArrasto(null)}
              alturaBloco={Math.round(blocoMin * (denso ? 1.4 : 2.4))}
              somenteLeitura={somenteLeitura}
              eventuais={eventuais ?? []}
            />

            <OccupancySummary
              funcionarios={efetivosVisiveis}
              rotinas={rotinas ?? []}
              eventuais={eventuais ?? []}
              ausencias={ausencias ?? []}
              feriados={feriados ?? []}
              data={data}
              tarefas={tarefas ?? []}
              parametros={params}
              selecionadoId={selecionado}
              aoSelecionar={selecionarFuncionario}
              aoTrocar={sessao && podeEscrever(sessao) ? setTrocaDe : undefined}
            />
          </div>
        </>
      )}

      <TrocarTarefas
        de={equipeDoDia.find((f) => f.id === trocaDe) ?? null}
        // Cedida (de outra sede) fica fora da troca: a troca é entre gente da equipe daqui.
        colegas={equipeDoDia.filter((f) => f.id !== trocaDe && !ausentesMap.has(f.id) && !(f as FuncionarioNaAgenda).cedida)}
        data={data}
        sedeId={sedeId}
        aoFechar={() => setTrocaDe(null)}
        aoConcluir={() => {
          setTrocaDe(null);
          void mutateRotinas();
        }}
      />

      <ModalPlanejamento
        aberto={!somenteLeitura && planejamentoAberto}
        aoFechar={() => setPlanejamentoAberto(false)}
        dataAtual={data}
        sedeId={sedeId}
        aoConcluir={concluirPlanejamento}
      />

      <AlertPanel
        alertas={alertas}
        aoLimpar={() => setAlertas([])}
        aoDispensar={(i) => setAlertas((prev) => prev.filter((_, idx) => idx !== i))}
      />

      <ModaisRotina
        confirmacao={confirmacao}
        aoResponderConfirmacao={responderConfirmacao}
        duracaoPrompt={duracaoPrompt}
        duracaoInput={duracaoInput}
        aoMudarDuracaoInput={setDuracaoInput}
        aoResponderDuracao={responderDuracao}
      />

      {(repetindo || gerando || salvandoPadrao) && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 60,
            background: "rgba(34,49,39,0.32)",
            backdropFilter: "blur(2px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div className="painel" style={{ background: "var(--cartao)", padding: 12 }}>
            <Carregando
              texto={
                repetindo
                  ? "Repetindo o dia anterior…"
                  : gerando
                    ? "Gerando o dia da rota padrão…"
                    : "Salvando a rota padrão…"
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
