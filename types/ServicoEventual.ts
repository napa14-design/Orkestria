import type { Auditoria, TipoEventual } from "./comum";

/**
 * Serviço eventual / eventualidade — o "segundo eixo" do Orkestria: trabalho
 * NÃO planejado, registrado a posteriori (não parte de uma rotina). Distingue-se
 * pelo `tipo`: trabalho avulso ("eventual") ou imprevisto que consumiu tempo
 * ("imprevisto"). Com pessoa, conta na ocupação dela (`eventuaisForaDasTarefas`).
 */
export interface ServicoEventual extends Auditoria {
  id: string;
  /** Sede onde ocorreu (obrigatório). */
  sede_id: string;
  /** Quem executou — opcional ("" quando não atribuído a uma pessoa). */
  funcionario_id: string;
  /** Local, quando aplicável — opcional (""). */
  local_id: string;
  /** Categoria de atividade, quando aplicável — opcional. */
  categoria_id?: string;
  /** Data da ocorrência (YYYY-MM-DD). */
  data: string;
  tipo: TipoEventual;
  /** O que foi feito / o que ocorreu. */
  descricao: string;
  /** Início/fim (HH:mm) — opcionais; quando há os dois, valem no cálculo, e não `tempo_min`. */
  inicio: string;
  fim: string;
  /** Duração real em minutos (tempo consumido). */
  tempo_min: number;
  observacao: string;
  /** Quem registrou (supervisor/admin). */
  supervisor_id: string;
  /**
   * Tipo do que a pessoa fez na atividade adicional (`lib/atividadeAdicional.ts`): obrigatório
   * ao lançar "Apoio a outro setor" (18/11/2026); ""/ausente = não classificado (legado).
   * Descreve a ocorrência — não entra em nenhuma conta de tempo.
   */
  exigencia?: string;
  /**
   * Empréstimo a outra unidade (23/11/2026): a pessoa sai da rota nesse horário. As tarefas
   * críticas dela que caem na janela passam sozinhas para outra pessoa (como na falta), a
   * Central propõe as demais, e nesse dia ela não recebe tarefa de ninguém. O horário conta
   * como apoio (a atividade adicional já soma). Só com "Apoio a outro setor" e com início e fim.
   */
  libera_rota?: boolean;
  /**
   * Cessão (09/12/2026): o empréstimo vai para esta sede do Orkestria, e a pessoa passa a
   * receber tarefas dela na janela. Quem opera a sede de destino pode pedir (sem aprovação) e
   * devolver; quem opera a de origem (`sede_id`) é avisado e pode tomar de volta. Vazio = o
   * empréstimo antigo, com o destino só no texto.
   */
  sede_destino_id?: string;
  /**
   * "Assume a rota de" (11/12/2026): na cessão, a pessoa da sede de DESTINO cuja rota a cedida
   * assume nos dias em que ela estiver ausente (férias, por exemplo). Os blocos dela que cabem na
   * janela passam sozinhos para a cedida — ao pedir e ao gerar o dia —, em vez de a coordenação
   * repassá-los um a um todo dia. Só quem opera o destino grava; não muda depois de gravado.
   */
  assume_rota_de?: string;
}
