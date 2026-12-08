/**
 * `diaDeVolta`: a Agenda mostra "Férias · volta dd/mm" ao lado de quem está ausente (pedido da
 * coordenação, 08/12/2026). A volta é o primeiro dia de TRABALHO depois do fim: pula a folga da
 * escala e o feriado da sede, senão a coordenação se programaria para um sábado ou feriado.
 */
import { describe, expect, it } from "vitest";
import { diaDeVolta } from "@/lib/calculations";
import type { Feriado } from "@/types";
import { funcionario } from "./fixtures";

const feriado = (data: string, sede_id = ""): Feriado => ({ id: "f" + data, nome: "Feriado", data_inicio: data, data_fim: data, sede_id, ativo: true }) as Feriado;

describe("diaDeVolta", () => {
  it("fim no meio da semana: volta no dia seguinte", () => {
    expect(diaDeVolta(funcionario({ escala: "seg_sex" }), "2026-12-09")).toBe("2026-12-10");
  });

  it("fim na sexta, escala seg–sex: volta na segunda", () => {
    expect(diaDeVolta(funcionario({ escala: "seg_sex" }), "2026-12-11")).toBe("2026-12-14");
  });

  it("fim na sexta, escala seg–sáb: volta no sábado", () => {
    expect(diaDeVolta(funcionario({ escala: "seg_sab" }), "2026-12-11")).toBe("2026-12-12");
  });

  it("feriado da sede no dia da volta: pula", () => {
    const f = funcionario({ escala: "seg_sex", sede_id: "s1" });
    expect(diaDeVolta(f, "2026-12-11", [feriado("2026-12-14", "s1")])).toBe("2026-12-15");
    // Feriado de todas as sedes (sede_id vazio) também.
    expect(diaDeVolta(f, "2026-12-11", [feriado("2026-12-14")])).toBe("2026-12-15");
  });

  it("feriado de OUTRA sede não pula", () => {
    const f = funcionario({ escala: "seg_sex", sede_id: "s1" });
    expect(diaDeVolta(f, "2026-12-11", [feriado("2026-12-14", "s2")])).toBe("2026-12-14");
  });

  it("feriado inativo não pula", () => {
    const f = funcionario({ escala: "seg_sex", sede_id: "s1" });
    expect(diaDeVolta(f, "2026-12-11", [{ ...feriado("2026-12-14", "s1"), ativo: false }])).toBe("2026-12-14");
  });
});
