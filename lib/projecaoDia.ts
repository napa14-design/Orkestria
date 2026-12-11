/**
 * Projeção do dia a partir da rota padrão — **a decisão, sem a gravação**.
 *
 * Existe para que a geração real e a *geração sombra* usem exatamente o mesmo
 * julgamento. Se a sombra reimplementasse as regras de descarte, ela divergiria
 * da realidade em silêncio e o relatório passaria a mentir com aparência de
 * medição. Aqui é função pura: recebe o que já foi lido do banco e devolve o que
 * seria materializado e o que seria descartado, com o motivo.
 *
 * A ORDEM dos testes é significativa: o motivo relatado é o primeiro que se
 * aplica. Mexer na ordem muda o texto que o supervisor lê.
 */
import { jornadaDoDia, ocupaHorario } from "./calculations";
import { diaDaSemana, hhmmParaMin, parseDiasSemana } from "./dateUtils";
import { noQuadro } from "./desligamento";
import type { Funcionario, ModeloRotinaItem, RotinaPlanejada, Tarefa } from "@/types";

export type MotivoDescarte =
  /** Já existe no dia (a geração é idempotente). */
  | "ja_no_dia"
  /** Tarefa ou funcionário do item saiu do cadastro depois de a rota ser salva. */
  | "cadastro_removido"
  /**
   * A tarefa, ou o local dela, foi marcada como inativa. A tela manda "inativar em vez de
   * excluir" quando há histórico, e a geração não olhava `ativo`: a tarefa inativa seguiria
   * nascendo no dia (23/11/2026).
   */
  | "inativo"
  /** O item da rota vale só em certos dias da semana, e hoje não é um deles. */
  | "item_de_outro_dia"
  /** Hoje existe camada que SUBSTITUI o dia, e este item não é dela. */
  | "substituido_por_camada"
  /** O bloco existe mas já saiu do planejado (realizado, cancelado…): não se mexe. */
  | "bloco_ja_iniciado"
  /** O bloco existe e foi movido À MÃO: a decisão humana vence a rota. */
  | "movido_a_mao"
  | "fora_do_periodo_letivo"
  /** A TAREFA é semanal e hoje não está nos dias dela. */
  | "outro_dia_da_semana"
  | "folga_pela_escala"
  /**
   * Hoje a pessoa tem HORÁRIO PRÓPRIO (o sábado com `entrada_sabado`/`saida_sabado`)
   * e o item não cabe nele. A rota padrão salva para "seg a sáb" punha o dia
   * inteiro de semana no sábado de 07:00–11:15 — 90 de 166 blocos fora do
   * horário na PQL 1 em 31/10/2026. Só nos dias de horário próprio: num dia
   * comum, rota que passa do expediente continua sendo o dado (e o alerta).
   */
  | "fora_do_horario_do_dia"
  | "pessoa_ausente"
  /**
   * A pessoa já tem outra tarefa nesse horário — montada à mão no lugar de um
   * bloco da rota que alguém excluiu. Excluir não deixa rastro, então sem este
   * motivo gerar de novo recriava o bloco por cima (Pré Sul, 20/10/2026).
   */
  | "horario_ocupado"
  /**
   * Desligado a partir desta data, ou inativado. Antes deste motivo a geração
   * criava blocos para inativos: nada aqui olhava `ativo` (13/10/2026).
   */
  | "fora_do_quadro";

export interface ItemDescartado {
  item: ModeloRotinaItem;
  motivo: MotivoDescarte;
}

/** O bloco existe e a rota mudou: alinhar em vez de criar outro ao lado. */
export interface ItemParaAtualizar {
  item: ModeloRotinaItem;
  bloco: RotinaPlanejada;
}

export interface Projecao {
  /** Itens que a geração criaria agora. */
  materializar: ModeloRotinaItem[];
  /** Blocos que a geração atualizaria (a rota mudou de horário/duração). */
  atualizar: ItemParaAtualizar[];
  descartados: ItemDescartado[];
}

export interface ContextoProjecao {
  data: string;
  tarefas: Map<string, Tarefa>;
  funcionarios: Map<string, Funcionario>;
  /** Blocos do dia que contam (canceladas já filtradas por quem chama). */
  blocosDoDia: RotinaPlanejada[];
  /** Ids de funcionários com ausência registrada na data. */
  ausentes: Set<string>;
  letivoFora: boolean;
  /** Locais marcados como inativos: as tarefas deles não nascem no dia. */
  locaisInativos?: ReadonlySet<string>;
  /** Minutos que o item ocuparia — o mesmo cálculo que a geração grava. */
  duracaoDoItem: (item: ModeloRotinaItem) => number;
}

/**
 * Chave de identidade do bloco materializado.
 *
 * **Ela não reconcilia**: mudar o horário na rota produz outra chave, então o
 * bloco antigo permanece e o novo nasce ao lado. A troca por
 * `data|id_do_item_da_rota` é tarefa própria — a geração sombra existe, entre
 * outras coisas, para medir com que frequência isso acontece de verdade.
 */
export function chaveMaterializacao(
  funcionarioId: string,
  tarefaId: string,
  inicio: string,
): string {
  return `${funcionarioId}|${tarefaId}|${inicio}`;
}

/** O item vale no dia da semana `dow`? Sem dias declarados = vale todo dia. */
function valeNoDia(item: ModeloRotinaItem, dow: number): boolean {
  const dias = parseDiasSemana(item.dias_semana);
  return dias.length === 0 || dias.includes(dow);
}

/**
 * Camadas que SUBSTITUEM o dia hoje (por `nome_modelo`).
 *
 * Quando existe alguma, o dia é montado **só** por ela: é o caso de "a segunda
 * tem programação própria", em que somar a rota de todo dia duplicaria o dia
 * inteiro. Sem nenhuma, o dia é a união das camadas que acrescentam.
 */
export function camadasQueSubstituem(itens: ModeloRotinaItem[], dow: number): Set<string> {
  return new Set(
    itens.filter((i) => i.substitui === true && valeNoDia(i, dow)).map((i) => i.nome_modelo),
  );
}

export function projetarDiaDaRota(
  itens: ModeloRotinaItem[],
  ctx: ContextoProjecao,
): Projecao {
  const dow = diaDaSemana(ctx.data);
  const substitutas = camadasQueSubstituem(itens, dow);
  const materializar: ModeloRotinaItem[] = [];
  const atualizar: ItemParaAtualizar[] = [];
  const descartados: ItemDescartado[] = [];
  const descartar = (item: ModeloRotinaItem, motivo: MotivoDescarte) =>
    descartados.push({ item, motivo });

  // Bloco por item da rota que o gerou — a identidade que sobrevive a mudança de
  // horário. E a chave antiga como rede: bloco criado à mão ou gerado antes deste
  // campo existir não tem `origem_item_id`, e não pode ser duplicado por isso.
  const porItem = new Map<string, RotinaPlanejada>();
  const chavesDoDia = new Set<string>();
  for (const b of ctx.blocosDoDia) {
    if (b.origem_item_id) porItem.set(b.origem_item_id, b);
    chavesDoDia.add(chaveMaterializacao(b.funcionario_id, b.tarefa_id, b.inicio_planejado));
  }
  // Dono do item na rota: bloco arrastado para OUTRA pessoa, mesmo sem mudar o
  // horário, já é decisão humana e ocupa o horário dela (auditoria, 21/10/2026).
  const donoDoItem = new Map(itens.map((i) => [i.id, i.funcionario_id]));
  const daRotaNoLugar = (b: RotinaPlanejada) =>
    !!b.origem_item_id &&
    donoDoItem.get(b.origem_item_id) === b.funcionario_id &&
    b.status === "planejada" &&
    (!b.origem_inicio || b.inicio_planejado === b.origem_inicio);

  for (const item of itens) {
    const existente = porItem.get(item.id);
    if (existente) {
      if (existente.status !== "planejada") {
        descartar(item, "bloco_ja_iniciado");
        continue;
      }
      // Bloco que mudou de dono (arrastado, ou passado à cedida pelo "Assume a rota de") é decisão
      // de alguém: a rota não o realinha. Realinhar levava o bloco da cedida para fora da janela da
      // cessão, sem a validação do arrasto (auditoria, 11/12/2026).
      // Só avisa quando a rota mudou e o bloco não acompanhou: com a rota igual, cada bloco passado à
      // cedida virava uma linha "movido à mão" a cada geração (auditoria, 11/12/2026).
      if (existente.funcionario_id !== item.funcionario_id) {
        const rotaMudou =
          (!!existente.origem_inicio && item.inicio_planejado !== existente.origem_inicio) ||
          (item.duracao_min != null && existente.tempo_previsto_min !== item.duracao_min);
        descartar(item, rotaMudou ? "movido_a_mao" : "ja_no_dia");
        continue;
      }
      // Mão humana vence a rota: se o bloco não está mais onde a rota o pôs,
      // alguém o moveu de propósito.
      if (existente.origem_inicio && existente.inicio_planejado !== existente.origem_inicio) {
        descartar(item, "movido_a_mao");
        continue;
      }
      const horarioMudou = existente.inicio_planejado !== item.inicio_planejado;
      const duracaoMudou =
        item.duracao_min != null && existente.tempo_previsto_min !== item.duracao_min;
      if (horarioMudou || duracaoMudou) atualizar.push({ item, bloco: existente });
      else descartar(item, "ja_no_dia");
      continue;
    }
    if (chavesDoDia.has(chaveMaterializacao(item.funcionario_id, item.tarefa_id, item.inicio_planejado))) {
      descartar(item, "ja_no_dia");
      continue;
    }
    const tarefa = ctx.tarefas.get(item.tarefa_id);
    const funcionario = ctx.funcionarios.get(item.funcionario_id);
    if (!tarefa || !funcionario) {
      descartar(item, "cadastro_removido");
      continue;
    }
    if (tarefa.ativo === false || ctx.locaisInativos?.has(item.local_id)) {
      descartar(item, "inativo");
      continue;
    }
    // Quem saiu do quadro não tem dia: nenhum outro motivo importa. A rota fica
    // guardada como posto vago, à espera de quem assumir.
    if (!noQuadro(funcionario, ctx.data)) {
      descartar(item, "fora_do_quadro");
      continue;
    }
    // Recorrência do próprio item: é o que permite a sede ter a camada de todo
    // dia mais camadas por dia da semana. Vazio = todo dia (rotas antigas).
    if (!valeNoDia(item, dow)) {
      descartar(item, "item_de_outro_dia");
      continue;
    }
    // Hoje tem camada que substitui o dia: só ela monta.
    if (substitutas.size > 0 && !substitutas.has(item.nome_modelo)) {
      descartar(item, "substituido_por_camada");
      continue;
    }
    if (tarefa.depende_calendario && ctx.letivoFora) {
      descartar(item, "fora_do_periodo_letivo");
      continue;
    }
    if (tarefa.frequencia === "semanal") {
      const dias = parseDiasSemana(tarefa.dias_semana);
      if (dias.length && !dias.includes(dow)) {
        descartar(item, "outro_dia_da_semana");
        continue;
      }
    }
    if (!jornadaDoDia(funcionario, ctx.data).trabalha) {
      descartar(item, "folga_pela_escala");
      continue;
    }
    // Quem está ausente NÃO é motivo de descarte (decisão do dono, 12/11/2026): a
    // tarefa nasce no nome dele e aparece em "Cobertura de ausência" para o
    // coordenador remanejar — igual a quando a falta é lançada depois de gerar. Antes
    // ela simplesmente não nascia, e quem gerava com a falta já lançada ficava sem a
    // lista. A crítica, além disso, o remanejo automático passa a alguém. As outras
    // regras (sábado, horário ocupado) valem como para quem está presente.
    const inicio = hhmmParaMin(item.inicio_planejado);
    const fim = inicio + ctx.duracaoDoItem(item);
    if (dow === 6 && funcionario.entrada_sabado && funcionario.saida_sabado) {
      const ent = hhmmParaMin(funcionario.entrada_sabado);
      const sai = hhmmParaMin(funcionario.saida_sabado);
      if (inicio < ent || fim > sai) {
        descartar(item, "fora_do_horario_do_dia");
        continue;
      }
    }
    // Só contra o que a MÃO pôs no dia. Bloco que é da rota atual, ainda
    // planejado e no lugar onde ela o pôs não conta: rota contra rota continua
    // passando (rota que não cabe é o dado), e esse bloco pode estar sendo
    // alinhado agora mesmo para outro horário — contá-lo recusava o item novo
    // que entra no horário que ele deixa (auditoria, 21/10/2026).
    const ocupado = ctx.blocosDoDia.some(
      (b) =>
        b.funcionario_id === item.funcionario_id &&
        ocupaHorario(b) &&
        !daRotaNoLugar(b) &&
        hhmmParaMin(b.inicio_planejado) < fim &&
        inicio < hhmmParaMin(b.fim_planejado),
    );
    if (ocupado) {
      descartar(item, "horario_ocupado");
      continue;
    }
    materializar.push(item);
  }
  return { materializar, atualizar, descartados };
}

export interface BlocoMovido {
  item: ModeloRotinaItem;
  rotina: RotinaPlanejada;
  de: string;
  para: string;
}

export interface Divergencia {
  /** Itens da rota que faltam no dia montado à mão. */
  soNaRota: ModeloRotinaItem[];
  /** Blocos do dia que a rota não tem (acréscimo manual). */
  soNoDia: RotinaPlanejada[];
  /** Mesma pessoa e tarefa em outro horário: o supervisor moveu o bloco. */
  movidos: BlocoMovido[];
}

/**
 * Confronta a rota com o dia que existe de verdade.
 *
 * `movidos` é o achado que interessa: um par pessoa+tarefa presente nos dois
 * lados em horários diferentes é, ao mesmo tempo, a prova de que a rota está
 * desatualizada **e** o caso que a chave por horário duplicaria numa regeração.
 * Ele sai de `soNaRota`/`soNoDia` para não ser contado duas vezes.
 *
 * **Receba só os itens aplicáveis à data** — o que a rota criaria mais o que já
 * está no dia. Passar a rota inteira faz os descartes legítimos (tarefa de outro
 * dia da semana, folga, ausência) virarem "falta no dia", e o relatório acusa
 * divergência num dia perfeito.
 */
export function compararRotaComODia(
  itensDaRota: ModeloRotinaItem[],
  existentes: RotinaPlanejada[],
): Divergencia {
  const chavesDaRota = new Set(
    itensDaRota.map((i) => chaveMaterializacao(i.funcionario_id, i.tarefa_id, i.inicio_planejado)),
  );
  const chavesDoDia = new Set(
    existentes.map((r) => chaveMaterializacao(r.funcionario_id, r.tarefa_id, r.inicio_planejado)),
  );

  const soNaRota = itensDaRota.filter(
    (i) => !chavesDoDia.has(chaveMaterializacao(i.funcionario_id, i.tarefa_id, i.inicio_planejado)),
  );
  const soNoDia = existentes.filter(
    (r) => !chavesDaRota.has(chaveMaterializacao(r.funcionario_id, r.tarefa_id, r.inicio_planejado)),
  );

  const movidos: BlocoMovido[] = [];
  const usados = new Set<string>();
  const restoNaRota: ModeloRotinaItem[] = [];
  for (const item of soNaRota) {
    const par = soNoDia.find(
      (r) =>
        !usados.has(r.id) &&
        r.funcionario_id === item.funcionario_id &&
        r.tarefa_id === item.tarefa_id,
    );
    if (par) {
      usados.add(par.id);
      movidos.push({ item, rotina: par, de: item.inicio_planejado, para: par.inicio_planejado });
    } else {
      restoNaRota.push(item);
    }
  }
  return {
    soNaRota: restoNaRota,
    soNoDia: soNoDia.filter((r) => !usados.has(r.id)),
    movidos,
  };
}
