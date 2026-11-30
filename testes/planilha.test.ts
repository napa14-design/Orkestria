/** A planilha .xlsx das listas (30/11/2026): montada, gravada e lida de volta como o Excel leria. */
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { montarPlanilha, nomeDeArquivo, type Planilha } from "@/lib/planilha";

const P: Planilha = {
  aba: "Locais: teste/[x]",
  colunas: [
    { titulo: "Local", largura: 30 },
    { titulo: "Metragem (m²)", tipo: "decimal" },
    { titulo: "Andar" },
    { titulo: "Tempo (min)", tipo: "inteiro" },
    { titulo: "Dia", tipo: "data" },
  ],
  linhas: [
    ["Sala 1", 11.34, "0012", 30, "2026-11-30"],
    ["=HYPERLINK(\"http://x\")", null, "", undefined, "sem data"],
    ["+SOMA(1)", 0, "@x", 1500],
  ],
  sobre: [["Sede", "Eusébio"], ["Linhas", "3"]],
};

async function relida() {
  const buf = await montarPlanilha(ExcelJS, P).xlsx.writeBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as ArrayBuffer);
  return wb;
}

describe("montarPlanilha", () => {
  it("aba de dados: cabeçalho fixo e com filtro, número como número, vazio como vazio", async () => {
    const wb = await relida();
    const ws = wb.worksheets[0];
    expect(ws.name).toBe("Locais teste x"); // o Excel não aceita : / [ ] na aba
    expect(ws.getRow(1).values).toEqual([undefined, "Local", "Metragem (m²)", "Andar", "Tempo (min)", "Dia"]);
    expect(ws.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
    expect(ws.autoFilter).toBeTruthy();
    expect(ws.getColumn(1).width).toBe(30);
    expect(ws.rowCount).toBe(4);
    expect(ws.getCell("B2").value).toBe(11.34);
    expect(ws.getCell("B2").numFmt).toBe("#,##0.00");
    expect(ws.getCell("D4").value).toBe(1500);
    expect(ws.getCell("C2").value).toBe("0012"); // texto continua texto
    expect(ws.getCell("B3").value).toBeNull();
    expect(ws.getCell("B4").value).toBe(0);
    // Data do Excel, no mesmo dia em qualquer fuso; o que não é data continua texto.
    expect((ws.getCell("E2").value as Date).toISOString().slice(0, 10)).toBe("2026-11-30");
    expect(ws.getCell("E2").numFmt).toBe("dd/mm/yyyy");
    expect((ws.getCell("E2").value as Date).getUTCHours()).toBe(0); // dia exato, sem hora
    expect(ws.getCell("E3").value).toBe("sem data");
  });

  it("o que parece fórmula entra como texto, nunca como fórmula", async () => {
    const ws = (await relida()).worksheets[0];
    for (const ref of ["A3", "A4", "C4"]) {
      expect(ws.getCell(ref).type).toBe(ExcelJS.ValueType.String);
      expect(ws.getCell(ref).formula).toBeUndefined();
    }
    expect(ws.getCell("A3").value).toBe("=HYPERLINK(\"http://x\")");
  });

  it("aba Sobre com o filtro usado", async () => {
    const sobre = (await relida()).getWorksheet("Sobre")!;
    expect(sobre.getRow(1).values).toEqual([undefined, "Sede", "Eusébio"]);
    expect(sobre.getRow(2).values).toEqual([undefined, "Linhas", "3"]);
  });
});

describe("nomeDeArquivo", () => {
  it("sem acento, espaço nem barra", () => {
    expect(nomeDeArquivo("Locais-Eusébio-2026-11-30")).toBe("locais-eusebio-2026-11-30");
    expect(nomeDeArquivo("Pré Sul / Bloco ../A")).toBe("pre-sul-bloco-a");
    expect(nomeDeArquivo("///")).toBe("planilha");
  });
});
