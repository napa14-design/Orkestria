/**
 * Empréstimo a outra unidade (23/11/2026): a coordenação manda uma pessoa ajudar outra unidade
 * por algumas horas ou dias. É uma atividade adicional ("Apoio a outro setor") com `libera_rota`:
 * nesse horário ela sai da rota. Funções puras, usadas pela Central e pelo remanejo automático:
 *  - os blocos dela que caem na janela ficam sem dono (como os de quem faltou);
 *  - nesse dia ela não recebe tarefa de ninguém (a janela não aparece como "ocupada" para a
 *    redistribuição, então excluí-la do dia é o jeito seguro de não devolver a tarefa a ela).
 */
import type { Funcionario, RotinaPlanejada, ServicoEventual } from "@/types";

/** De onde e até quando a pessoa cedida está na sede que a recebeu (só na tela; não é coluna). */
export interface CedidaInfo {
  cessao_id: string;
  sede_origem_id: string;
  sede_origem_nome?: string;
  data: string;
  inicio: string;
  fim: string;
}

/**
 * A pessoa como a agenda a vê: a equipe da sede, mais quem foi cedido(a) a ela no dia (jornada =
 * janela) e quem é de outra sede e ficou com bloco aqui sem cessão (`devolvida`, aparece ausente).
 */
export type FuncionarioNaAgenda = Funcionario & { cedida?: CedidaInfo; devolvida?: boolean };
import { janelaDoEventual } from "./calculations";
import { hhmmParaMin } from "./dateUtils";

type EventualDoEmprestimo = Pick<ServicoEventual, "funcionario_id" | "data" | "inicio" | "fim" | "libera_rota"> &
  Partial<Pick<ServicoEventual, "sede_destino_id">>;

/** Pessoas emprestadas na data (com janela válida). */
export function emprestadosNoDia(eventuais: EventualDoEmprestimo[], data: string): Set<string> {
  return new Set(eventuais.filter((e) => e.libera_rota === true && e.data === data && e.funcionario_id && janelaDoEventual(e)).map((e) => e.funcionario_id));
}

/**
 * Ids dos blocos que caem, ao menos em parte, numa janela de empréstimo da mesma pessoa e dia.
 * O bloco da sede que RECEBEU a cessão não conta: é justamente o trabalho dela lá.
 */
export function blocosNoEmprestimo(
  rotinas: (Pick<RotinaPlanejada, "id" | "funcionario_id" | "data" | "inicio_planejado" | "fim_planejado"> & Partial<Pick<RotinaPlanejada, "sede_id">>)[],
  eventuais: EventualDoEmprestimo[],
): Set<string> {
  const janelas = new Map<string, { j: [number, number]; destino?: string }[]>();
  for (const e of eventuais) {
    if (e.libera_rota !== true || !e.funcionario_id) continue;
    const j = janelaDoEventual(e);
    if (!j) continue;
    const k = `${e.funcionario_id}|${e.data}`;
    janelas.set(k, [...(janelas.get(k) ?? []), { j, destino: e.sede_destino_id || undefined }]);
  }
  const ids = new Set<string>();
  for (const r of rotinas) {
    const js = janelas.get(`${r.funcionario_id}|${r.data}`);
    if (!js) continue;
    const ini = hhmmParaMin(r.inicio_planejado);
    const fim = hhmmParaMin(r.fim_planejado);
    if (js.some(({ j: [a, b], destino }) => ini < b && fim > a && !(destino && r.sede_id === destino))) ids.add(r.id);
  }
  return ids;
}

/**
 * A cessão que deixa esta pessoa trabalhar na sede `sedeDestino` em [inicio, fim] nesta data: o
 * bloco inteiro dentro da janela. `null` = não há, e a pessoa segue sendo só da sede dela.
 */
export function cessaoQueCobre<E extends EventualDoEmprestimo>(
  eventuais: E[],
  funcionarioId: string,
  sedeDestino: string,
  data: string,
  inicio: string,
  fim: string,
): E | null {
  const a = hhmmParaMin(inicio);
  const b = hhmmParaMin(fim);
  if (!(b > a)) return null;
  return (
    eventuais.find((e) => {
      if (e.libera_rota !== true || e.funcionario_id !== funcionarioId || e.data !== data || !sedeDestino || e.sede_destino_id !== sedeDestino) return false;
      const j = janelaDoEventual(e);
      return !!j && j[0] <= a && b <= j[1];
    }) ?? null
  );
}

/**
 * Encaixe de horário (11/12/2026): o primeiro início livre, em minutos, para uma tarefa de `duracao`
 * dentro da `janela` da cessão, sem encostar no que já `ocupa` (tarefas e pausas da cedida) e não
 * antes de `aPartirDe`. `null` = não cabe. Pedido da UniBenfica: as cedidas do colégio trabalham de
 * manhã e à tarde e fazem a rota de quem trabalha à tarde e à noite — no horário DELAS.
 */
export function primeiroEncaixe(args: {
  janela: [number, number];
  ocupa: [number, number][];
  duracao: number;
  aPartirDe?: number;
}): number | null {
  const { janela, ocupa, duracao } = args;
  if (!(duracao > 0)) return null;
  const inicio = Math.max(janela[0], args.aPartirDe ?? 0);
  // O primeiro início possível é o começo da janela ou o fim de algo que ocupa.
  const candidatos = [inicio, ...ocupa.map(([, b]) => b)].filter((s) => s >= inicio).sort((a, b) => a - b);
  for (const s of candidatos) {
    const e = s + duracao;
    if (e > janela[1]) return null;
    if (!ocupa.some(([a, b]) => s < b && a < e)) return s;
  }
  return null;
}

/** O bloco cabe inteiro numa janela de cessão desta pessoa (das cedidas que o destino recebeu)? */
export function blocoCobertoPorCedida(
  r: Pick<RotinaPlanejada, "funcionario_id" | "inicio_planejado" | "fim_planejado">,
  cedidas: Pick<FuncionarioNaAgenda, "id" | "cedida">[],
): boolean {
  return cedidas.some((c) => c.id === r.funcionario_id && !!c.cedida && c.cedida.inicio <= r.inicio_planejado && r.fim_planejado <= c.cedida.fim);
}

/**
 * A equipe que a agenda do destino mostra no dia: a da sede, mais uma coluna por pessoa cedida
 * (duas cessões da mesma pessoa no dia viram uma coluna, da primeira entrada à última saída) e as
 * devolvidas. Cedida com bloco fora de toda janela dela — tomada de volta no meio do dia, com a
 * janela cortada — passa a devolvida: a coluna fica ausente e os blocos vão para a cobertura.
 * O servidor confere cada bloco de novo; isto é só o que a tela mostra.
 */
export function equipeComCessoes(
  equipe: Funcionario[],
  cedidas: FuncionarioNaAgenda[],
  devolvidas: { id: string; nome: string }[],
  rotinas: Pick<RotinaPlanejada, "funcionario_id" | "inicio_planejado" | "fim_planejado" | "status">[],
  sedeId: string,
): FuncionarioNaAgenda[] {
  const porPessoa = new Map<string, FuncionarioNaAgenda>();
  for (const c of cedidas) {
    const ja = porPessoa.get(c.id);
    if (!ja) porPessoa.set(c.id, c);
    else porPessoa.set(c.id, { ...ja, entrada: c.entrada < ja.entrada ? c.entrada : ja.entrada, saida: c.saida > ja.saida ? c.saida : ja.saida });
  }
  const ocupa = rotinas.filter((r) => r.status !== "cancelada" && r.status !== "remanejada");
  const daPessoa = (id: string) => ocupa.filter((r) => r.funcionario_id === id);
  const jornadaDosBlocos = (id: string) => {
    const dela = daPessoa(id);
    return {
      entrada: dela.reduce((m, r) => (r.inicio_planejado < m ? r.inicio_planejado : m), "23:59"),
      saida: dela.reduce((m, r) => (r.fim_planejado > m ? r.fim_planejado : m), "00:00"),
    };
  };
  const colunas: FuncionarioNaAgenda[] = [];
  for (const c of porPessoa.values()) {
    const fora = daPessoa(c.id).some((r) => !blocoCobertoPorCedida(r, cedidas));
    colunas.push(fora ? { ...c, ...jornadaDosBlocos(c.id), intervalo_min: 0, intervalo_inicio: "", intervalo_fim: "", intervalos: "", devolvida: true } : c);
  }
  for (const d of devolvidas) {
    if (porPessoa.has(d.id)) continue;
    colunas.push({
      ...d, genero: "", sede_id: sedeId, turno: "manha", ...jornadaDosBlocos(d.id), intervalo_min: 0, intervalo_inicio: "",
      intervalo_fim: "", intervalos: "", escala: "todos", cargo: "", ativo: true, observacoes: "", criado_por: "", criado_em: "",
      atualizado_por: "", atualizado_em: "", devolvida: true,
    } as FuncionarioNaAgenda);
  }
  return [...equipe, ...colunas];
}
