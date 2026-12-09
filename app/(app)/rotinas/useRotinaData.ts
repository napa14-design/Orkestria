"use client";

/**
 * Camada de dados da tela de rotinas: concentra todos os `useSWR` (keyados por
 * sede/data/modo) e as derivações puras a partir do que foi buscado. A página
 * cuida do estado de UI (filtros, seleção, modais) e das mutações.
 */
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { rotinaAguardaConfirmacao } from "@/lib/agenda";
import { coberturaPorHistorico, diaDeVolta, jornadaDoDia } from "@/lib/calculations";
import { equipeComCessoes, type FuncionarioNaAgenda } from "@/lib/emprestimo";
import { aoVoltarNaAgenda, lerComHora } from "@/lib/agendaMudou";
import { fetcher } from "@/lib/clientApi";
import { hojeISO, somarDias } from "@/lib/dateUtils";
import { sedeDaTela } from "@/lib/sedeDaTela";
import { useRegistrarTela } from "@/lib/useRegistrarTela";
import type {
  TipoLocalCatalogo,
  Ausencia,
  Categoria,
  Feriado,
  Funcionario,
  Local,
  ParametrosResolvidos,
  PeriodoLetivo,
  QualificacaoFuncionario,
  Requisito,
  RotinaPlanejada,
  Sede,
  ServicoEventual,
  Tarefa,
  TempoPersonalizado,
} from "@/types";

const ROTULO_AUSENCIA: Record<string, string> = {
  falta: "Falta",
  atestado: "Atestado",
  ferias: "Férias",
  folga: "Folga",
  banco_horas: "Banco de horas",
  outro: "Ausente",
};

/**
 * A agenda de quem deixou a aba aberta não via o dia que um colega gerou depois: o app
 * todo desliga a revalidação ao voltar para a aba, para poupar leituras (`AppShell`), e a
 * pessoa só via a mudança trocando de data ou recarregando (relato de 09/11/2026, a semana
 * gerada que "não apareceu"). Aqui, só nos blocos e no realizado, ela volta a valer ao
 * retomar a aba, no máximo uma vez por minuto: uma sede grande relê ~300 blocos por vez.
 */
// Visão semanal: relê ao voltar para a aba, no máximo uma vez por minuto. O DIA não usa isto: pergunta
// antes se mudou (`useReleSeMudou`, 01/12/2026).
export const AO_VOLTAR = { revalidateOnFocus: true, focusThrottleInterval: 60_000 } as const;

/** O "desde" de cada leitura do dia (hora do servidor pedida antes dela, menos a folga). */
const desdeDe = new Map<string, string>();
const relogio = async () => (await fetcher<{ agora: string }>("/api/rotinas/mudou")).agora;
/** Lê o dia guardando antes a hora do servidor (`lerComHora`); sem relógio, a chave fica sem marca. */
const fetcherDoDia = async <T,>(url: string): Promise<T> => {
  const { dado, desde } = await lerComHora(() => fetcher<T>(url), relogio);
  if (desde) desdeDe.set(url, desde);
  else desdeDe.delete(url);
  return dado;
};

/**
 * Ao voltar para a aba (no máximo uma vez por minuto), pergunta ao servidor se o dia mudou — umas 4 leituras —
 * e só relê blocos e realizado se sim, ou se não deu para saber. Antes relia o dia inteiro a cada volta (~270
 * leituras no Sul 3), mesmo sem nada novo (pedido do dono, 01/12/2026: "só ler se teve alteração").
 */
function useReleSeMudou(a: {
  chaveDia: string | null;
  chaveRealizado: string | null;
  sedeId: string;
  data: string;
  blocos?: number;
  realizados?: number;
  reler: () => void;
}) {
  const ultima = useRef(0);
  const atual = useRef(a);
  atual.current = a;
  useEffect(() => {
    const aoFocar = () => {
      if (document.visibilityState !== "visible" || Date.now() - ultima.current < 60_000) return;
      const { chaveDia, chaveRealizado, sedeId, data, blocos, realizados, reler } = atual.current;
      if (!chaveDia || !chaveRealizado || blocos === undefined || realizados === undefined) return;
      ultima.current = Date.now();
      const marcas = [desdeDe.get(chaveDia), desdeDe.get(chaveRealizado)];
      void aoVoltarNaAgenda({
        // As duas leituras precisam de marca; vale a mais antiga.
        desde: marcas.every(Boolean) ? (marcas as string[]).sort()[0] : null,
        perguntar: (desde) =>
          fetcher<{ mudou: boolean; agora: string }>(
            `/api/rotinas/mudou?${new URLSearchParams({ sede: sedeId, data, desde, nr: String(blocos), ne: String(realizados) })}`,
          ),
        reler,
        avancar: (desde) => {
          desdeDe.set(chaveDia, desde);
          desdeDe.set(chaveRealizado, desde);
        },
      });
    };
    window.addEventListener("focus", aoFocar);
    document.addEventListener("visibilitychange", aoFocar);
    return () => {
      window.removeEventListener("focus", aoFocar);
      document.removeEventListener("visibilitychange", aoFocar);
    };
  }, []);
}

/** Segunda-feira da semana que contém a data. */
function segundaDaSemana(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return somarDias(iso, -((d.getDay() + 6) % 7));
}

export function useRotinaData(
  sedeEscolhida: string,
  data: string,
  modo: "dia" | "semana",
  /** Supervisor: vê a agenda, nunca repete dia — não busca a fonte do "repetir". */
  somenteLeitura = false,
) {
  const { data: sedes } = useSWR<Sede[]>("/api/sedes", fetcher);
  // A sede com que se chegou vale enquanto a tela estiver aberta: o item do menu
  // leva para a mesma tela sem o parâmetro, e ela voltaria para a primeira sede.
  const [doLink] = useState(useSearchParams().get("sede"));
  const sedeId = sedeDaTela(sedes, sedeEscolhida, doLink);
  useRegistrarTela(modo, sedeId);

  const { data: equipeDaSede } = useSWR<Funcionario[]>(sedeId ? `/api/funcionarios?sede=${sedeId}` : null, fetcher);
  const { data: tarefas } = useSWR<Tarefa[]>(sedeId ? `/api/tarefas?sede=${sedeId}` : null, fetcher);
  const { data: locais } = useSWR<Local[]>(sedeId ? `/api/locais?sede=${sedeId}` : null, fetcher);
  // Catálogo de tipos de local: o cliente precisa dele para prever o mesmo
  // tempo que o servidor vai gravar. Coleção pequena e global — uma busca só.
  const { data: tiposLocal } = useSWR<TipoLocalCatalogo[]>("/api/tipos-local", fetcher);
  const fatorDoTipo = useMemo(
    () =>
      new Map(
        (tiposLocal ?? [])
          .filter((t) => Number(t.fator_intensidade) > 0)
          .map((t) => [t.id, Number(t.fator_intensidade)] as const),
      ),
    [tiposLocal],
  );
  const { data: categorias } = useSWR<Categoria[]>("/api/categorias", fetcher);
  const { data: periodosLetivos } = useSWR<PeriodoLetivo[]>(sedeId ? `/api/periodos-letivos?sede=${sedeId}` : null, fetcher);
  const { data: temposPessoais } = useSWR<TempoPersonalizado[]>(sedeId ? `/api/tempos-personalizados?sede=${sedeId}` : null, fetcher);
  const { data: requisitos } = useSWR<Requisito[]>("/api/requisitos", fetcher);
  const { data: qualificacoes } = useSWR<QualificacaoFuncionario[]>(sedeId ? `/api/qualificacoes?sede=${sedeId}` : null, fetcher);
  const { data: parametros } = useSWR<ParametrosResolvidos>(sedeId ? `/api/parametros?resolvidos=1&sede=${sedeId}` : null, fetcher);
  const chaveDia = sedeId ? `/api/rotinas?data=${data}&sede=${sedeId}` : null;
  const { data: rotinas, mutate: mutateRotinas } = useSWR<RotinaPlanejada[]>(chaveDia, fetcherDoDia);
  // O eventual conta na ocupação do mostrador (poucos registros por dia).
  const { data: eventuais, mutate: mutateEventuais } = useSWR<ServicoEventual[]>(sedeId ? `/api/servicos-eventuais?de=${data}&ate=${data}&sede=${sedeId}` : null, fetcher);
  const { data: ausencias } = useSWR<Ausencia[]>(sedeId ? `/api/ausencias?data=${data}&sede=${sedeId}` : null, fetcher);
  // Execuções já lançadas no dia — para destacar o passo "Registrar o realizado".
  const chaveRealizado = sedeId ? `/api/execucoes?de=${data}&ate=${data}&sede=${sedeId}` : null;
  const { data: execucoesDia, mutate: mutateExecucoesDia } = useSWR<{ rotina_id: string }[]>(chaveRealizado, fetcherDoDia);
  useReleSeMudou({
    chaveDia,
    chaveRealizado,
    sedeId,
    data,
    blocos: rotinas?.length,
    realizados: execucoesDia?.length,
    reler: () => {
      void mutateRotinas();
      void mutateExecucoesDia();
    },
  });
  // Modelos da sede — saber se há "rota padrão" (gera o dia em 1 clique).
  const { data: modelos, mutate: mutateModelos } = useSWR<
    { nome_modelo: string; padrao: boolean; evento?: boolean }[]
  >(sedeId ? `/api/modelos?sede=${sedeId}` : null, fetcher);
  // `!m.evento` espelha o filtro de `getRotaPadrao`: sem isso a tela ofereceria
  // "Gerar o dia" e a geração devolveria "sem rota".
  const temRotaPadrao = (modelos ?? []).some((m) => m.padrao && !m.evento);
  // Últimos 31 dias: só servem a dois casos — a "periódica vencida" (tarefa
  // periódica sem dia fixo) e o "repetir o dia anterior" (dia vazio e sem rota
  // padrão). Fora deles não busca. Era a maior leitura da tela: ~10 mil por
  // abertura numa sede grande rodando todo dia, e cada troca de data buscava os
  // 31 dias de novo — e em 20/10/2026 TODAS as tarefas da produção eram diárias,
  // ou seja, a leitura não servia a nada (levantamento de leituras).
  const precisaHistorico = (tarefas ?? []).some((t) => t.ativo && coberturaPorHistorico(t));
  const { data: historico } = useSWR<RotinaPlanejada[]>(
    sedeId && precisaHistorico ? `/api/rotinas?de=${somarDias(data, -31)}&ate=${somarDias(data, -1)}&sede=${sedeId}` : null,
    fetcher,
  );
  // O "repetir o dia anterior" só precisa da data mais recente e de quantos
  // blocos ela tem — contados no servidor. E só para quem pode repetir: o
  // supervisor nunca vê o botão (auditoria de leituras, 20/10/2026).
  const diaVazioSemRota = rotinas !== undefined && rotinas.length === 0 && modelos !== undefined && !temRotaPadrao;
  const { data: fonteRepetir } = useSWR<{ data: string; n: number } | null>(
    sedeId && diaVazioSemRota && !somenteLeitura ? `/api/rotinas/ultimo-dia?sede=${sedeId}&antes=${data}` : null,
    fetcher,
  );

  // Visão semanal: rotinas e ausências da semana inteira (seg–dom).
  const segunda = segundaDaSemana(data);
  const datasSemana = useMemo(() => Array.from({ length: 7 }, (_, i) => somarDias(segunda, i)), [segunda]);
  const { data: rotinasSemana, mutate: mutateSemana } = useSWR<RotinaPlanejada[]>(
    modo === "semana" && sedeId ? `/api/rotinas?de=${segunda}&ate=${somarDias(segunda, 6)}&sede=${sedeId}` : null,
    fetcher,
    AO_VOLTAR,
  );
  const { data: eventuaisSemana } = useSWR<ServicoEventual[]>(
    modo === "semana" && sedeId ? `/api/servicos-eventuais?de=${segunda}&ate=${somarDias(segunda, 6)}&sede=${sedeId}` : null,
    fetcher,
  );
  const { data: feriados } = useSWR<Feriado[]>(sedeId ? `/api/feriados?sede=${sedeId}` : null, fetcher);
  const { data: ausenciasSemana } = useSWR<Ausencia[]>(
    modo === "semana" && sedeId ? `/api/ausencias?de=${segunda}&ate=${somarDias(segunda, 6)}&sede=${sedeId}` : null,
    fetcher,
  );

  // Cessão (09/12/2026): no dia, a agenda mostra também quem foi cedido(a) a esta sede (jornada =
  // janela) e quem é de outra sede e ficou com bloco aqui sem cessão ("devolvida": coluna ausente,
  // para os blocos irem para a cobertura em vez de sumirem). Na semana, não.
  const idsDeFora = useMemo(() => {
    if (!rotinas || !equipeDaSede) return "";
    const daqui = new Set(equipeDaSede.map((f) => f.id));
    return [...new Set(rotinas.filter((r) => !daqui.has(r.funcionario_id)).map((r) => r.funcionario_id))].sort().join(",");
  }, [rotinas, equipeDaSede]);
  const { data: recebidos } = useSWR<{ cedidas: FuncionarioNaAgenda[]; devolvidas: { id: string; nome: string }[] }>(
    sedeId && modo === "dia" && equipeDaSede
      ? `/api/cessoes/recebidos?sede=${sedeId}&de=${data}&ate=${data}${idsDeFora ? `&devolvidas=${idsDeFora}` : ""}`
      : null,
    fetcher,
  );
  const funcionarios = useMemo<FuncionarioNaAgenda[] | undefined>(() => {
    if (!equipeDaSede) return undefined;
    if (!recebidos?.cedidas?.length && !recebidos?.devolvidas?.length) return equipeDaSede;
    return equipeComCessoes(equipeDaSede, recebidos.cedidas ?? [], recebidos.devolvidas ?? [], rotinas ?? [], sedeId);
  }, [equipeDaSede, recebidos, sedeId, rotinas]);

  // ausências do dia + folgas da escala (ambas bloqueiam a coluna na agenda)
  const ausentesMap = useMemo(() => {
    const m = new Map<string, string>();
    // Com a data de volta ao lado ("Férias · volta 05/01"), para a coordenação se programar.
    const porId = new Map((funcionarios ?? []).map((f) => [f.id, f]));
    for (const a of ausencias ?? []) {
      const f = porId.get(a.funcionario_id);
      const volta = f && a.data_fim ? diaDeVolta(f, a.data_fim, feriados ?? []) : "";
      const rotulo = ROTULO_AUSENCIA[a.tipo] ?? "Ausente";
      m.set(a.funcionario_id, volta ? `${rotulo} · volta ${volta.slice(8, 10)}/${volta.slice(5, 7)}` : rotulo);
    }
    for (const f of funcionarios ?? []) {
      if (f.devolvida) m.set(f.id, "Não está mais cedido(a)");
      else if (!m.has(f.id) && !jornadaDoDia(f, data).trabalha) m.set(f.id, "Folga");
    }
    return m;
  }, [ausencias, funcionarios, data, feriados]);

  const nFaltas = (ausencias ?? []).length;
  const faltamRegistrar = useMemo(() => {
    const reg = new Set((execucoesDia ?? []).map((e) => e.rotina_id));
    const hoje = hojeISO();
    const agora = new Date();
    const agoraMin = agora.getHours() * 60 + agora.getMinutes();
    return (rotinas ?? []).filter((r) => {
      return !reg.has(r.id) && rotinaAguardaConfirmacao(r, hoje, agoraMin);
    }).length;
  }, [data, execucoesDia, rotinas]);

  return {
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
    mutateRotinas,
    eventuais,
    mutateEventuais,
    eventuaisSemana,
    feriados,
    ausencias,
    historico,
    modelos,
    mutateModelos,
    temRotaPadrao,
    datasSemana,
    rotinasSemana,
    mutateSemana,
    ausenciasSemana,
    ausentesMap,
    cedidasDoDia: recebidos?.cedidas ?? [],
    fonteRepetir,
    nFaltas,
    faltamRegistrar,
  };
}
