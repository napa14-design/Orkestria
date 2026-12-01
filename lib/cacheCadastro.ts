/**
 * Cadastro da sede (tarefas, locais, funcionários, parâmetros…) guardado no navegador por 15 minutos
 * (01/12/2026). Medido em produção: abrir a Agenda relia as 572 tarefas e os 126 locais do DT2 a cada
 * tela, e era a maior parte da leitura — o dia em si custa menos que o cadastro. O cadastro quase não muda
 * no dia: dentro da validade, trocar de tela não busca de novo.
 *
 * Quem salva alguma coisa invalida na hora o cadastro daquele assunto (`invalidarDepoisDeSalvar`, chamado
 * pelo `clientApi`); o que outra pessoa mudou aparece em até 15 minutos ou ao recarregar a página.
 * O que muda o dia (rotinas, execuções, ausências, eventuais) fica de fora: esse segue sempre fresco.
 */

/** Assuntos de cadastro: a chave começa por `/api/<assunto>` ou `<assunto>-das-sedes:` (useDasSedes). */
const ASSUNTOS = [
  "tarefas", "locais", "funcionarios", "sedes", "feriados", "periodos-letivos", "qualificacoes",
  "tempos-personalizados", "empresas", "parametros",
] as const;

export const VALIDADE_MS = 15 * 60 * 1000;

/** O assunto de uma chave do SWR, se ela é de cadastro. */
export function assuntoDaChave(chave: unknown): string | null {
  if (typeof chave !== "string") return null;
  const m = chave.match(/^\/api\/([a-z-]+)(?:\?|$)/) ?? chave.match(/^([a-z-]+)-das-sedes:/);
  return m && (ASSUNTOS as readonly string[]).includes(m[1]) ? m[1] : null;
}

/**
 * Rotas que gravam num cadastro de OUTRO assunto (levantado nos serviços em 01/12/2026): recalibrar uma
 * categoria muda o tempo das tarefas; vincular ao Quadro grava matrícula e empresa no funcionário.
 * ⚠️ Serviço novo que grave em tarefas/locais/funcionários… a partir de outra rota entra aqui.
 */
const GRAVA_EM_OUTRO: Record<string, string[]> = { categorias: ["tarefas"], "quadro-infra": ["funcionarios"] };

/**
 * O que uma escrita em `url` invalida. A importação de rota cria locais, tarefas e funcionários: invalida
 * todo o cadastro. As demais, o próprio assunto ("/api/funcionarios/x/transferir" → funcionarios).
 */
export function assuntosInvalidados(url: string): string[] | "todos" {
  const m = url.match(/^\/api\/([a-z-]+)/);
  if (!m) return [];
  if (m[1] === "importar" || m[1] === "migrar-firebase" || m[1] === "setup") return "todos";
  return [...((ASSUNTOS as readonly string[]).includes(m[1]) ? [m[1]] : []), ...(GRAVA_EM_OUTRO[m[1]] ?? [])];
}

/** Quando cada chave foi buscada (na aba); some com o recarregar da página. */
const buscadoEm = new Map<string, number>();

export function marcarBuscado(chave: string, agora = Date.now()): void {
  buscadoEm.set(chave, agora);
}

export function estaFresco(chave: string, agora = Date.now()): boolean {
  const t = buscadoEm.get(chave);
  return t !== undefined && agora - t < VALIDADE_MS;
}

/** Esquece a validade das chaves do assunto: a próxima tela que montar busca de novo. */
export function esquecer(assuntos: string[] | "todos"): (chave: unknown) => boolean {
  const casa = (chave: unknown) => {
    const a = assuntoDaChave(chave);
    return a !== null && (assuntos === "todos" || assuntos.includes(a));
  };
  for (const k of [...buscadoEm.keys()]) if (casa(k)) buscadoEm.delete(k);
  return casa;
}

/**
 * Depois de uma escrita bem-sucedida: o cadastro afetado deixa de valer, e a próxima tela que montar busca
 * de novo. Não rebusca o que está aberto: cada tela já atualiza a própria lista depois de salvar, e rebuscar
 * aqui fazia, por exemplo, cada clique em "◻ pesada" reler as 572 tarefas do DT2 (auditoria, 01/12/2026).
 */
export function invalidarDepoisDeSalvar(url: string): void {
  const assuntos = assuntosInvalidados(url);
  if (assuntos !== "todos" && assuntos.length === 0) return;
  esquecer(assuntos);
}
