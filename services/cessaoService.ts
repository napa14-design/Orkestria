/**
 * Cessão de uma pessoa a outra sede (09/12/2026). Pedido da coordenação da UniBenfica: com metade
 * da equipe de férias, ela precisava passar tarefas para gente do colégio, e só o administrador
 * cruzava sedes. Decisão do dono: quem opera a sede de destino PEDE e a pessoa já é dela na janela;
 * a sede de origem é avisada e pode tomar de volta.
 *
 * O dado é o empréstimo que já existia (serviço eventual com `libera_rota`, gravado na sede de
 * ORIGEM) com `sede_destino_id`. Na origem nada muda: a pessoa sai da rota na janela. No destino,
 * ela aparece como uma cópia mínima do cadastro, com a jornada = janela, e pode receber tarefa.
 */
import { intervalosDoFuncionario, jornadaDoDia, minutosDoEventual, ocupaHorario } from "@/lib/calculations";
import { primeiroEncaixe } from "@/lib/emprestimo";
import { agoraHHMM, hhmmParaMin, hojeISO, minParaHHMM } from "@/lib/dateUtils";
import { getDataSource } from "@/lib/datasource";
import { noQuadro } from "@/lib/desligamento";
import type { Funcionario, ServicoEventual } from "@/types";
import { ErroPermissao, ErroValidacao } from "./erros";
import { getRotinasByData } from "./rotinasService";

/**
 * As cessões e empréstimos desta pessoa na data (lê pelo funcionário: poucas linhas). Só os que ela
 * ainda pode cumprir: gravados pela sede em que ela está hoje e com ela no quadro no dia. Cessão de
 * quem foi transferido(a) ou desligado(a) depois não autoriza nada (revisão de segurança, 09/12/2026).
 */
export async function emprestimosDaPessoaNoDia(f: Pick<Funcionario, "id" | "sede_id"> & Parameters<typeof noQuadro>[0], data: string): Promise<ServicoEventual[]> {
  if (!noQuadro(f, data)) return [];
  const ds = await getDataSource();
  // Duas igualdades (pessoa e data): sem índice composto, e não lê o histórico inteiro dela.
  return (
    await ds.consultar("servicos_eventuais", [
      { campo: "funcionario_id", op: "==", valor: f.id },
      { campo: "data", op: "==", valor: data },
    ])
  ).filter((e) => e.libera_rota === true && e.sede_id === f.sede_id);
}

/**
 * A pessoa como a agenda do destino a vê: só o necessário para a coluna e as validações. A jornada
 * é a janela da cessão (escala "todos", sem horário de sábado), com os intervalos daquele dia. O
 * cadastro de RH (matrícula, empresa, nome completo, admissão, observações) não sai daqui.
 */
export function copiaDaCedida(f: Funcionario, c: Pick<ServicoEventual, "id" | "sede_id" | "data" | "inicio" | "fim">, sedeDestino: string) {
  // Só as pausas que caem na janela, cortadas nela: o almoço fora da janela não desconta daqui
  // (sem o corte, 13h–16h com almoço às 11h30 dava "líquido 1h").
  const ja = hhmmParaMin(c.inicio);
  const jb = hhmmParaMin(c.fim);
  const pausas = intervalosDoFuncionario(jornadaDoDia(f, c.data))
    .map((iv) => [Math.max(ja, hhmmParaMin(iv.inicio)), Math.min(jb, hhmmParaMin(iv.fim))] as const)
    .filter(([a, b]) => b > a);
  const maior = pausas.reduce<readonly [number, number] | null>((m, p) => (!m || p[1] - p[0] > m[1] - m[0] ? p : m), null);
  const dia = {
    intervalo_min: pausas.reduce((s, [a, b]) => s + b - a, 0),
    intervalo_inicio: maior ? minParaHHMM(maior[0]) : "",
    intervalo_fim: maior ? minParaHHMM(maior[1]) : "",
    intervalos: pausas.map(([a, b]) => `${minParaHHMM(a)}-${minParaHHMM(b)}`).join(";"),
  };
  return {
    id: f.id,
    nome: f.nome,
    genero: f.genero,
    sede_id: sedeDestino,
    turno: f.turno,
    entrada: c.inicio,
    saida: c.fim,
    intervalo_min: dia.intervalo_min,
    intervalo_inicio: dia.intervalo_inicio,
    intervalo_fim: dia.intervalo_fim,
    intervalos: dia.intervalos,
    escala: "todos" as const,
    cargo: f.cargo,
    ativo: true,
    observacoes: "",
    criado_por: "",
    criado_em: "",
    atualizado_por: "",
    atualizado_em: "",
    /** Para a tela dizer de onde ela veio e até quando; não é coluna do cadastro. */
    cedida: { cessao_id: c.id, sede_origem_id: c.sede_id, sede_origem_nome: "", data: c.data, inicio: c.inicio, fim: c.fim },
  };
}

export type PessoaCedida = ReturnType<typeof copiaDaCedida>;

/** Cessões recebidas por `sedeId` no período (até 7 dias), uma entrada por pessoa e dia. */
export async function getRecebidos(sedeId: string, de: string, ate: string): Promise<PessoaCedida[]> {
  const ds = await getDataSource();
  const cessoes = (await ds.consultar("servicos_eventuais", [{ campo: "sede_destino_id", op: "==", valor: sedeId }])).filter(
    (e) => e.libera_rota === true && e.funcionario_id && e.data >= de && e.data <= ate,
  );
  if (!cessoes.length) return [];
  const ids = [...new Set(cessoes.map((c) => c.funcionario_id))];
  const origens = [...new Set(cessoes.map((c) => c.sede_id))];
  const [pessoasLidas, sedesLidas] = await Promise.all([
    Promise.all(ids.map((id) => ds.obter("funcionarios", id))),
    Promise.all(origens.map((id) => ds.obter("sedes", id))),
  ]);
  const pessoas = new Map(pessoasLidas.filter((f): f is Funcionario => !!f).map((f) => [f.id, f]));
  const nomeSede = new Map(sedesLidas.filter((s) => !!s).map((s) => [s!.id, s!.nome_sede]));
  return cessoes
    .filter((c) => {
      const f = pessoas.get(c.funcionario_id);
      // A cessão só vale enquanto a pessoa é da sede que cedeu e está no quadro naquele dia.
      return f && f.sede_id === c.sede_id && noQuadro(f, c.data);
    })
    .map((c) => {
      const copia = copiaDaCedida(pessoas.get(c.funcionario_id)!, c, sedeId);
      return { ...copia, cedida: { ...copia.cedida, sede_origem_nome: nomeSede.get(c.sede_id) ?? "" } };
    })
    .sort((a, b) => a.cedida.data.localeCompare(b.cedida.data) || a.nome.localeCompare(b.nome, "pt-BR"));
}

/**
 * Quem é de outra sede e ainda tem bloco em `sedeId` neste dia sem cessão que o cubra (tomada de
 * volta, devolvida, ou remanejada pelo administrador). Só o nome: a agenda mostra a coluna como
 * ausente, para os blocos aparecerem na cobertura em vez de sumirem.
 */
export async function getDevolvidas(sedeId: string, data: string, ids: string[]): Promise<{ id: string; nome: string }[]> {
  const ds = await getDataSource();
  // Só quem tem bloco aqui nesse dia: sem isso, o id viraria um jeito de ler o nome de qualquer
  // pessoa. O dia da sede é uma consulta só (índice sede + data), não o histórico de cada id.
  const comBloco = new Set((await getRotinasByData(data, sedeId)).map((r) => r.funcionario_id));
  const out: { id: string; nome: string }[] = [];
  for (const id of [...new Set(ids)].filter((id) => comBloco.has(id)).slice(0, 30)) {
    const f = await ds.obter("funcionarios", id);
    if (f && f.sede_id !== sedeId) out.push({ id: f.id, nome: f.nome });
  }
  return out;
}

export interface RotaAssumida {
  /** Quem está ausente (da sede que recebeu). */
  de: string;
  deId: string;
  paraId: string;
  /** A cedida que assumiu. */
  para: string;
  tarefas: number;
}

/**
 * "Assume a rota de" (11/12/2026, pedido da coordenação da UniBenfica): nos dias em que a pessoa
 * da sede que recebeu está ausente, os blocos dela que cabem inteiros na janela da cessão passam
 * para a cedida — sem a coordenação repassar um a um todo dia. Pela MESMA validação do arrasto
 * (`updateRotina`): o que ela recusar (choque, pausa da cedida) fica no nome da ausente e aparece
 * na Cobertura, como antes. Não mexe no que já foi feito, no que já começou nem no que alguém já
 * tirou da ausente; repetir não muda nada (só toca bloco que ainda é dela).
 *
 * Roda ao pedir a cessão (dias que já têm agenda) e ao gerar o dia do destino, antes do remanejo
 * automático das críticas — senão a crítica iria para um colega e a cedida ficaria sem ela.
 */
export async function passarRotaAosCedidos(sedeId: string, data: string): Promise<RotaAssumida[]> {
  const hoje = hojeISO();
  if (data < hoje) return [];
  const ds = await getDataSource();
  // Pela data (poucas linhas na rede inteira), não pelo destino: as cessões da sede só crescem.
  const cessoes = (await ds.consultar("servicos_eventuais", [{ campo: "data", op: "==", valor: data }])).filter(
    (e) => e.libera_rota === true && e.sede_destino_id === sedeId && !!e.assume_rota_de && !!e.funcionario_id,
  );
  if (!cessoes.length) return [];
  const { getExecucoes } = await import("./execucoesService");
  const { ausenteEm } = await import("./ausenciasService");
  const { updateRotina } = await import("./rotinasService");
  const [rotinas, execucoes] = await Promise.all([getRotinasByData(data, sedeId), getExecucoes(data, data, sedeId)]);
  const feitas = new Set(execucoes.map((e) => e.rotina_id));
  const agora = data === hoje ? agoraHHMM() : "00:00";
  const feitos: RotaAssumida[] = [];
  for (const c of cessoes) {
    const [titular, cedida] = await Promise.all([ds.obter("funcionarios", c.assume_rota_de!), ds.obter("funcionarios", c.funcionario_id)]);
    // A titular é da sede que recebeu; a cedida ainda é da sede que cedeu e está no quadro.
    if (!titular || titular.sede_id !== sedeId || !noQuadro(titular, data) || !cedida || cedida.sede_id !== c.sede_id || !noQuadro(cedida, data)) continue;
    if (!(await ausenteEm(titular.id, data))) continue;
    const blocos = rotinas
      .filter(
        (r) =>
          r.funcionario_id === titular.id &&
          (r.status === "planejada" || r.status === "pendente") &&
          !feitas.has(r.id) &&
          // Bloco que o remanejo automático marcou (ou que a coordenação desfez) é decisão dela.
          !r.remanejo_auto &&
          r.inicio_planejado >= agora,
      )
      .sort((a, b) => a.inicio_planejado.localeCompare(b.inicio_planejado) || a.id.localeCompare(b.id));
    // O que a cedida já ocupa no destino (tarefas e pausas dentro da janela): o encaixe desvia disso.
    const ocupa: [number, number][] = [
      ...rotinas
        .filter((r) => r.funcionario_id === cedida.id && ocupaHorario(r))
        .map((r) => [hhmmParaMin(r.inicio_planejado), hhmmParaMin(r.fim_planejado)] as [number, number]),
      ...intervalosDoFuncionario(copiaDaCedida(cedida, c, sedeId)).map((iv) => [hhmmParaMin(iv.inicio), hhmmParaMin(iv.fim)] as [number, number]),
    ];
    const passar = async (r: (typeof blocos)[number], inicio?: string): Promise<boolean> => {
      try {
        // Com qualquer alerta (requisito, gênero, sobrecarga) fica onde está: a mesma régua do
        // remanejo automático das críticas (decisão do dono), porque ninguém olhou antes de mover.
        // A observação diz por que o bloco mudou de dono (quem olha a agenda não viu o pedido).
        const { rotina } = await updateRotina(
          r.id,
          {
            funcionario_id: cedida.id,
            ...(inicio ? { inicio_planejado: inicio } : {}),
            observacao: `Rota de ${titular.nome} (cessão)`,
            bloquearAlertas: true,
          },
          // Mudou de horário: guarda o de antes (se a rota já não o guarda), para a cópia do dia.
          { seAindaFor: titular.id, assumidaDe: titular.id, ...(inicio && !r.origem_inicio ? { origemInicio: r.inicio_planejado } : {}) },
        );
        ocupa.push([hhmmParaMin(rotina.inicio_planejado), hhmmParaMin(rotina.fim_planejado)]);
        return true;
      } catch (e) {
        // Recusado pela validação: fica com a ausente, na Cobertura. Outra falha (banco) também não
        // derruba os próximos, mas fica registrada.
        if (!(e instanceof ErroValidacao)) console.error("Assume a rota: falha ao passar bloco", r.id, e instanceof Error ? e.name : "");
        return false;
      }
    };
    let n = 0;
    // 1º o que cabe no horário dela como está; depois, na ordem da rota, o resto vai para o primeiro
    // horário livre dela na janela (encaixe, 11/12/2026): a cedida da manhã faz a rota de quem é da noite.
    const sobra: typeof blocos = [];
    for (const r of blocos) {
      const naJanela = c.inicio <= r.inicio_planejado && r.fim_planejado <= c.fim;
      if (naJanela && (await passar(r))) n++;
      else sobra.push(r);
    }
    // Hoje, de agora em diante, no próximo múltiplo de 5 min (às 10:07 não propõe 10:07).
    const aPartirDe = data === hoje ? Math.ceil(hhmmParaMin(agora) / 5) * 5 : 0;
    for (const r of sobra) {
      const slot = primeiroEncaixe({
        janela: [hhmmParaMin(c.inicio), hhmmParaMin(c.fim)],
        ocupa,
        duracao: hhmmParaMin(r.fim_planejado) - hhmmParaMin(r.inicio_planejado),
        aPartirDe,
      });
      if (slot !== null && (await passar(r, minParaHHMM(slot)))) n++;
    }
    if (n) feitos.push({ de: titular.nome, deId: titular.id, para: cedida.nome, paraId: cedida.id, tarefas: n });
  }
  return feitos;
}

/** Ainda dá para editar: é de um dia futuro, ou de hoje e não começou. */
export function cessaoAindaNaoComecou(c: Pick<ServicoEventual, "data" | "inicio">): boolean {
  const hoje = hojeISO();
  return c.data > hoje || (c.data === hoje && agoraHHMM() < c.inicio);
}

/** Corta a cessão de hoje na hora dada (o que ela já fez lá fica); o tempo acompanha o horário. */
export async function cortarCessao(c: ServicoEventual, hora: string): Promise<void> {
  await (await getDataSource()).atualizar("servicos_eventuais", c.id, {
    fim: hora,
    tempo_min: Math.round(minutosDoEventual({ ...c, fim: hora })),
  });
}

/** Pessoas de outra sede para o pedido: nome e horário, nada do RH. */
export async function getCandidatosDaSede(sedeOrigem: string, hoje: string) {
  const ds = await getDataSource();
  return (await ds.consultar("funcionarios", [{ campo: "sede_id", op: "==", valor: sedeOrigem }]))
    .filter((f) => noQuadro(f, hoje))
    .map((f) => ({ id: f.id, nome: f.nome, entrada: f.entrada, saida: f.saida }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/**
 * Encerra a cessão da pessoa para `sedeDestino` a partir de `aPartirDe` (inclusive): apaga os
 * lançamentos desses dias. `podeMexer` recebe cada lançamento: a rota confere que quem pede opera
 * a origem (tomar de volta) ou o destino (devolver). O que já passou para outra pessoa não volta
 * sozinho, como no empréstimo; os blocos que ela tinha no destino aparecem lá como "devolvida".
 */
export async function encerrarCessao(
  funcionarioId: string,
  sedeDestino: string,
  aPartirDe: string,
  podeMexer: (c: ServicoEventual) => boolean,
  /** Hoje e a hora de agora: a cessão de hoje que já começou é cortada aqui, não apagada. */
  agora: { data: string; hora: string },
  /** Só até esta data (inclusive) — "Tomar de volta" na agenda é daquele dia; sem ela, daí em diante. */
  ate?: string,
): Promise<number> {
  const ds = await getDataSource();
  const alvos = (await ds.consultar("servicos_eventuais", [{ campo: "funcionario_id", op: "==", valor: funcionarioId }])).filter(
    (e) => e.libera_rota === true && e.sede_destino_id === sedeDestino && e.data >= aPartirDe && (!ate || e.data <= ate),
  );
  if (!alvos.length) return 0;
  if (alvos.some((c) => !podeMexer(c))) throw new ErroPermissao("Só quem opera a sede que cedeu ou a que recebeu encerra a cessão.");
  let mudou = 0;
  for (const c of alvos) {
    // A manhã que ela passou lá continua registrada: o que fez no destino segue contado, e os
    // blocos dela na origem dessa parte continuam "emprestada" (não viram realizado falso).
    if (c.data === agora.data && c.fim <= agora.hora) continue; // já terminou: nada a devolver
    if (c.data === agora.data && c.inicio < agora.hora) await cortarCessao(c, agora.hora);
    else await ds.excluir("servicos_eventuais", c.id);
    mudou++;
  }
  return mudou;
}
