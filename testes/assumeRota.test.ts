/**
 * "Assume a rota de" na cessão (11/12/2026, pedido da coordenação da UniBenfica): com metade da
 * equipe de férias, ela pede gente do colégio e diz de quem é a rota que a pessoa assume. Nos dias
 * em que a titular está ausente, os blocos dela que cabem na janela passam sozinhos para a cedida —
 * ao pedir e ao gerar o dia —, em vez de serem repassados um a um todo dia.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDataSource } from "@/lib/datasource";
import { reiniciarBanco } from "@/lib/memoryStore";
import type { SessaoUsuario } from "@/lib/permissions";
import { gerarDiaDaRotaPadrao, salvarModelo, usarDiaComoPadrao } from "@/services/modelosService";
import { duplicarDia } from "@/services/rotinasService";
import { passarRotaAosCedidos } from "@/services/cessaoService";
import { funcionario, local, tarefa } from "./fixtures";
import type { RotinaPlanejada } from "@/types";
import { POST as postEventual } from "@/app/api/servicos-eventuais/route";
import { PUT as putEventual } from "@/app/api/servicos-eventuais/[id]/route";

let sessao: SessaoUsuario | null = null;
vi.mock("@/lib/session", () => ({ obterSessao: async () => sessao }));

const O = "s-o";
const D = "s-d";
const X = "s-x";
const HOJE = "2026-10-19"; // segunda
const AMANHA = "2026-10-20";

const coord = (id: string, ...sedes: string[]): SessaoUsuario => ({ id, nome: id, email: `${id}@x.com`, perfil: "coordenador", sede_id: sedes[0], sedes });
const COORD_O = coord("co", O);
const COORD_D = coord("cd", D);
const COORD_OD = coord("cod", O, D);
const SUP_D: SessaoUsuario = { ...coord("sd", D), perfil: "supervisor" };

const ds = () => getDataSource();
const req = (url: string, corpo: unknown, metodo = "POST") =>
  new Request(`http://x${url}`, { method: metodo, body: JSON.stringify(corpo), headers: { "content-type": "application/json" } });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
async function como<T>(s: SessaoUsuario, f: () => Promise<T>): Promise<T> {
  sessao = s;
  return f();
}

async function montar() {
  const d = await ds();
  const sede = await d.obter("sedes", "christus_dt");
  for (const [id, nome] of [[O, "Colégio"], [D, "Unidade"], [X, "Terceira"]]) await d.criar("sedes", { ...sede!, id, nome_sede: nome });
  for (const [id, sede_id, extra] of [
    ["fo1", O, {}],
    ["fo2", O, {}],
    ["fd1", D, {}], // de férias
    ["fd2", D, {}], // colega do destino
    ["fdDesl", D, { desligado_em: "2026-10-01" }],
    ["fx1", X, {}],
  ] as const)
    await d.criar("funcionarios", funcionario({ id, nome: `Pessoa ${id}`, sede_id, matricula: `m-${id}`, empresa: "Firma", ...extra }));
  for (const s of [O, D, X]) {
    await d.criar("locais", local({ id: `l-${s}`, sede_id: s }));
    await d.criar("tarefas", tarefa({ id: `t-${s}`, nome_tarefa: `Tarefa ${s}`, local_id: `l-${s}`, sede_id: s }));
  }
}

async function ferias(funcionario_id: string, de = AMANHA, ate = AMANHA) {
  await (await ds()).criar("ausencias", { id: `a-${funcionario_id}-${de}`, funcionario_id, sede_id: D, tipo: "ferias", data_inicio: de, data_fim: ate, observacao: "", criado_em: "", atualizado_em: "" } as never);
}
let n = 0;
async function cessao(extra: Record<string, unknown> = {}) {
  return (await ds()).criar("servicos_eventuais", {
    id: `c${n++}`, sede_id: O, funcionario_id: "fo1", local_id: "", categoria_id: "apoio_outro_setor", data: AMANHA,
    tipo: "eventual", descricao: "Cedido(a)", inicio: "08:00", fim: "11:30", tempo_min: 0, observacao: "", supervisor_id: "cd",
    exigencia: "nao_sei", libera_rota: true, sede_destino_id: D, assume_rota_de: "fd1", criado_em: "", atualizado_em: "", ...extra,
  } as never);
}
async function bloco(id: string, funcionario_id: string, inicio: string, fim: string, data = AMANHA, extra: Partial<RotinaPlanejada> = {}) {
  const sede_id = extra.sede_id ?? D;
  return (await ds()).criar("rotinas_planejadas", {
    id, data, funcionario_id, sede_id, tarefa_id: `t-${sede_id}`, local_id: `l-${sede_id}`, inicio_planejado: inicio, fim_planejado: fim,
    tempo_previsto_min: 30, tempo_visual_min: 30, blocos_ocupados: 1, status: "planejada", observacao: "", supervisor_id: "u",
    criado_em: "", atualizado_em: "", ...extra,
  });
}
const dono = async (id: string) => (await (await ds()).obter("rotinas_planejadas", id))?.funcionario_id;
const pedido = (extra: Record<string, unknown> = {}) => ({
  sede_id: O, funcionario_id: "fo1", sede_destino_id: D, libera_rota: true, data: AMANHA, inicio: "08:00", fim: "11:30", assume_rota_de: "fd1", ...extra,
});
const pedir = (s: SessaoUsuario, extra: Record<string, unknown> = {}) => como(s, () => postEventual(req("/api/servicos-eventuais", pedido(extra))));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-19T13:00:00Z")); // 10:00 em Fortaleza
  reiniciarBanco();
  await montar();
});
afterEach(() => {
  vi.useRealTimers();
  sessao = null;
});

describe("R. Ao pedir", () => {
  it("R1: a rota da ausente que cabe na janela passa para a cedida; o resto fica na Cobertura", async () => {
    await ferias("fd1");
    await bloco("b1", "fd1", "08:00", "08:30");
    await bloco("b2", "fd1", "10:00", "10:30");
    await bloco("b3", "fd1", "11:15", "11:45"); // passa do fim da janela
    await bloco("b4", "fd1", "13:00", "13:30"); // fora da janela
    await bloco("b5", "fd2", "09:00", "09:30"); // de outra pessoa
    const r = await pedir(COORD_D);
    expect(r.status).toBe(201);
    expect((await r.json()).rota_assumida).toBe(2);
    expect([await dono("b1"), await dono("b2"), await dono("b3"), await dono("b4"), await dono("b5")]).toEqual(["fo1", "fo1", "fd1", "fd1", "fd2"]);
    const [c] = await (await ds()).listar("servicos_eventuais");
    expect(c.assume_rota_de).toBe("fd1");
  });

  it("R2: titular presente no dia -> nada passa (a cessão vale, a rota fica com ela)", async () => {
    await bloco("b1", "fd1", "08:00", "08:30");
    const r = await pedir(COORD_D);
    expect(r.status).toBe(201);
    expect((await r.json()).rota_assumida).toBe(0);
    expect(await dono("b1")).toBe("fd1");
  });

  it("R3: titular da origem, de terceira sede, inexistente, desligada ou a própria cedida -> 422 sem gravar", async () => {
    for (const assume of ["fo2", "fx1", "nao-existe", "fdDesl", "fo1"]) {
      const r = await pedir(COORD_D, { assume_rota_de: assume });
      expect(r.status, assume).toBe(422);
    }
    for (const assume of [123, { id: "fd1" }, ["fd1"], true]) {
      const r = await pedir(COORD_D, { assume_rota_de: assume });
      expect(r.status, JSON.stringify(assume)).toBe(422);
    }
    expect(await (await ds()).listar("servicos_eventuais")).toHaveLength(0);
  });

  it("R4: a origem não escolhe de quem é a rota do destino; quem opera as duas, sim", async () => {
    await ferias("fd1");
    await bloco("b1", "fd1", "08:00", "08:30");
    expect((await pedir(COORD_O)).status).toBe(403);
    expect(await dono("b1")).toBe("fd1");
    // Quem opera as duas sedes não passa pelo caminho "de fora": manda o lançamento inteiro, como a tela.
    const r = await pedir(COORD_OD, { categoria_id: "apoio_outro_setor", tipo: "eventual", descricao: "Emprestado(a) para Unidade", exigencia: "nao_sei", tempo_min: 210 });
    expect(r.status).toBe(201);
    expect(await dono("b1")).toBe("fo1");
  });

  it("R5: supervisor e terceira sede não pedem", async () => {
    expect((await pedir(SUP_D)).status).toBe(403);
    expect((await pedir(coord("cx", X))).status).toBe(403);
  });

  it("R6: empréstimo sem destino (unidade fora do sistema) não leva rota", async () => {
    const r = await como(COORD_O, () =>
      postEventual(req("/api/servicos-eventuais", { ...pedido({ sede_destino_id: undefined }), categoria_id: "apoio_outro_setor", tipo: "eventual", descricao: "x", exigencia: "nao_sei" })),
    );
    expect([403, 422]).toContain(r.status);
    expect(await (await ds()).listar("servicos_eventuais")).toHaveLength(0);
  });

  it("R7: a edição não troca nem acrescenta a rota assumida", async () => {
    const c = await cessao({ assume_rota_de: "" });
    const r = await como(COORD_O, () => putEventual(req(`/api/servicos-eventuais/${c.id}`, { ...c, assume_rota_de: "fd2", fim: "11:00" }, "PUT"), ctx(c.id)));
    expect(r.status).toBe(200);
    expect((await (await ds()).obter("servicos_eventuais", c.id))?.assume_rota_de ?? "").toBe("");
  });
});

describe("Casos de ataque (revisão de segurança, 11/12/2026)", () => {
  const cheio = { categoria_id: "apoio_outro_setor", tipo: "eventual", descricao: "Emprestado(a) para Unidade", exigencia: "nao_sei", tempo_min: 210 };

  it("G2: a origem recebe 403 igual com titular existente, inexistente ou de outra sede (antes de ler)", async () => {
    for (const assume of ["fd1", "nao-existe", "fx1"]) expect((await pedir(COORD_O, { ...cheio, assume_rota_de: assume })).status, assume).toBe(403);
    expect(await (await ds()).listar("servicos_eventuais")).toHaveLength(0);
  });

  it("G5: o administrador pela origem pode", async () => {
    await ferias("fd1");
    await bloco("b1", "fd1", "08:00", "08:30");
    const ADMIN: SessaoUsuario = { ...coord("adm", O), perfil: "administrador" };
    expect((await pedir(ADMIN, cheio)).status).toBe(201);
    expect(await dono("b1")).toBe("fo1");
  });

  it("V3b: titular desligada no meio do período -> 422 sem gravar nenhum dia", async () => {
    await (await ds()).atualizar("funcionarios", "fd1", { desligado_em: "2026-10-22" });
    const r = await pedir(COORD_D, { ate: "2026-10-23" });
    expect(r.status).toBe(422);
    expect(await (await ds()).listar("servicos_eventuais")).toHaveLength(0);
  });

  it("V7: id malformado ou enorme -> 422, nunca 500", async () => {
    for (const assume of ["a/b", "..", "x".repeat(10_000), "fd1 ", "{\"$ne\":\"\"}"]) {
      const r = await pedir(COORD_D, { assume_rota_de: assume });
      expect(r.status, assume.slice(0, 20)).toBe(422);
    }
  });

  it("P3: a origem não muda o dia nem o horário de cessão que assume rota; sem rota, muda", async () => {
    const c = await cessao();
    for (const mud of [{ data: "2026-10-21" }, { inicio: "07:00" }, { fim: "15:00" }]) {
      const r = await como(COORD_O, () => putEventual(req(`/api/servicos-eventuais/${c.id}`, { ...c, ...mud }, "PUT"), ctx(c.id)));
      expect(r.status, JSON.stringify(mud)).toBe(422);
    }
    const sem = await cessao({ assume_rota_de: "", funcionario_id: "fo2" });
    const r = await como(COORD_O, () => putEventual(req(`/api/servicos-eventuais/${sem.id}`, { ...sem, fim: "11:00" }, "PUT"), ctx(sem.id)));
    expect(r.status).toBe(200);
  });

  it("L1: a origem lista a cessão sem saber de quem é a rota; o destino e o administrador sabem", async () => {
    await cessao();
    const { GET } = await import("@/app/api/servicos-eventuais/route");
    const ler = async (s: SessaoUsuario) =>
      (await (await como(s, () => GET(new Request(`http://x/api/servicos-eventuais?de=${AMANHA}&ate=${AMANHA}&sede=${O}`)))).json()) as Record<string, unknown>[];
    expect((await ler(COORD_O))[0]).not.toHaveProperty("assume_rota_de");
    expect((await ler(COORD_OD))[0].assume_rota_de).toBe("fd1");
    expect((await ler({ ...coord("adm", O), perfil: "administrador" }))[0].assume_rota_de).toBe("fd1");
  });

  it("X14: titular desligada depois do pedido -> nada passa", async () => {
    await ferias("fd1");
    await cessao();
    await bloco("b1", "fd1", "08:00", "08:30");
    await (await ds()).atualizar("funcionarios", "fd1", { desligado_em: AMANHA });
    expect(await passarRotaAosCedidos(D, AMANHA)).toEqual([]);
    expect(await dono("b1")).toBe("fd1");
  });

  it("I2/I3: duas cedidas assumindo a mesma rota -> cada bloco vai para uma só; o bloco que já mudou de dono não é tomado", async () => {
    await ferias("fd1");
    await cessao({ inicio: "08:00", fim: "11:30" });
    await cessao({ funcionario_id: "fo2", inicio: "08:00", fim: "11:30" });
    await bloco("b1", "fd1", "08:00", "08:30");
    await bloco("b2", "fd1", "09:00", "09:30");
    const feitos = await passarRotaAosCedidos(D, AMANHA);
    expect(feitos.reduce((s, f) => s + f.tarefas, 0)).toBe(2);
    const donos = [await dono("b1"), await dono("b2")];
    expect(donos.every((d) => d === "fo1" || d === "fo2")).toBe(true);
    expect((await (await ds()).listar("rotinas_planejadas")).filter((r) => r.data === AMANHA)).toHaveLength(2);
  });

  it("I3: updateRotina com seAindaFor recusa quando o dono já mudou", async () => {
    const { updateRotina } = await import("@/services/rotinasService");
    await bloco("b1", "fd2", "08:00", "08:30");
    await expect(updateRotina("b1", { funcionario_id: "fd1" }, { seAindaFor: "fd1" })).rejects.toThrow(/mudou de pessoa/);
    expect(await dono("b1")).toBe("fd2");
  });

  it("X: o bloco que passou diz de quem era a rota", async () => {
    await ferias("fd1");
    await cessao();
    await bloco("b1", "fd1", "08:00", "08:30");
    await passarRotaAosCedidos(D, AMANHA);
    expect((await (await ds()).obter("rotinas_planejadas", "b1"))?.observacao).toBe("Rota de Pessoa fd1 (cessão)");
  });
});

describe("P. O que passa (passarRotaAosCedidos)", () => {
  it("P1: não mexe em bloco feito, já começado hoje, marcado pelo remanejo automático, nem de outro dia/sede", async () => {
    await ferias("fd1", HOJE, AMANHA);
    await cessao({ data: HOJE, inicio: "08:00", fim: "11:30" });
    await bloco("feito", "fd1", "10:30", "11:00", HOJE);
    await (await ds()).criar("execucoes_realizadas", { id: "e1", rotina_id: "feito", data_execucao: HOJE, funcionario_id: "fd1", sede_id: D, status_realizado: "feito" } as never);
    await bloco("passou", "fd1", "09:00", "09:30", HOJE); // agora são 10:00
    await bloco("marcado", "fd1", "10:00", "10:30", HOJE, { remanejo_auto: JSON.stringify({ desfeito_em: "x" }) });
    await bloco("cancelado", "fd1", "11:00", "11:30", HOJE, { status: "cancelada" });
    await bloco("outroDia", "fd1", "10:00", "10:30", AMANHA);
    await bloco("outraSede", "fd1", "10:00", "10:30", HOJE, { sede_id: X, tarefa_id: `t-${X}`, local_id: `l-${X}` });
    expect(await passarRotaAosCedidos(D, HOJE)).toEqual([]);
    for (const id of ["feito", "passou", "marcado", "cancelado", "outroDia", "outraSede"]) expect(await dono(id), id).toBe("fd1");
  });

  it("P2: repetir não muda nada; dia passado não mexe", async () => {
    await ferias("fd1");
    await cessao();
    await bloco("b1", "fd1", "08:00", "08:30");
    expect(await passarRotaAosCedidos(D, AMANHA)).toEqual([{ de: "Pessoa fd1", deId: "fd1", para: "Pessoa fo1", paraId: "fo1", tarefas: 1 }]);
    expect(await passarRotaAosCedidos(D, AMANHA)).toEqual([]);
    await ferias("fd1", "2026-10-16", "2026-10-16");
    await cessao({ data: "2026-10-16" });
    await bloco("ontem", "fd1", "08:00", "08:30", "2026-10-16");
    expect(await passarRotaAosCedidos(D, "2026-10-16")).toEqual([]);
    expect(await dono("ontem")).toBe("fd1");
  });

  it("P3: cedida transferida ou desligada depois, ou titular transferida -> não passa", async () => {
    await ferias("fd1");
    await cessao();
    await bloco("b1", "fd1", "08:00", "08:30");
    const d = await ds();
    await d.atualizar("funcionarios", "fo1", { desligado_em: AMANHA });
    expect(await passarRotaAosCedidos(D, AMANHA)).toEqual([]);
    await d.atualizar("funcionarios", "fo1", { desligado_em: "", sede_id: X });
    expect(await passarRotaAosCedidos(D, AMANHA)).toEqual([]);
    await d.atualizar("funcionarios", "fo1", { sede_id: O });
    await d.atualizar("funcionarios", "fd1", { sede_id: X });
    expect(await passarRotaAosCedidos(D, AMANHA)).toEqual([]);
    expect(await dono("b1")).toBe("fd1");
  });

  it("P4: cessão sem libera_rota, para outra sede, ou de outro dia não leva rota", async () => {
    await ferias("fd1");
    await cessao({ libera_rota: false });
    await cessao({ sede_destino_id: X });
    await cessao({ data: "2026-10-21" });
    await bloco("b1", "fd1", "08:00", "08:30");
    expect(await passarRotaAosCedidos(D, AMANHA)).toEqual([]);
  });

  it("P5: choque com bloco que a cedida já tem no destino, ou com alerta -> fica com a ausente", async () => {
    await ferias("fd1");
    await cessao();
    await bloco("ja", "fo1", "08:00", "08:30");
    await bloco("b1", "fd1", "08:00", "08:30");
    await bloco("b2", "fd1", "09:00", "09:30");
    expect(await passarRotaAosCedidos(D, AMANHA)).toEqual([{ de: "Pessoa fd1", deId: "fd1", para: "Pessoa fo1", paraId: "fo1", tarefas: 1 }]);
    expect([await dono("b1"), await dono("b2")]).toEqual(["fd1", "fo1"]);
  });
});

describe("G. Ao gerar o dia", () => {
  async function rotaPadrao() {
    // A rota padrão do destino: o dia de hoje da titular e da colega.
    await bloco("h1", "fd1", "08:00", "08:30", HOJE);
    await bloco("h2", "fd1", "10:00", "10:30", HOJE);
    await bloco("h3", "fd1", "13:00", "13:30", HOJE);
    await bloco("h4", "fd2", "08:00", "08:30", HOJE);
    await salvarModelo("Rota padrão", HOJE, D, "cd@x.com", { padrao: true, comDuracao: true });
  }
  const doDia = async () =>
    Object.fromEntries(
      (await (await ds()).listar("rotinas_planejadas"))
        .filter((r) => r.sede_id === D && r.data === AMANHA)
        .map((r) => [`${r.inicio_planejado}|${r.tarefa_id}|${r.origem_item_id ? "rota" : ""}`, r.funcionario_id])
        .sort(),
    );

  it("G1: gerar o dia da titular de férias com cessão: a janela nasce com a cedida, o resto na Cobertura", async () => {
    await rotaPadrao();
    await ferias("fd1");
    await cessao();
    const res = await gerarDiaDaRotaPadrao(D, AMANHA, "cd", COORD_D);
    const dia = Object.values(await doDia());
    expect(dia.filter((f) => f === "fo1")).toHaveLength(2);
    expect(dia.filter((f) => f === "fd1")).toHaveLength(1); // 13:00, fora da janela
    expect(res.detalhes.join(" ")).toMatch(/Pessoa fo1 assumiu 2 tarefa\(s\) de Pessoa fd1/);
    expect(res.detalhes.join(" ")).toMatch(/Pessoa fd1: ausente — 1 tarefa/);
  });

  it("G2: a crítica da titular na janela vai para a cedida, não para um colega", async () => {
    await (await ds()).atualizar("tarefas", `t-${D}`, { critica: true });
    await rotaPadrao();
    await ferias("fd1");
    await cessao();
    await gerarDiaDaRotaPadrao(D, AMANHA, "cd", COORD_D);
    const blocos = (await (await ds()).listar("rotinas_planejadas")).filter((r) => r.sede_id === D && r.data === AMANHA && r.inicio_planejado < "11:30" && r.status !== "cancelada" && r.status !== "remanejada");
    expect(blocos.filter((r) => r.funcionario_id === "fo1").map((r) => r.inicio_planejado).sort()).toEqual(["08:00", "10:00"]);
  });

  it("G3: sem ausência no dia (voltou das férias), a rota é dela", async () => {
    await rotaPadrao();
    await cessao();
    await gerarDiaDaRotaPadrao(D, AMANHA, "cd", COORD_D);
    expect(Object.values(await doDia()).filter((f) => f === "fo1")).toHaveLength(0);
  });

  // Achados do auditor (11/12/2026): o bloco que passou não guardava de quem era a rota.
  const doDiaDe = async (data: string) =>
    (await (await ds()).listar("rotinas_planejadas")).filter((r) => r.sede_id === D && r.data === data && r.status === "planejada").map((r) => `${r.funcionario_id} ${r.inicio_planejado}`).sort();
  for (const via of ["salvarModelo", "usarDiaComoPadrao"] as const)
    it(`G5 (${via}): salvar como rota padrão um dia das férias guarda a rota da TITULAR; quando ela volta, o dia sai inteiro`, async () => {
      await rotaPadrao();
      await ferias("fd1");
      await cessao();
      await gerarDiaDaRotaPadrao(D, AMANHA, "cd", COORD_D);
      if (via === "salvarModelo") await salvarModelo("Rota padrão", AMANHA, D, "cd@x.com", { padrao: true, comDuracao: true });
      else await usarDiaComoPadrao(AMANHA, D, [1, 2, 3, 4, 5, 6], "cd@x.com");
      const itens = (await (await ds()).listar("modelos_rotina")).filter((i) => i.sede_id === D);
      expect(itens.map((i) => i.funcionario_id)).not.toContain("fo1");
      await gerarDiaDaRotaPadrao(D, "2026-10-21", "cd", COORD_D);
      expect(await doDiaDe("2026-10-21")).toEqual(["fd1 08:00", "fd1 10:00", "fd1 13:00", "fd2 08:00"]);
    });

  it("G6: Repetir o dia das férias leva a rota de volta à titular", async () => {
    await rotaPadrao();
    await ferias("fd1");
    await cessao();
    await gerarDiaDaRotaPadrao(D, AMANHA, "cd", COORD_D);
    await duplicarDia(AMANHA, ["2026-10-21"], D, "cd");
    expect(await doDiaDe("2026-10-21")).toEqual(["fd1 08:00", "fd1 10:00", "fd1 13:00", "fd2 08:00"]);
  });

  it("G7: mudar o horário do item na rota padrão e gerar de novo não leva o bloco da cedida para fora da janela", async () => {
    await rotaPadrao();
    await ferias("fd1");
    await cessao();
    await gerarDiaDaRotaPadrao(D, AMANHA, "cd", COORD_D);
    const d = await ds();
    const it08 = (await d.listar("modelos_rotina")).find((i) => i.funcionario_id === "fd1" && i.inicio_planejado === "08:00")!;
    // Gerar de novo com a rota igual não enche o resultado de "movido à mão".
    expect((await gerarDiaDaRotaPadrao(D, AMANHA, "cd", COORD_D)).detalhes.join(" ")).not.toMatch(/mão/);
    await d.atualizar("modelos_rotina", it08.id, { inicio_planejado: "14:00" });
    await gerarDiaDaRotaPadrao(D, AMANHA, "cd", COORD_D);
    expect((await doDiaDe(AMANHA)).filter((x) => x.startsWith("fo1"))).toEqual(["fo1 08:00", "fo1 10:00"]);
  });

  it("G8: o bloco passado guarda de quem era a rota; o supervisor marca feita ou não feita normalmente", async () => {
    await rotaPadrao();
    await ferias("fd1");
    await cessao();
    await gerarDiaDaRotaPadrao(D, AMANHA, "cd", COORD_D);
    const passados = (await (await ds()).listar("rotinas_planejadas")).filter((r) => r.data === AMANHA && r.funcionario_id === "fo1");
    expect(passados.map((r) => [r.assumida_de, r.titular_id ?? ""])).toEqual([["fd1", ""], ["fd1", ""]]);
  });

  it("G4: cessão tomada de volta antes de gerar -> nada passa", async () => {
    await rotaPadrao();
    await ferias("fd1");
    const c = await cessao();
    await (await ds()).excluir("servicos_eventuais", c.id);
    await gerarDiaDaRotaPadrao(D, AMANHA, "cd", COORD_D);
    expect(Object.values(await doDia()).filter((f) => f === "fo1")).toHaveLength(0);
  });
});
