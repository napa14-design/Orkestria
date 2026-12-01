/**
 * Contador de leituras do Firestore por AÇÃO do usuário (01/12/2026). A conta do Google só diz o total do
 * dia; para saber o que pesa, cada leitura é anotada com a tela de onde veio o pedido, o método e a rota
 * ("rotinas · GET /api/tarefas" = a Agenda abrindo e buscando as tarefas), e cada pedido é contado uma
 * vez — leituras ÷ pedidos = custo de uma ação. O middleware põe a tela, o método, a rota e um id do pedido
 * nos cabeçalhos (`x-tela`, `x-metodo`, `x-rota`, `x-req`).
 *
 * A soma vai para `medicao_leituras/<dia>` no máximo uma vez por minuto por instância, com incremento —
 * duas instâncias não se atropelam. Aproximado de propósito: o que uma instância somou e não descarregou
 * antes de ser desligada se perde. Sem pessoa nem sede.
 */

/**
 * Os nomes fixos que aparecem nos caminhos de `app/api` (levantado em 01/12/2026). Lista POSITIVA: qualquer
 * outro segmento vira ":id" — adivinhar o que é id deixaria passar um e-mail ou nome num caminho futuro
 * (revisão de segurança). Rota nova com nome fixo novo cai em ":id" até entrar aqui; só a métrica perde.
 */
const SEGMENTOS = new Set(
  ("api agendado analisar aplicar ausencias auth categorias central-dia chromos codigo confirmar-dia conforme desfazer " +
    "desfazer-remanejo desligar divergencias duplicar mudou empresas eventos-quadro execucoes feita-por feriados fichas " +
    "funcionarios gerar google historico importar limpar locais login logout lote migrar-firebase modelo modelos padrao " +
    "parametros pdf pendentes periodos-letivos primeiro-acesso quadro-infra qualificacoes recalibrar remanejos renovar " +
    "requisitos resolver resumo resumo-diario rotinas sedes senha servicos-eventuais setup sombra tarefas " +
    "tempos-personalizados tipos-local transferir trocar tutorial ultimo-dia uso-telas usuarios vaga versao vincular").split(" "),
);

/** Só o desenho da rota: "/api/funcionarios/9a1b…/transferir" → "/api/funcionarios/:id/transferir". */
export function rotaNormalizada(caminho: string | null | undefined): string {
  if (!caminho) return "fora-de-requisicao";
  const semQuery = caminho.split("?")[0];
  if (!semQuery.startsWith("/api/")) return "outra";
  return semQuery
    .split("/")
    .slice(0, 6)
    .map((s, i) => (i === 0 || SEGMENTOS.has(s) ? s : ":id"))
    .join("/");
}

const METODOS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

/**
 * As telas do sistema (pastas de `app/(app)` e o login). Lista fechada: o Referer vem do cliente, e texto
 * livre ali viraria chave nova no documento do dia — e podia carregar o que quisessem (auditoria, 01/12/2026).
 */
const TELAS = new Set([
  "inicio", "login", "acompanhamento", "ausencias", "capacitacoes", "categorias", "conferir", "conta", "da-ata",
  "dashboard", "empresas", "eventuais", "feriados", "funcionarios", "historico", "importar", "locais", "panorama",
  "parametros", "periodos-letivos", "produtividade", "qualificacoes", "relatorios", "remanejo", "requisitos",
  "rotinas", "sedes", "tarefas", "tempos", "tipos-local", "usuarios",
]);

/** A tela do pedido, pelo `Referer` ("http://x/rotinas?sede=y" → "rotinas"); de fora (Chromos, cron) = "externo". */
export function telaDoReferer(referer: string | null | undefined, origem: string): string {
  if (!referer) return "externo";
  try {
    const u = new URL(referer);
    if (u.origin !== origem) return "externo";
    const primeira = u.pathname.split("/")[1] || "inicio";
    return TELAS.has(primeira) ? primeira : "outra";
  } catch {
    return "externo";
  }
}

/** Teto de ações distintas por instância e por descarga: caminho forjado não incha o documento do dia. */
export const MAX_ACOES = 300;

/** Chave de mapa aceita pelo Firestore em qualquer caso: só letra, número, "_" e "-". */
export const chaveDeCampo = (s: string) => s.replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "raiz";

/**
 * A ação: "tela__METODO__rota". Confere cada parte aqui, e não só no middleware: num caminho que o matcher
 * pula (ex.: terminado em ".png") os cabeçalhos chegam como o cliente mandou (revisão de segurança, 01/12/2026).
 */
export function chaveDaAcao(tela: string, metodo: string, rota: string): string {
  const t = TELAS.has(tela) || tela === "externo" || tela === "fora-de-requisicao" ? tela : "outra";
  const m = METODOS.has(metodo) ? metodo : "-";
  const r = rota === "fora-de-requisicao" || rota === "-" ? rota : rotaNormalizada(rota);
  return [t, m, r].map(chaveDeCampo).join("__");
}

export type Gravador = (
  dia: string,
  acoes: Record<string, { leituras: number; pedidos: number }>,
  tabelas: Record<string, number>,
) => Promise<void>;

export class Medidor {
  private acoes = new Map<string, { leituras: number; pedidos: number }>();
  private tabelas = new Map<string, number>();
  private pedidosVistos = new Set<string>();
  private ultimo: number;
  private descarregando = false;

  constructor(
    private gravar: Gravador,
    private agora: () => number = () => Date.now(),
    private intervaloMs = 60_000,
    private dia: () => string = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10),
  ) {
    this.ultimo = agora();
  }

  /** `pedido`: id do pedido HTTP; a primeira leitura de cada pedido conta o pedido. */
  contar(acao: string, tabela: string, n: number, pedido?: string): void {
    if (!(n > 0)) return;
    if (!this.acoes.has(acao) && this.acoes.size >= MAX_ACOES) acao = "outras";
    const a = this.acoes.get(acao) ?? { leituras: 0, pedidos: 0 };
    a.leituras += n;
    if (pedido && !this.pedidosVistos.has(pedido)) {
      if (this.pedidosVistos.size > 5000) this.pedidosVistos.clear();
      this.pedidosVistos.add(pedido);
      a.pedidos += 1;
    }
    this.acoes.set(acao, a);
    const t = chaveDeCampo(tabela);
    this.tabelas.set(t, (this.tabelas.get(t) ?? 0) + n);
  }

  /** Descarrega se já passou o intervalo. Nunca lança: medir não pode derrubar a tela. */
  async talvezDescarregar(): Promise<void> {
    if (this.descarregando || this.agora() - this.ultimo < this.intervaloMs || this.acoes.size === 0) return;
    this.descarregando = true;
    const acoes = Object.fromEntries(this.acoes);
    const tabelas = Object.fromEntries(this.tabelas);
    this.acoes.clear();
    this.tabelas.clear();
    this.ultimo = this.agora();
    try {
      await this.gravar(this.dia(), acoes, tabelas);
    } catch (e) {
      console.warn("[medidor] não gravou a contagem de leituras", e);
    } finally {
      this.descarregando = false;
    }
  }
}
