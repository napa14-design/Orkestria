/**
 * Schema lógico das tabelas — única fonte de verdade sobre nomes de abas/
 * coleções, colunas e tipos. Usado pelo datasource do Google Sheets
 * (serialização), pelo endpoint de setup (criação dos cabeçalhos) e pela
 * migração para o Firestore (nomes das coleções).
 */
import type {
  TipoLocalCatalogo,
  Ausencia,
  Categoria,
  ExecucaoRealizada,
  Funcionario,
  Local,
  ModeloRotinaItem,
  Parametro,
  Feriado,
  PeriodoLetivo,
  QualificacaoFuncionario,
  RegistroHistorico,
  CacheResumo,
  UsoTela,
  Empresa,
  EventoQuadro,
  Requisito,
  RotinaPlanejada,
  Sede,
  ServicoEventual,
  Tarefa,
  TempoPersonalizado,
  Usuario,
} from "@/types";

export interface MapaTabelas {
  usuarios: Usuario;
  funcionarios: Funcionario;
  sedes: Sede;
  locais: Local;
  tipos_local: TipoLocalCatalogo;
  categorias: Categoria;
  requisitos: Requisito;
  tarefas: Tarefa;
  rotinas_planejadas: RotinaPlanejada;
  execucoes_realizadas: ExecucaoRealizada;
  servicos_eventuais: ServicoEventual;
  tempos_personalizados: TempoPersonalizado;
  qualificacoes_funcionario: QualificacaoFuncionario;
  parametros: Parametro;
  modelos_rotina: ModeloRotinaItem;
  ausencias: Ausencia;
  periodos_letivos: PeriodoLetivo;
  feriados: Feriado;
  historico: RegistroHistorico;
  cache_resumo: CacheResumo;
  uso_telas: UsoTela;
  empresas: Empresa;
  eventos_quadro: EventoQuadro;
}

export type NomeTabela = keyof MapaTabelas;

type TipoColuna = "string" | "number" | "boolean";

export interface DefColuna {
  key: string;
  tipo: TipoColuna;
}

const col = (key: string, tipo: TipoColuna = "string"): DefColuna => ({ key, tipo });

const AUDITORIA: DefColuna[] = [
  col("criado_por"),
  col("criado_em"),
  col("atualizado_por"),
  col("atualizado_em"),
];

export const SCHEMA: Record<NomeTabela, DefColuna[]> = {
  usuarios: [
    col("id"),
    col("nome"),
    col("email"),
    col("perfil"),
    col("sede_id"),
    col("senha_hash"),
    col("ativo", "boolean"),
    col("criado_em"),
    col("atualizado_em"),
    // Colunas novas vão SEMPRE no fim: o Sheets grava por posição, então
    // inserir no meio desloca os dados das linhas já existentes.
    col("sedes_extra"),
    col("convite_hash"),
    col("convite_expira_em"),
    col("tutorial_concluido"),
    col("tutorial_estado"),
    col("versao_sessao", "number"),
    col("criado_por_id"),
  ],
  funcionarios: [
    col("id"),
    col("nome"),
    col("genero"),
    col("sede_id"),
    col("turno"),
    col("entrada"),
    col("saida"),
    col("intervalo_min", "number"),
    col("intervalo_inicio"),
    col("intervalo_fim"),
    col("intervalos"),
    col("escala"),
    col("entrada_sabado"),
    col("saida_sabado"),
    col("cargo"),
    col("ativo", "boolean"),
    col("observacoes"),
    ...AUDITORIA,
    // Campos novos no FIM (o Sheets grava por posição — ver nota acima).
    col("matricula"),
    col("desligado_em"),
    col("motivo_desligamento"),
    col("vaga_sgcp"),
    col("substituido_por"),
    col("posto_extinto", "boolean"),
    col("empresa"),
    col("intervalos_sabado"),
    col("transferido_para"),
    col("transferido_de"),
    col("transferido_setor"),
    col("nome_completo"),
    col("data_admissao"),
    col("identidade_alterada_em"),
    col("deixou_asg_em"),
  ],
  sedes: [
    col("id"),
    col("nome_sede"),
    col("codigo"),
    col("cidade"),
    col("endereco"),
    col("tipo_sede"),
    col("grupo"),
    col("ativo", "boolean"),
    ...AUDITORIA,
  ],
  locais: [
    col("id"),
    col("sede_id"),
    col("andar"),
    col("nome_local"),
    col("tipo_local"),
    col("metragem", "number"),
    col("fator_intensidade", "number"),
    col("ativo", "boolean"),
    col("observacoes"),
    ...AUDITORIA,
  ],
  tipos_local: [
    col("id"),
    col("nome"),
    col("fator_intensidade", "number"),
    col("descricao"),
    col("ativo", "boolean"),
    ...AUDITORIA,
    // Colunas novas vão SEMPRE no fim: o Sheets grava por posição.
    col("epis_padrao"),
  ],
  categorias: [
    col("id"),
    col("nome"),
    col("descricao"),
    col("cor"),
    col("fator_intensidade", "number"),
    col("ativo", "boolean"),
    ...AUDITORIA,
  ],
  requisitos: [
    col("id"),
    col("nome"),
    col("tipo"),
    col("descricao"),
    col("ativo", "boolean"),
    ...AUDITORIA,
  ],
  tarefas: [
    col("id"),
    col("nome_tarefa"),
    col("tipo_tarefa"),
    col("categoria_id"),
    col("local_id"),
    col("sede_id"),
    col("regra_calculo"),
    col("tipo_servico"),
    col("tempo_base_min", "number"),
    col("quantidade", "number"),
    col("frequencia"),
    col("prioridade"),
    col("restricao_genero"),
    col("tempo_referencia", "boolean"),
    col("presenca", "boolean"),
    col("critica", "boolean"),
    col("requisitos"),
    col("janela_inicio"),
    col("janela_fim"),
    col("dias_semana"),
    col("depende_calendario", "boolean"),
    col("ativo", "boolean"),
    col("observacoes"),
    ...AUDITORIA,
    // Campo novo no FIM (o Sheets grava por posição — ver nota acima).
    col("espera", "boolean"),
    col("critica_dias"),
    col("qualquer_horario", "boolean"),
  ],
  rotinas_planejadas: [
    col("id"),
    col("data"),
    col("funcionario_id"),
    col("sede_id"),
    col("tarefa_id"),
    col("local_id"),
    col("inicio_planejado"),
    col("fim_planejado"),
    col("tempo_previsto_min", "number"),
    col("tempo_visual_min", "number"),
    col("blocos_ocupados", "number"),
    col("status"),
    col("observacao"),
    col("supervisor_id"),
    col("criado_em"),
    col("atualizado_em"),
    // Campos novos no FIM (o Sheets grava por posição — ver nota acima).
    col("origem_item_id"),
    col("origem_inicio"),
    col("titular_id"),
    col("remanejo_auto"),
    col("assumida_de"),
  ],
  execucoes_realizadas: [
    col("id"),
    col("rotina_id"),
    col("data_execucao"),
    col("status_realizado"),
    col("inicio_real"),
    col("fim_real"),
    col("tempo_real_min", "number"),
    col("justificativa"),
    col("epis_confirmados"),
    col("observacao"),
    col("supervisor_id"),
    col("criado_em"),
    col("atualizado_em"),
    // Ver nota em qualificacoes_funcionario: campo novo sempre no FIM.
    col("sede_id"),
  ],
  servicos_eventuais: [
    col("id"),
    col("sede_id"),
    col("funcionario_id"),
    col("local_id"),
    col("categoria_id"),
    col("data"),
    col("tipo"),
    col("descricao"),
    col("inicio"),
    col("fim"),
    col("tempo_min", "number"),
    col("observacao"),
    col("supervisor_id"),
    ...AUDITORIA,
    // Campo novo no FIM (o Sheets grava por posição).
    col("exigencia"),
    col("libera_rota", "boolean"),
    col("sede_destino_id"),
    col("assume_rota_de"),
  ],
  tempos_personalizados: [
    col("id"),
    col("funcionario_id"),
    col("tarefa_id"),
    col("sede_id"),
    col("tempo_min", "number"),
    col("observacao"),
    ...AUDITORIA,
  ],
  qualificacoes_funcionario: [
    col("id"),
    col("funcionario_id"),
    col("requisito_id"),
    col("sede_id"),
    col("validade"),
    col("observacao"),
    ...AUDITORIA,
    // Campo novo vai no FIM: o Sheets grava por POSIÇÃO, então inserir no meio
    // deslocaria as colunas das planilhas já preenchidas.
    col("nivel"),
  ],
  parametros: [
    col("id"),
    col("chave"),
    col("valor"),
    col("tipo"),
    col("descricao"),
    col("sede_id"),
    col("editavel_por_supervisor", "boolean"),
    col("ativo", "boolean"),
    ...AUDITORIA,
  ],
  modelos_rotina: [
    col("id"),
    col("nome_modelo"),
    col("sede_id"),
    col("funcionario_id"),
    col("tarefa_id"),
    col("local_id"),
    col("inicio_planejado"),
    col("duracao_min", "number"),
    col("padrao", "boolean"),
    col("criado_por"),
    col("criado_em"),
    // Campos novos no FIM (o Sheets grava por posição — ver nota acima).
    col("evento", "boolean"),
    col("dias_semana"),
    col("substitui", "boolean"),
  ],
  ausencias: [
    col("id"),
    col("funcionario_id"),
    col("sede_id"),
    col("tipo"),
    col("data_inicio"),
    col("data_fim"),
    col("observacao"),
    ...AUDITORIA,
  ],
  periodos_letivos: [
    col("id"),
    col("sede_id"),
    col("nome"),
    col("data_inicio"),
    col("data_fim"),
    col("dias_semana"),
    col("ativo", "boolean"),
    ...AUDITORIA,
  ],
  feriados: [
    col("id"),
    // Vazio = todas as sedes.
    col("sede_id"),
    col("nome"),
    col("data_inicio"),
    col("data_fim"),
    col("ativo", "boolean"),
    ...AUDITORIA,
  ],
  historico: [
    col("id"),
    col("tabela"),
    col("registro_id"),
    col("acao"),
    col("resumo"),
    col("usuario"),
    col("criado_em"),
  ],
  cache_resumo: [col("id"), col("corpo"), col("expira_em"), col("criado_em")],
  uso_telas: [col("id"), col("dia"), col("perfil"), col("sede_id"), col("tela")],
  empresas: [col("id"), col("nome"), col("ativo", "boolean"), ...AUDITORIA],
  // camelCase de propósito: é o formato do contrato com o Chromos (ver types/EventoQuadro.ts).
  eventos_quadro: [
    col("id"),
    col("tipo"),
    col("dataEfetiva"),
    col("registradoEm"),
    col("matricula"),
    col("empresa"),
    col("nome"),
    col("admissao"),
    col("funcao"),
    col("identidadeAlteradaEm"),
    col("sedeDe"),
    col("sedePara"),
    col("motivo"),
    col("autor"),
    col("funcionarioId"),
  ],
};

/**
 * Tabelas SÓ DE INCLUSÃO: atualizar ou excluir lança erro, e criar com id que já existe
 * também (seria sobrescrever). A trava vale para todo banco porque mora no decorator
 * (`lib/historico.ts`); o Firestore e o banco de memória ainda recusam o id repetido
 * DENTRO do lote (`create` em vez de `set`), o que fecha a corrida de dois cliques.
 */
export const TABELAS_SO_DE_INCLUSAO: ReadonlySet<NomeTabela> = new Set<NomeTabela>(["eventos_quadro"]);

/** Converte uma linha crua do Sheets (strings) no objeto tipado da tabela. */
export function linhaParaObjeto<K extends NomeTabela>(
  tabela: K,
  cabecalho: string[],
  linha: string[],
): MapaTabelas[K] {
  const defs = new Map(SCHEMA[tabela].map((c) => [c.key, c]));
  const obj: Record<string, unknown> = {};
  cabecalho.forEach((nomeColuna, i) => {
    const def = defs.get(nomeColuna);
    if (!def) return;
    const bruto = linha[i] ?? "";
    if (def.tipo === "number") obj[nomeColuna] = bruto === "" ? 0 : Number(bruto);
    else if (def.tipo === "boolean")
      obj[nomeColuna] = String(bruto).toLowerCase() === "true";
    else obj[nomeColuna] = String(bruto);
  });
  // Garante todas as colunas mesmo se a planilha estiver com cabeçalho parcial.
  for (const def of SCHEMA[tabela]) {
    if (!(def.key in obj))
      obj[def.key] = def.tipo === "number" ? 0 : def.tipo === "boolean" ? false : "";
  }
  return obj as unknown as MapaTabelas[K];
}

/** Converte o objeto tipado em linha de células na ordem do schema. */
export function objetoParaLinha<K extends NomeTabela>(
  tabela: K,
  obj: MapaTabelas[K],
): string[] {
  return SCHEMA[tabela].map((def) => {
    const v = (obj as unknown as Record<string, unknown>)[def.key];
    if (v === undefined || v === null) return "";
    if (def.tipo === "boolean") return v ? "TRUE" : "FALSE";
    return String(v);
  });
}

export function cabecalho(tabela: NomeTabela): string[] {
  return SCHEMA[tabela].map((c) => c.key);
}
