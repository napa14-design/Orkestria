/**
 * Desativar local com tarefa ativa é recusado (30/11/2026). Em 27/11 uma sede desativou o local
 * "Geral" com 89 tarefas e a rota inteira dentro: a geração do dia pula tarefa de local inativo, e a
 * agenda saiu vazia por dias, sem aviso nenhum.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDataSource } from "@/lib/datasource";
import { reiniciarBanco } from "@/lib/memoryStore";
import type { SessaoUsuario } from "@/lib/permissions";

let sessao: SessaoUsuario | null = null;
vi.mock("@/lib/session", () => ({ obterSessao: async () => sessao, gravarSessao: async () => {} }));
const { PUT } = await import("@/app/api/locais/[id]/route");

const COORD: SessaoUsuario = { id: "c1", nome: "Coord", email: "c@x.com", perfil: "coordenador", sede_id: "christus_dt", sedes: ["christus_dt"] };
const editar = (id: string, corpo: unknown) =>
  PUT(new Request("http://x/api", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }), { params: Promise.resolve({ id }) });
const codigo = async (r: Response) => (r.status === 200 ? 200 : (await r.json()).alertas?.[0]?.codigo ?? r.status);

beforeEach(async () => {
  reiniciarBanco();
  sessao = COORD;
  const ds = await getDataSource();
  const base = (await ds.obter("locais", "christus_l1"))!;
  await ds.criar("locais", { ...base, id: "l-cheio", nome_local: "Geral", ativo: true });
  await ds.criar("locais", { ...base, id: "l-vazio", nome_local: "Sala nova", ativo: true });
  const t = (await ds.obter("tarefas", "christus_t1"))!;
  await ds.criar("tarefas", { ...t, id: "t-ativa", local_id: "l-cheio", ativo: true });
  await ds.criar("tarefas", { ...t, id: "t-inativa", local_id: "l-vazio", ativo: false });
});

describe("desativar local", () => {
  it("com tarefa ativa: recusado, e nada muda", async () => {
    const r = await editar("l-cheio", { ativo: false });
    expect(await codigo(r)).toBe("LOCAL_COM_TAREFAS_ATIVAS");
    expect((await (await getDataSource()).obter("locais", "l-cheio"))?.ativo).toBe(true);
  });

  it("só com tarefa inativa, ou vazio: desativa", async () => {
    expect(await codigo(await editar("l-vazio", { ativo: false }))).toBe(200);
    expect((await (await getDataSource()).obter("locais", "l-vazio"))?.ativo).toBe(false);
  });

  it("depois de mover a tarefa, desativa; e editar outro campo com o local já inativo continua livre", async () => {
    const ds = await getDataSource();
    await ds.atualizar("tarefas", "t-ativa", { local_id: "l-vazio" });
    expect(await codigo(await editar("l-cheio", { ativo: false }))).toBe(200);
    expect(await codigo(await editar("l-cheio", { nome_local: "Geral (antigo)", ativo: false }))).toBe(200);
  });

  it("editar um local ativo com tarefa, sem desativar, continua livre", async () => {
    expect(await codigo(await editar("l-cheio", { metragem: 12, ativo: true }))).toBe(200);
  });
});
