/** Ordenar e filtrar as listas de cadastro (30/11/2026). */
import { describe, expect, it } from "vitest";
import { compararValores, filtrarEOrdenar, opcoesDoFiltro } from "@/lib/listaCrud";

type L = { nome: string; tipo: string; m2: number | null; ativo: boolean };
const L = (nome: string, tipo: string, m2: number | null, ativo = true): L => ({ nome, tipo, m2, ativo });
const LOCAIS = [
  L("Sala 10", "Sala", 40),
  L("banheiro feminino", "Banheiro", 3),
  L("Sala 2", "Sala", null),
  L("Área externa", "Área externa", 200, false),
  L("Banheiro Masculino", "Banheiro", 0),
  L("Sala 2", "Sala", 15), // repetido: mantém a ordem de chegada
];
const nomes = (xs: L[]) => xs.map((x) => `${x.nome}${x.m2 === 15 ? "*" : ""}`);

describe("compararValores", () => {
  it("ordem natural, sem acento nem caixa, número como número, vazio no fim", () => {
    expect(["Sala 10", "sala 2", "Área", "abc"].sort(compararValores)).toEqual(["abc", "Área", "sala 2", "Sala 10"]);
    expect([10, 2, null, 0].sort(compararValores)).toEqual([0, 2, 10, null]);
    expect([false, true].sort(compararValores)).toEqual([true, false]);
  });
});

describe("filtrarEOrdenar", () => {
  it("A→Z pelo nome; repetidos ficam na ordem em que vieram", () => {
    expect(nomes(filtrarEOrdenar(LOCAIS, [], { valor: (l) => l.nome }))).toEqual([
      "Área externa", "banheiro feminino", "Banheiro Masculino", "Sala 2", "Sala 2*", "Sala 10",
    ]);
  });

  it("Z→A; e sem metragem fica no fim nos dois sentidos", () => {
    expect(nomes(filtrarEOrdenar(LOCAIS, [], { valor: (l) => l.nome, decrescente: true }))[0]).toBe("Sala 10");
    const porM2 = (d: boolean) => filtrarEOrdenar(LOCAIS, [], { valor: (l) => l.m2, decrescente: d }).map((l) => l.m2);
    expect(porM2(false)).toEqual([0, 3, 15, 40, 200, null]);
    expect(porM2(true)).toEqual([200, 40, 15, 3, 0, null]);
  });

  it("só os banheiros; filtros somam; 'Todos' (vazio) não filtra", () => {
    const tipo = { valor: (l: L) => l.tipo, escolhido: "Banheiro" };
    expect(nomes(filtrarEOrdenar(LOCAIS, [tipo], { valor: (l) => l.nome }))).toEqual(["banheiro feminino", "Banheiro Masculino"]);
    const semM2 = { valor: (l: L) => (l.m2 ? "Com metragem" : "Sem metragem"), escolhido: "Sem metragem" };
    expect(nomes(filtrarEOrdenar(LOCAIS, [tipo, semM2]))).toEqual(["Banheiro Masculino"]);
    expect(filtrarEOrdenar(LOCAIS, [{ ...tipo, escolhido: "" }])).toHaveLength(6);
  });

  it("sem ordem, a lista volta como veio (e é outra lista, não a mesma)", () => {
    const r = filtrarEOrdenar(LOCAIS, []);
    expect(r).toEqual(LOCAIS);
    expect(r).not.toBe(LOCAIS);
  });
});

describe("opcoesDoFiltro", () => {
  it("valores que existem, em ordem, sem repetir nem vazio", () => {
    expect(opcoesDoFiltro([...LOCAIS, L("x", "", 1)], (l) => l.tipo)).toEqual(["Área externa", "Banheiro", "Sala"]);
  });
});
