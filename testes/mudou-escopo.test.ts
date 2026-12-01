/**
 * `/api/rotinas/mudou` responde só no escopo de quem pergunta (revisão de segurança, 01/12/2026): pedir a
 * sede alheia cai na própria, sem nenhum sinal sobre a outra. Blocos só em sB e sC; sA vazia.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const DIA = "2026-12-01";
const sessaoAtual: { valor: unknown } = { valor: null };
vi.mock("@/lib/session", () => ({ obterSessao: async () => sessaoAtual.valor, gravarSessao: async () => {} }));

const bloco = { data: DIA, funcionario_id: "f", tarefa_id: "t", local_id: "l", inicio_planejado: "07:00", fim_planejado: "07:30", tempo_previsto_min: 30, tempo_visual_min: 30, blocos_ocupados: 1, status: "planejada", observacao: "", supervisor_id: "", criado_em: "", atualizado_em: "" };
const s = (perfil: string, sede_id: string, sedes?: string[]) => ({ id: "u", nome: "U", email: "u@x.com", perfil, sede_id, ...(sedes ? { sedes } : {}) });

async function perguntar(sessao: unknown, sede: string) {
  sessaoAtual.valor = sessao;
  const { GET } = await import("@/app/api/rotinas/mudou/route");
  const q = new URLSearchParams({ sede, data: DIA, desde: "2000-01-01T00:00:00Z", nr: "0", ne: "0" });
  return (await (await GET(new Request(`http://x/api/rotinas/mudou?${q}`))).json()) as { mudou: boolean };
}

describe("escopo de /api/rotinas/mudou", () => {
  beforeEach(async () => {
    const { reiniciarBanco } = await import("@/lib/memoryStore");
    const { getDataSource } = await import("@/lib/datasource");
    reiniciarBanco();
    const d = await getDataSource();
    for (const r of await d.listar("rotinas_planejadas")) await d.excluir("rotinas_planejadas", r.id);
    for (const r of await d.listar("execucoes_realizadas")) await d.excluir("execucoes_realizadas", r.id);
    await d.criar("rotinas_planejadas", { ...bloco, id: "x1", sede_id: "sB" } as never);
    await d.criar("rotinas_planejadas", { ...bloco, id: "x2", sede_id: "sC" } as never);
  });

  it("coordenador, supervisor, cookie antigo e perfil desconhecido de sA pedindo sB: a resposta é sobre sA (vazia)", async () => {
    for (const sessao of [s("coordenador", "sA", ["sA"]), s("supervisor", "sA", ["sA"]), s("supervisor", "sA"), s("desconhecido", "sA", ["sA"])])
      expect([sessao, (await perguntar(sessao, "sB")).mudou]).toEqual([sessao, false]);
  });

  it("controles: sede extra do coordenador, visualizador e administrador veem a atividade", async () => {
    expect((await perguntar(s("coordenador", "sA", ["sA", "sC"]), "sC")).mudou).toBe(true);
    expect((await perguntar(s("visualizador", "geral"), "sB")).mudou).toBe(true);
    expect((await perguntar(s("administrador", "geral"), "sB")).mudou).toBe(true);
  });

  it("'geral' e sem sede: não lê nada e só manda reler", async () => {
    const { getDataSource } = await import("@/lib/datasource");
    const espia = vi.spyOn(await getDataSource(), "contar");
    expect((await perguntar(s("supervisor", "geral", []), "sB")).mudou).toBe(true);
    expect((await perguntar(s("administrador", "geral"), "")).mudou).toBe(true);
    expect((await perguntar(s("administrador", "geral"), "geral")).mudou).toBe(true);
    expect(espia).not.toHaveBeenCalled();
    espia.mockRestore();
  });
});
