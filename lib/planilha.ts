/**
 * Planilha .xlsx de uma lista da tela (30/11/2026: "baixar os locais cadastrados", e o mesmo onde
 * couber). Exporta só o que a pessoa já vê — a mesma sede, busca e filtro —, então não abre dado novo.
 *
 * Primeira aba: os dados, com cabeçalho fixo, filtro e número como número (soma e ordena no Excel).
 * Segunda aba, "Sobre": quando foi gerada e com que filtro. Texto que começa com "=" entra como texto:
 * só vira fórmula célula gravada como `{ formula }`, e aqui nenhuma é.
 */
import type ExcelJS from "exceljs";

export type TipoColuna = "texto" | "inteiro" | "decimal" | "data";

export interface ColunaPlanilha<T> {
  titulo: string;
  valor: (item: T) => string | number | null | undefined;
  /** Largura em caracteres. Sem ela, a do título (mínimo 10). */
  largura?: number;
  tipo?: TipoColuna;
}

export interface Planilha {
  /** Nome da aba de dados (o Excel limita a 31 caracteres). */
  aba: string;
  colunas: { titulo: string; largura?: number; tipo?: TipoColuna }[];
  linhas: (string | number | null | undefined)[][];
  /** Pares rótulo/valor da aba "Sobre". */
  sobre: [string, string][];
}

const FORMATO: Record<TipoColuna, string | undefined> = { texto: "@", inteiro: "#,##0", decimal: "#,##0.00", data: "dd/mm/yyyy" };

/** Monta o arquivo sem baixar: a mesma função serve ao navegador e ao teste. */
export function montarPlanilha(Excel: typeof ExcelJS, p: Planilha): ExcelJS.Workbook {
  const wb = new Excel.Workbook();
  wb.creator = "Orkestria";
  wb.created = new Date();
  const ws = wb.addWorksheet(p.aba.replace(/[\\/?*[\]:]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Dados", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  ws.columns = p.colunas.map((c, i) => ({
    header: c.titulo,
    key: `c${i}`,
    width: c.largura ?? Math.max(10, c.titulo.length + 2),
    style: FORMATO[c.tipo ?? "texto"] && c.tipo !== "texto" ? { numFmt: FORMATO[c.tipo ?? "texto"] } : {},
  }));
  const cab = ws.getRow(1);
  cab.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cab.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF223127" } };
  cab.alignment = { vertical: "middle" };
  cab.height = 22;
  for (const linha of p.linhas)
    ws.addRow(
      p.colunas.map((c, i) => {
        const v = linha[i];
        if (v === null || v === undefined || v === "") return null;
        // "AAAA-MM-DD" vira data do Excel (ordena e filtra por mês). O exceljs conta em UTC: meia-noite UTC
        // é o dia exato, sem fração de hora que atrapalharia o filtro "igual a".
        if (c.tipo === "data") return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : String(v);
        // Número só em coluna numérica; em coluna de texto, "0012" continua "0012".
        return c.tipo && c.tipo !== "texto" && typeof v === "number" && Number.isFinite(v) ? v : String(v);
      }),
    );
  if (p.colunas.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: p.colunas.length } };

  const sobre = wb.addWorksheet("Sobre");
  sobre.columns = [{ width: 22 }, { width: 60 }];
  for (const [rotulo, valor] of p.sobre) sobre.addRow([rotulo, valor]).getCell(1).font = { bold: true };
  return wb;
}

/** Monta e baixa. O exceljs (~1 MB) só carrega no clique. */
export async function baixarPlanilha(arquivo: string, p: Planilha): Promise<void> {
  const Excel = (await import("exceljs")).default;
  const buf = await montarPlanilha(Excel, p).xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${nomeDeArquivo(arquivo)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** "Locais — Eusébio" → "locais-eusebio". */
export function nomeDeArquivo(s: string): string {
  return (
    s
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "planilha"
  );
}
