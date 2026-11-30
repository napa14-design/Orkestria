/**
 * Ordenar e filtrar as listas de cadastro (pedido da operação, 30/11/2026: "locais por ordem
 * alfabética, ou só os banheiros"). Puro: a tela passa como ler cada valor.
 */
export type ValorOrdem = string | number | boolean | null | undefined;

const vazio = (v: ValorOrdem) => v === null || v === undefined || v === "";

/** Ordem natural em pt-BR: "Sala 2" antes de "Sala 10", sem diferença de acento ou caixa; vazio no fim. */
export function compararValores(a: ValorOrdem, b: ValorOrdem): number {
  if (vazio(a) || vazio(b)) return vazio(a) === vazio(b) ? 0 : vazio(a) ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return a === b ? 0 : a ? -1 : 1;
  return String(a).localeCompare(String(b), "pt-BR", { numeric: true, sensitivity: "base" });
}

export interface Ordem<T> {
  valor: (item: T) => ValorOrdem;
  decrescente?: boolean;
}

/** Filtros (valor exato; "" = todos) e depois a ordem. Vazio fica no fim nos dois sentidos. */
export function filtrarEOrdenar<T>(
  itens: readonly T[],
  filtros: { valor: (item: T) => string; escolhido: string }[],
  ordem?: Ordem<T>,
): T[] {
  const ativos = filtros.filter((f) => f.escolhido !== "");
  const filtrados = ativos.length ? itens.filter((i) => ativos.every((f) => f.valor(i) === f.escolhido)) : [...itens];
  if (!ordem) return filtrados;
  const sinal = ordem.decrescente ? -1 : 1;
  return filtrados
    .map((item, i) => ({ item, i, v: ordem.valor(item) }))
    .sort((x, y) => {
      if (vazio(x.v) || vazio(y.v)) return compararValores(x.v, y.v) || x.i - y.i;
      return sinal * compararValores(x.v, y.v) || x.i - y.i;
    })
    .map((x) => x.item);
}

/** As opções de um filtro: os valores que existem na lista, em ordem, sem repetir nem vazio. */
export function opcoesDoFiltro<T>(itens: readonly T[], valor: (item: T) => string): string[] {
  return [...new Set(itens.map(valor).filter((v) => v !== ""))].sort((a, b) => compararValores(a, b));
}
