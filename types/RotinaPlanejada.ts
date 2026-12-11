import type { StatusRotina } from "./comum";

export interface RotinaPlanejada {
  id: string;
  /** Formato YYYY-MM-DD */
  data: string;
  funcionario_id: string;
  sede_id: string;
  tarefa_id: string;
  local_id: string;
  /** Formato HH:mm */
  inicio_planejado: string;
  /** Formato HH:mm */
  fim_planejado: string;
  /** Tempo previsto real da tarefa (usado nos cálculos de produtividade). */
  tempo_previsto_min: number;
  /** Tempo arredondado para blocos inteiros (usado apenas na agenda visual). */
  tempo_visual_min: number;
  blocos_ocupados: number;
  status: StatusRotina;
  observacao: string;
  supervisor_id: string;
  criado_em: string;
  atualizado_em: string;
  /**
   * Item da rota padrão que gerou este bloco (`modelos_rotina.id`). Ausente em
   * bloco criado à mão, importado ou gerado antes deste campo existir.
   *
   * É a **identidade da ocorrência**: mudar o horário na rota não muda o item,
   * então o "Gerar o dia" reconhece o bloco e o **atualiza** em vez de criar outro
   * ao lado. Antes, a identidade era funcionário+tarefa+início — e mover 08:00
   * para 09:00 produzia dois blocos.
   */
  origem_item_id?: string;
  /**
   * Início que a rota mandava quando este bloco foi materializado.
   *
   * Existe para distinguir **"a rota mudou"** de **"a coordenadora mudou à mão"**:
   * se `inicio_planejado` ainda é igual a este valor, ninguém tocou no bloco e a
   * geração pode alinhá-lo à rota; se difere, a mão humana venceu e a geração não
   * mexe.
   */
  origem_inicio?: string;
  /**
   * Dono original quando a tarefa foi marcada "Feita por <colega>" no lugar de
   * quem estava ausente (21/10/2026). Vazio = não houve cobertura. Com ele, o
   * supervisor não troca o registro para "não feita" — não dá para jogar uma
   * falha no colega que cobriu. Só se grava por `registrarFeitaPor`; o PUT da
   * agenda não edita este campo.
   */
  titular_id?: string;
  /**
   * O sistema passou esta tarefa crítica para outra pessoa sozinho, porque o dono
   * dela faltou (10/11/2026). JSON de `RemanejoAuto`: o que é preciso para avisar
   * e para desfazer. Vazio = não houve. Só o servidor grava.
   */
  remanejo_auto?: string;
  /**
   * "Assume a rota de" (11/12/2026): o bloco era da rota desta pessoa (ausente) e passou sozinho
   * para a cedida que a assumiu. Quem copia o dia (salvar como rota padrão, "Repetir o dia") copia
   * a ROTINA: o bloco volta para ela (`semCoberturas`). Não é o `titular_id` do "Feita por" — aqui o
   * supervisor marca feita ou não feita normalmente. Só o servidor grava.
   */
  assumida_de?: string;
}

/** O que fica guardado no bloco remanejado automaticamente (`remanejo_auto`). */
export interface RemanejoAuto {
  /** Quem faltou — de quem a tarefa saiu neste remanejo. */
  de: string;
  /** Por que saiu: ausente (padrão) ou emprestado(a) a outra unidade (23/11/2026). */
  motivo?: "emprestimo";
  /**
   * O `titular_id` de antes. Quem cobria também pode faltar: a tarefa remaneja de
   * novo, o dono original continua o titular, e o desfazer volta só um passo.
   */
  titular_antes?: string;
  /** A marca do remanejo anterior (JSON), quando este é o segundo. */
  anterior?: string;
  /** O início antes do remanejo (a troca pode levar a tarefa a outro horário). */
  inicio: string;
  /** O fim antes do remanejo, para o desfazer devolver igual. */
  fim?: string;
  /** O coordenador desfez o remanejo seguinte a este: o automático não o refaz. */
  desfeito_depois?: { desfeito_em: string; por: string };
  /** Observação do bloco antes do remanejo, para o desfazer devolver igual. */
  observacao: string;
  /** O que quem assumiu deixou de fazer: o bloco, o registro "remanejada" e o status de antes. */
  cedidas: { rotina_id: string; execucao_id: string; status: string; tarefa_nome: string }[];
  em: string;
}
