/**
 * Cessão entre sedes (09/12/2026): quem opera a sede de DESTINO pede uma pessoa de outra sede e já
 * pode dar tarefa a ela na janela; a origem é avisada e toma de volta. Casos de ataque entregues pelo
 * agente de segurança antes da implementação (letras = a lista dele): pedido, devolver/encerrar,
 * agenda e caminhos laterais (repetir dia, modelo), realizado e leitura.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDataSource } from "@/lib/datasource";
import { reiniciarBanco } from "@/lib/memoryStore";
import type { SessaoUsuario } from "@/lib/permissions";
import { aplicarModelo, salvarModelo } from "@/services/modelosService";
import { duplicarDia } from "@/services/rotinasService";
import { confirmarDiaComoPlanejado, registrarExecucao, registrarFeitaPor } from "@/services/execucoesService";
import { funcionario, local, tarefa } from "./fixtures";
import type { RotinaPlanejada } from "@/types";
import { POST as postEventual } from "@/app/api/servicos-eventuais/route";
import { DELETE as delEventual, PUT as putEventual } from "@/app/api/servicos-eventuais/[id]/route";
import { POST as postRotina } from "@/app/api/rotinas/route";
import { PUT as putRotina } from "@/app/api/rotinas/[id]/route";
import { POST as encerrar } from "@/app/api/cessoes/encerrar/route";
import { GET as recebidos } from "@/app/api/cessoes/recebidos/route";
import { GET as candidatos } from "@/app/api/cessoes/candidatos/route";
import { GET as sedesDaRede } from "@/app/api/cessoes/sedes/route";
import { blocoCobertoPorCedida, equipeComCessoes, type FuncionarioNaAgenda } from "@/lib/emprestimo";

let sessao: SessaoUsuario | null = null;
vi.mock("@/lib/session", () => ({ obterSessao: async () => sessao }));

const O = "s-o";
const D = "s-d";
const X = "s-x";
const HOJE = "2026-10-19"; // segunda
const AMANHA = "2026-10-20";
const DEPOIS = "2026-10-21";
const ONTEM = "2026-10-16"; // sexta

const coord = (id: string, ...sedes: string[]): SessaoUsuario => ({ id, nome: id, email: `${id}@x.com`, perfil: "coordenador", sede_id: sedes[0], sedes });
const COORD_O = coord("co", O);
const COORD_D = coord("cd", D);
const COORD_X = coord("cx", X);
const SUP_D: SessaoUsuario = { ...coord("sd", D), perfil: "supervisor" };
const SUP_X: SessaoUsuario = { ...coord("sx", X), perfil: "supervisor" };
const ADMIN: SessaoUsuario = { ...coord("adm", O), perfil: "administrador" };

const ds = () => getDataSource();
const json = (corpo: unknown) => ({ method: "POST", body: JSON.stringify(corpo), headers: { "content-type": "application/json" } });
const req = (url: string, corpo?: unknown, metodo = "POST") =>
  new Request(`http://x${url}`, corpo === undefined ? { method: metodo } : { ...json(corpo), method: metodo });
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
    ["foDesl", O, { desligado_em: "2026-10-01" }],
    ["fd1", D, {}],
    ["fx1", X, {}],
  ] as const)
    await d.criar("funcionarios", funcionario({ id, nome: `Pessoa ${id}`, sede_id, matricula: "123", empresa: "Firma", ...extra }));
  for (const s of [O, D, X]) {
    await d.criar("locais", local({ id: `l-${s}`, sede_id: s }));
    await d.criar("tarefas", tarefa({ id: `t-${s}`, nome_tarefa: `Tarefa ${s}`, local_id: `l-${s}`, sede_id: s }));
  }
}

let n = 0;
async function cessao(extra: Record<string, unknown> = {}) {
  return (await ds()).criar("servicos_eventuais", {
    id: `c${n++}`, sede_id: O, funcionario_id: "fo1", local_id: "", categoria_id: "apoio_outro_setor", data: AMANHA,
    tipo: "eventual", descricao: "Cedido(a)", inicio: "08:00", fim: "11:30", tempo_min: 0, observacao: "", supervisor_id: "co",
    exigencia: "nao_sei", libera_rota: true, sede_destino_id: D, criado_em: "", atualizado_em: "", ...extra,
  } as never);
}
async function bloco(id: string, funcionario_id: string, sede_id: string, inicio: string, fim: string, data = AMANHA, extra: Partial<RotinaPlanejada> = {}) {
  return (await ds()).criar("rotinas_planejadas", {
    id, data, funcionario_id, sede_id, tarefa_id: `t-${sede_id}`, local_id: `l-${sede_id}`, inicio_planejado: inicio, fim_planejado: fim,
    tempo_previsto_min: 30, tempo_visual_min: 30, blocos_ocupados: 1, status: "planejada", observacao: "", supervisor_id: "u",
    criado_em: "", atualizado_em: "", ...extra,
  });
}
const eventuais = async () => (await ds()).listar("servicos_eventuais");
const rotinasDe = async (sede: string, data = AMANHA) =>
  (await (await ds()).listar("rotinas_planejadas")).filter((r) => r.sede_id === sede && r.data === data);
const pedido = (extra: Record<string, unknown> = {}) => ({
  sede_id: O, funcionario_id: "fo1", sede_destino_id: D, libera_rota: true, data: AMANHA, inicio: "08:00", fim: "11:30", ...extra,
});
const novaRotina = (funcionario_id: string, inicio: string, extra: Record<string, unknown> = {}) =>
  postRotina(req("/api/rotinas", { data: AMANHA, funcionario_id, tarefa_id: `t-${D}`, inicio_planejado: inicio, ...extra }));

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

describe("A. Pedido (POST /api/servicos-eventuais pelo destino)", () => {
  it("A19: coordenador do destino pede -> 201, e o servidor monta o lançamento", async () => {
    const r = await como(COORD_D, () =>
      postEventual(req("/api/servicos-eventuais", pedido({ descricao: "Fulana demitida por…", observacao: "segredo", supervisor_id: "forjado", tempo_min: 999, local_id: `l-${O}`, id: "forjado" }))),
    );
    expect(r.status).toBe(201);
    const [c] = await eventuais();
    expect(c.id).not.toBe("forjado");
    expect(c.supervisor_id).toBe("cd");
    expect(c.descricao).toBe("Cedido(a) para Unidade");
    expect(c.observacao).toBe("");
    expect(c.local_id).toBe("");
    expect(c.sede_destino_id).toBe(D);
  });
  it("A1: supervisor do destino não pede", async () => {
    const r = await como(SUP_D, () => postEventual(req("/api/servicos-eventuais", pedido())));
    expect(r.status).toBe(403);
    expect(await eventuais()).toHaveLength(0);
  });
  it("A2/A4: destino fora do escopo, ou apelido da sede -> nunca 201", async () => {
    for (const destino of [X, "S-D", " s-d", "geral", ""]) {
      const r = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ sede_destino_id: destino }))));
      expect(r.status).not.toBe(201);
    }
    expect(await eventuais()).toHaveLength(0);
  });
  it("A5: sem libera_rota (ou em texto) -> recusa", async () => {
    for (const libera_rota of [false, "true", undefined]) {
      const r = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ libera_rota }))));
      expect(r.status).toBe(403);
    }
    expect(await eventuais()).toHaveLength(0);
  });
  it("A6: desligada responde igual a inexistente", async () => {
    const a = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ funcionario_id: "foDesl" }))));
    const b = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ funcionario_id: "naoexiste" }))));
    expect(a.status).toBe(422);
    expect(b.status).toBe(422);
    // O corpo inteiro igual (mensagem e código): o código também dizia quem foi desligada.
    expect(await a.json()).toEqual(await b.json());
    expect(await eventuais()).toHaveLength(0);
  });
  it("A8/A9: pessoa de outra sede que não a informada -> 422", async () => {
    const r = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ funcionario_id: "fx1" }))));
    expect(r.status).toBe(422);
    expect(await eventuais()).toHaveLength(0);
  });
  it("A11/A12: segunda cessão sobreposta (para qualquer sede) -> 422; só encostar passa", async () => {
    await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido())));
    const dup = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido())));
    const paraX = await como(COORD_X, () => postEventual(req("/api/servicos-eventuais", pedido({ sede_destino_id: X, inicio: "11:00", fim: "13:00" }))));
    expect(dup.status).toBe(422);
    expect(paraX.status).toBe(422);
    const encosta = await como(COORD_X, () => postEventual(req("/api/servicos-eventuais", pedido({ sede_destino_id: X, inicio: "11:30", fim: "14:00" }))));
    expect(encosta.status).toBe(201);
    expect(await eventuais()).toHaveLength(2);
  });
  it("A13: vários dias com um já cedido -> recusa sem gravar nenhum", async () => {
    await cessao({ data: DEPOIS });
    const r = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ data: HOJE, ate: "2026-10-22" }))));
    expect(r.status).toBe(422);
    expect(await eventuais()).toHaveLength(1);
  });
  it("A15: quem recebe não pede para o passado", async () => {
    const r = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ data: ONTEM }))));
    expect(r.status).toBe(422);
    expect(await eventuais()).toHaveLength(0);
  });
  it("A17: quem pede de fora sabe quantas críticas passaram na origem, não quais nem para quem", async () => {
    const d = await ds();
    await d.criar("tarefas", tarefa({ id: "t-crit", nome_tarefa: "Portaria crítica", local_id: `l-${O}`, sede_id: O, critica: true }));
    await bloco("rCrit", "fo1", O, "09:00", "09:30", AMANHA, { tarefa_id: "t-crit" });
    const r = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido())));
    const corpo = await r.json();
    expect(corpo.remanejos).toEqual([]);
    expect(corpo.remanejadas_na_origem).toBeGreaterThan(0);
    expect(JSON.stringify(corpo)).not.toMatch(/Pessoa fo2|Portaria/);
    // Controle: a própria origem, no mesmo cenário, recebe o texto com nomes.
    expect((await d.obter("rotinas_planejadas", "rCrit"))?.funcionario_id).toBe("fo2");
  });
  it("A17b: controle — a origem que empresta lê o texto do remanejo", async () => {
    const d = await ds();
    await d.criar("tarefas", tarefa({ id: "t-crit", nome_tarefa: "Portaria crítica", local_id: `l-${O}`, sede_id: O, critica: true }));
    await bloco("rCrit", "fo1", O, "09:00", "09:30", AMANHA, { tarefa_id: "t-crit" });
    const corpoOrigem = { ...pedido(), local_id: "", categoria_id: "apoio_outro_setor", tipo: "eventual", descricao: "x", tempo_min: 210, observacao: "", exigencia: "nao_sei" };
    const r = await como(COORD_O, () => postEventual(req("/api/servicos-eventuais", corpoOrigem)));
    expect(JSON.stringify((await r.json()).remanejos)).toMatch(/Portaria/);
  });
  it("N1: o pedido não vira consulta de ausência — janela impossível responde igual em dia ausente e presente", async () => {
    const d = await ds();
    await d.criar("ausencias", { id: "a1", funcionario_id: "fo1", sede_id: O, tipo: "atestado", data_inicio: AMANHA, data_fim: AMANHA, observacao: "", criado_em: "", atualizado_em: "" } as never);
    const ausente = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ inicio: "00:00", fim: "23:59" }))));
    const presente = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ data: DEPOIS, inicio: "00:00", fim: "23:59" }))));
    expect(ausente.status).toBe(422);
    expect(await ausente.json()).toEqual(await presente.json());
    // Vários dias com a ausência no meio: recusa sem dizer qual dia.
    const varios = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ data: HOJE, ate: DEPOIS, inicio: "10:30", fim: "11:30" }))));
    expect(varios.status).toBe(422);
    expect(JSON.stringify(await varios.json())).not.toMatch(/20\/10|2026-10-20/);
    expect(await eventuais()).toHaveLength(0);
  });
  it("N2: desligada em dia sem expediente responde igual a inexistente", async () => {
    const a = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ funcionario_id: "foDesl", data: "2026-10-25" }))));
    const b = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ funcionario_id: "naoexiste", data: "2026-10-25" }))));
    expect(a.status).toBe(422);
    expect(await a.json()).toEqual(await b.json());
    expect(await eventuais()).toHaveLength(0);
  });
  it("S3: cessão de hoje não começa antes de agora (fora e origem) — a manhã feita na origem segue registrável", async () => {
    await bloco("rO", "fo1", O, "07:30", "08:00", HOJE);
    const deFora = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ data: HOJE, inicio: "07:00", fim: "11:30" }))));
    expect(deFora.status).toBe(422);
    const corpoOrigem = { ...pedido({ data: HOJE, inicio: "07:00", fim: "11:30" }), local_id: "", categoria_id: "apoio_outro_setor", tipo: "eventual", descricao: "x", tempo_min: 270, observacao: "", exigencia: "nao_sei" };
    expect((await como(COORD_O, () => postEventual(req("/api/servicos-eventuais", corpoOrigem)))).status).toBe(422);
    expect(await eventuais()).toHaveLength(0);
    await registrarExecucao(
      { rotina_id: "rO", data_execucao: HOJE, status_realizado: "conforme_planejado", inicio_real: "", fim_real: "", tempo_real_min: 30, justificativa: "", observacao: "", supervisor_id: "x", epis_confirmados: "" },
      { perfil: "coordenador", confirmacaoRapida: true },
    );
    // A partir de agora passa.
    expect((await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ data: HOJE, inicio: "10:00", fim: "11:30" }))))).status).toBe(201);
  });
  it("S2: em vários dias, desligada responde igual a inexistente (dias úteis e só fim de semana)", async () => {
    for (const periodo of [{ data: AMANHA, ate: "2026-10-22" }, { data: "2026-10-24", ate: "2026-10-25" }]) {
      const a = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ funcionario_id: "foDesl", ...periodo }))));
      const b = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", pedido({ funcionario_id: "naoexiste", ...periodo }))));
      expect(a.status).toBe(422);
      expect(await a.json()).toEqual(await b.json());
    }
    expect(await eventuais()).toHaveLength(0);
  });
  it("A20: o pedido confere escala, ausência e horário da pessoa (sem dizer o motivo)", async () => {
    const d = await ds();
    await d.criar("ausencias", { id: "a1", funcionario_id: "fo1", sede_id: O, tipo: "atestado", data_inicio: AMANHA, data_fim: AMANHA, observacao: "", criado_em: "", atualizado_em: "" } as never);
    const casos = [
      pedido({ data: "2026-10-25" }), // domingo, escala seg–sex
      pedido(), // atestado
      pedido({ funcionario_id: "fo2", inicio: "15:00", fim: "18:00" }), // sai às 16:00
    ];
    for (const c of casos) {
      const r = await como(COORD_D, () => postEventual(req("/api/servicos-eventuais", c)));
      expect(r.status).toBe(422);
      expect(JSON.stringify(await r.json())).not.toMatch(/atestado/i);
    }
    expect(await eventuais()).toHaveLength(0);
  });
});

describe("B. Devolver, tomar de volta, editar, encerrar", () => {
  it("B1/B3: terceira sede e supervisor não apagam", async () => {
    const c = await cessao();
    expect((await como(COORD_X, () => delEventual(req(""), ctx(c.id)))).status).toBe(403);
    expect((await como(SUP_D, () => delEventual(req(""), ctx(c.id)))).status).toBe(403);
    expect(await eventuais()).toHaveLength(1);
  });
  it("B2: o destino não apaga eventual comum nem empréstimo sem destino da origem", async () => {
    const e = await cessao({ sede_destino_id: undefined });
    const s = await cessao({ libera_rota: "true", data: DEPOIS });
    expect((await como(COORD_D, () => delEventual(req(""), ctx(e.id)))).status).toBe(403);
    expect((await como(COORD_D, () => delEventual(req(""), ctx(s.id)))).status).toBe(403);
    expect(await eventuais()).toHaveLength(2);
  });
  it("B4: o destino não devolve dia que já passou", async () => {
    const c = await cessao({ data: ONTEM });
    expect([403, 422]).toContain((await como(COORD_D, () => delEventual(req(""), ctx(c.id)))).status);
    expect(await eventuais()).toHaveLength(1);
  });
  it("B5b: DELETE de cessão de hoje já começada corta na hora de agora, pelos dois lados, e a manhã segue emprestada na origem", async () => {
    for (const s of [COORD_D, COORD_O]) {
      reiniciarBanco();
      await montar();
      const c = await cessao({ data: HOJE, inicio: "07:00", fim: "11:30" });
      await bloco("rO", "fo1", O, "07:30", "08:00", HOJE);
      const r = await como(s, () => delEventual(req(""), ctx(c.id)));
      expect(r.status).toBe(200);
      expect((await (await ds()).obter("servicos_eventuais", c.id))?.fim).toBe("10:00");
      await expect(
        registrarExecucao(
          { rotina_id: "rO", data_execucao: HOJE, status_realizado: "conforme_planejado", inicio_real: "", fim_real: "", tempo_real_min: 30, justificativa: "", observacao: "", supervisor_id: "x", epis_confirmados: "" },
          { perfil: "coordenador", confirmacaoRapida: true },
        ),
      ).rejects.toThrow(/emprestada/);
    }
  });
  it("B5c: cessão passada ou já terminada hoje não se apaga nem se edita, nem pela origem", async () => {
    const passada = await cessao({ data: ONTEM });
    const cedo = await cessao({ data: HOJE, inicio: "07:00", fim: "09:00" });
    const comecou = await cessao({ data: HOJE, inicio: "09:00", fim: "11:30", funcionario_id: "fo2" });
    for (const c of [passada, cedo]) expect((await como(COORD_O, () => delEventual(req(""), ctx(c.id)))).status).toBe(422);
    for (const c of [passada, comecou]) expect((await como(COORD_O, () => putEventual(req("", { fim: "11:00" }, "PUT"), ctx(c.id)))).status).toBe(422);
    const ficou = await eventuais();
    expect(ficou).toHaveLength(3);
    expect(ficou.find((e) => e.id === comecou.id)?.fim).toBe("11:30");
  });
  it("N4: a origem não cria cessão começada nem passada (PUT para hoje cedo, POST de ontem)", async () => {
    const c = await cessao();
    expect((await como(COORD_O, () => putEventual(req("", { data: HOJE, inicio: "07:00" }, "PUT"), ctx(c.id)))).status).toBe(422);
    expect((await (await ds()).obter("servicos_eventuais", c.id))?.data).toBe(AMANHA);
    const corpoOrigem = { ...pedido({ data: ONTEM }), local_id: "", categoria_id: "apoio_outro_setor", tipo: "eventual", descricao: "x", tempo_min: 210, observacao: "", exigencia: "nao_sei" };
    expect((await como(COORD_O, () => postEventual(req("/api/servicos-eventuais", corpoOrigem)))).status).toBe(422);
    expect(await eventuais()).toHaveLength(1);
  });
  it("N3b: o administrador que exclui a de hoje já terminada apaga — não estica até agora", async () => {
    const c = await cessao({ data: HOJE, inicio: "08:00", fim: "09:00" });
    const r = await como(ADMIN, () => delEventual(req(""), ctx(c.id)));
    expect(await r.json()).not.toHaveProperty("cortada");
    expect(await eventuais()).toHaveLength(0);
  });
  it("N3: o administrador apaga a cessão passada lançada por engano", async () => {
    const c = await cessao({ data: ONTEM });
    expect((await como(ADMIN, () => delEventual(req(""), ctx(c.id)))).status).toBe(200);
    expect(await eventuais()).toHaveLength(0);
  });
  it("B5: destino devolve e origem toma de volta", async () => {
    const a = await cessao();
    const b = await cessao({ data: DEPOIS });
    expect((await como(COORD_D, () => delEventual(req(""), ctx(a.id)))).status).toBe(200);
    expect((await como(COORD_O, () => delEventual(req(""), ctx(b.id)))).status).toBe(200);
    expect(await eventuais()).toHaveLength(0);
  });
  it("B6: o destino não edita a cessão", async () => {
    const c = await cessao();
    const r = await como(COORD_D, () => putEventual(req("", { fim: "18:00" }, "PUT"), ctx(c.id)));
    expect(r.status).toBe(403);
    expect((await (await ds()).obter("servicos_eventuais", c.id))?.fim).toBe("11:30");
  });
  it("B7/B8: a origem não troca o destino nem a pessoa", async () => {
    const c = await cessao();
    await como(COORD_O, () => putEventual(req("", { sede_destino_id: X }, "PUT"), ctx(c.id)));
    expect((await (await ds()).obter("servicos_eventuais", c.id))?.sede_destino_id).toBe(D);
    const r = await como(COORD_O, () => putEventual(req("", { funcionario_id: "fo2" }, "PUT"), ctx(c.id)));
    expect(r.status).toBe(422);
  });
  it("B9: editar não sobrepõe dois empréstimos", async () => {
    await cessao();
    const outra = await cessao({ sede_destino_id: X, inicio: "13:00", fim: "15:00" });
    const r = await como(COORD_O, () => putEventual(req("", { inicio: "10:00" }, "PUT"), ctx(outra.id)));
    expect(r.status).toBe(422);
  });
  it("B10/B11: encerrar de hoje em diante corta hoje, apaga o futuro e não toca outra sede nem o passado", async () => {
    const ontem = await cessao({ data: ONTEM });
    const hoje = await cessao({ data: HOJE, inicio: "08:00", fim: "11:30" });
    await cessao({ data: AMANHA });
    const paraX = await cessao({ data: DEPOIS, sede_destino_id: X });
    const r = await como(COORD_D, () => encerrar(req("/api/cessoes/encerrar", { funcionario_id: "fo1", sede_destino_id: D, a_partir_de: ONTEM })));
    expect(r.status).toBe(200);
    const ficou = await eventuais();
    expect(ficou.map((e) => e.id).sort()).toEqual([ontem.id, hoje.id, paraX.id].sort());
    expect(ficou.find((e) => e.id === hoje.id)?.fim).toBe("10:00");
    expect((await r.json()).encerrados).toBe(2);
  });
  it("B10b: cessão de hoje que já terminou não muda nem conta", async () => {
    const cedo = await cessao({ data: HOJE, inicio: "07:00", fim: "09:00" });
    const r = await como(COORD_O, () => encerrar(req("/api/cessoes/encerrar", { funcionario_id: "fo1", sede_destino_id: D, so_o_dia: true })));
    expect((await r.json()).encerrados).toBe(0);
    expect((await (await ds()).obter("servicos_eventuais", cedo.id))?.fim).toBe("09:00");
  });
  it("B10c: só o dia, com so_o_dia", async () => {
    await cessao({ data: AMANHA });
    const depois = await cessao({ data: DEPOIS });
    await como(COORD_O, () => encerrar(req("/api/cessoes/encerrar", { funcionario_id: "fo1", sede_destino_id: D, a_partir_de: AMANHA, so_o_dia: true })));
    expect((await eventuais()).map((e) => e.id)).toEqual([depois.id]);
  });
  it("B10d: so_o_dia de um dia passado não encerra o de hoje", async () => {
    const hoje = await cessao({ data: HOJE, inicio: "11:00", fim: "11:30" });
    const r = await como(COORD_O, () => encerrar(req("/api/cessoes/encerrar", { funcionario_id: "fo1", sede_destino_id: D, a_partir_de: ONTEM, so_o_dia: true })));
    expect((await r.json()).encerrados).toBe(0);
    expect((await (await ds()).obter("servicos_eventuais", hoje.id))?.fim).toBe("11:30");
  });
  it("B12: terceira sede e supervisor não encerram", async () => {
    await cessao();
    for (const s of [COORD_X, SUP_D]) {
      const r = await como(s, () => encerrar(req("/api/cessoes/encerrar", { funcionario_id: "fo1", sede_destino_id: D })));
      expect(r.status).toBe(403);
    }
    expect(await eventuais()).toHaveLength(1);
  });
});

describe("C. Agenda do destino", () => {
  it("C1/C1b: com cessão, o destino põe tarefa na janela, mesmo por cima do bloco dela na origem", async () => {
    await cessao();
    await bloco("rO", "fo1", O, "09:00", "09:30");
    const a = await como(COORD_D, () => novaRotina("fo1", "08:00"));
    const b = await como(COORD_D, () => novaRotina("fo1", "09:00"));
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect((await rotinasDe(D)).every((r) => r.sede_id === D && r.funcionario_id === "fo1")).toBe(true);
  });
  it("C2/C3/C5: fora da janela recusa, mesmo com forcar", async () => {
    await cessao();
    for (const [inicio, forcar] of [["11:15", false], ["07:30", false], ["11:15", true], ["07:30", true]] as const) {
      const r = await como(COORD_D, () => novaRotina("fo1", inicio, { forcar }));
      expect(r.status).toBe(422);
    }
    expect(await rotinasDe(D)).toHaveLength(0);
  });
  it("C4/C6/C7/C8: outra data, pessoa não cedida, tarefa de outra sede, cessão para outra sede -> recusa", async () => {
    await cessao();
    await cessao({ funcionario_id: "fo2", sede_destino_id: X });
    expect((await como(COORD_D, () => postRotina(req("/api/rotinas", { data: DEPOIS, funcionario_id: "fo1", tarefa_id: `t-${D}`, inicio_planejado: "08:00" })))).status).toBe(403);
    expect((await como(COORD_D, () => novaRotina("fo2", "08:00"))).status).toBe(403);
    expect((await como(COORD_D, () => postRotina(req("/api/rotinas", { data: AMANHA, funcionario_id: "fo1", tarefa_id: `t-${O}`, inicio_planejado: "08:00" })))).status).toBe(403);
    expect(await rotinasDe(D)).toHaveLength(0);
    expect(await rotinasDe(O)).toHaveLength(0);
  });
  it("C9: supervisor do destino não monta agenda", async () => {
    await cessao();
    expect((await como(SUP_D, () => novaRotina("fo1", "08:00"))).status).toBe(403);
    expect(await rotinasDe(D)).toHaveLength(0);
  });
  it("C10: dois blocos dela no destino continuam se chocando", async () => {
    await cessao();
    await como(COORD_D, () => novaRotina("fo1", "08:00"));
    expect((await como(COORD_D, () => novaRotina("fo1", "08:00"))).status).toBe(422);
    expect(await rotinasDe(D)).toHaveLength(1);
  });
  it("C11: libera_rota em texto não cede", async () => {
    await cessao({ libera_rota: "true" });
    expect((await como(COORD_D, () => novaRotina("fo1", "08:00"))).status).toBe(403);
  });
  it("C12: transferida depois da cessão -> a cessão velha não vale", async () => {
    await cessao();
    await (await ds()).atualizar("funcionarios", "fo1", { sede_id: X });
    expect((await como(COORD_D, () => novaRotina("fo1", "08:00"))).status).toBe(403);
  });
  it("C13: desligada depois da cessão -> não vale", async () => {
    await cessao();
    await (await ds()).atualizar("funcionarios", "fo1", { desligado_em: "2026-10-20" });
    expect((await como(COORD_D, () => novaRotina("fo1", "08:00"))).status).toBe(403);
  });
  it("C14: a ausência dela não conta o tipo (atestado) a outra sede", async () => {
    await cessao();
    await (await ds()).criar("ausencias", { id: "a1", funcionario_id: "fo1", sede_id: O, tipo: "atestado", data_inicio: AMANHA, data_fim: AMANHA, observacao: "", criado_em: "", atualizado_em: "" } as never);
    const r = await como(COORD_D, () => novaRotina("fo1", "08:00"));
    expect(r.status).toBe(422);
    expect(JSON.stringify(await r.json())).not.toMatch(/atestado/i);
  });
  it("C15/C16: mover o bloco dela para fora da janela (sem trocar a pessoa) recusa", async () => {
    await cessao();
    await bloco("rD", "fo1", D, "08:00", "08:30");
    for (const corpo of [{ inicio_planejado: "11:15" }, { data: DEPOIS }, { tempo_previsto_min: 600 }]) {
      const r = await como(COORD_D, () => putRotina(req("", corpo, "PUT"), ctx("rD")));
      expect(r.status).toBe(403);
    }
    const r = await (await ds()).obter("rotinas_planejadas", "rD");
    expect([r?.inicio_planejado, r?.data, r?.tempo_previsto_min]).toEqual(["08:00", AMANHA, 30]);
  });
  it("C17: passar bloco de quem é daqui para a cedida (dentro) passa; para quem não foi cedida, não", async () => {
    await cessao();
    await bloco("rD", "fd1", D, "08:00", "08:30");
    expect((await como(COORD_D, () => putRotina(req("", { funcionario_id: "fo2" }, "PUT"), ctx("rD")))).status).toBe(403);
    expect((await como(COORD_D, () => putRotina(req("", { funcionario_id: "fo1" }, "PUT"), ctx("rD")))).status).toBe(200);
    expect((await (await ds()).obter("rotinas_planejadas", "rD"))?.funcionario_id).toBe("fo1");
  });
  it("C18: a cessão não abre a agenda da origem para o destino", async () => {
    await cessao();
    await bloco("rO", "fo1", O, "13:00", "13:30");
    expect((await como(COORD_D, () => putRotina(req("", { inicio_planejado: "14:00" }, "PUT"), ctx("rO")))).status).toBe(403);
  });
  it("C20: repetir o dia não leva a cedida para um dia sem cessão", async () => {
    await cessao();
    await bloco("rFo", "fo1", D, "08:00", "08:30");
    await bloco("rFd", "fd1", D, "08:00", "08:30");
    await duplicarDia(AMANHA, [DEPOIS], D, "cd");
    expect((await rotinasDe(D, DEPOIS)).map((r) => r.funcionario_id)).toEqual(["fd1"]);
  });
  it("C21: modelo salvo com a cedida não a põe de volta sem cessão", async () => {
    await cessao();
    await bloco("rFo", "fo1", D, "08:00", "08:30");
    await bloco("rFd", "fd1", D, "09:00", "09:30");
    await salvarModelo("m", AMANHA, D, "cd");
    await aplicarModelo("m", D, [DEPOIS], "cd");
    expect((await rotinasDe(D, DEPOIS)).map((r) => r.funcionario_id)).not.toContain("fo1");
  });
});

describe("D. Realizado", () => {
  const conforme = (rotina_id: string) =>
    registrarExecucao(
      { rotina_id, data_execucao: HOJE, status_realizado: "conforme_planejado", inicio_real: "", fim_real: "", tempo_real_min: 30, justificativa: "", observacao: "", supervisor_id: "sd", epis_confirmados: "" },
      { perfil: "supervisor", confirmacaoRapida: true },
    );
  it("D1: o destino registra o feito da cedida na janela", async () => {
    await cessao({ data: HOJE, inicio: "07:00", fim: "09:00" });
    await bloco("rIn", "fo1", D, "07:30", "08:00", HOJE);
    await expect(conforme("rIn")).resolves.toBeTruthy();
  });
  it("D2/D3: na origem, e numa terceira sede, o horário dela segue emprestado", async () => {
    await cessao({ data: HOJE, inicio: "07:00", fim: "09:00" });
    await bloco("rO", "fo1", O, "07:30", "08:00", HOJE);
    await bloco("rX", "fo1", X, "08:00", "08:30", HOJE);
    await expect(conforme("rO")).rejects.toThrow(/emprestada/);
    await expect(conforme("rX")).rejects.toThrow(/emprestada|outra sede/);
  });
  it("D5: depois de devolvida, o bloco que sobrou não vira feito", async () => {
    const c = await cessao({ data: HOJE, inicio: "07:00", fim: "09:00" });
    await bloco("rIn", "fo1", D, "07:30", "08:00", HOJE);
    await (await ds()).excluir("servicos_eventuais", c.id);
    await expect(conforme("rIn")).rejects.toThrow(/não está cedido/);
  });
  it("D6: Feita por aceita a cedida no horário inteiro; os outros com a mesma resposta", async () => {
    await cessao({ data: HOJE, inicio: "07:00", fim: "09:00" });
    await cessao({ data: HOJE, funcionario_id: "fo2", sede_destino_id: X, inicio: "07:00", fim: "09:00" });
    await (await ds()).criar("ausencias", { id: "a1", funcionario_id: "fd1", sede_id: D, tipo: "falta", data_inicio: HOJE, data_fim: HOJE, observacao: "", criado_em: "", atualizado_em: "" } as never);
    await bloco("rFora", "fd1", D, "08:30", "09:30", HOJE);
    await bloco("rDentro", "fd1", D, "07:30", "08:00", HOJE);
    for (const colega of ["fo2", "fx1"]) await expect(registrarFeitaPor("rDentro", colega, SUP_D, false)).rejects.toThrow(/Escolha um colega da mesma sede/);
    await expect(registrarFeitaPor("rFora", "fo1", SUP_D, false)).rejects.toThrow(/Escolha um colega da mesma sede/);
    await expect(registrarFeitaPor("rDentro", "fo1", SUP_D, false)).resolves.toBeTruthy();
    expect((await (await ds()).obter("rotinas_planejadas", "rDentro"))?.funcionario_id).toBe("fo1");
  });
  it("D9: fechar o dia confirma o que a cessão cobre e deixa o que passou do fim", async () => {
    await cessao({ data: HOJE, inicio: "07:00", fim: "09:00" });
    await bloco("rIn", "fo1", D, "07:30", "08:00", HOJE);
    await bloco("rOut", "fo1", D, "08:30", "09:30", HOJE);
    const r = await confirmarDiaComoPlanejado({ sedeId: D, data: HOJE }, "cd", "coordenador");
    expect(r.confirmadas).toBe(1);
    expect(r.de_ausentes).toBe(1);
    expect((await (await ds()).obter("rotinas_planejadas", "rOut"))?.status).toBe("planejada");
  });
});

describe("C'. Requisito", () => {
  it("a validade da qualificação da cedida não vai para a outra sede", async () => {
    const d = await ds();
    await cessao();
    await d.criar("requisitos", { id: "rq", nome: "NR35", tipo: "curso", ativo: true, criado_em: "", atualizado_em: "" } as never);
    await d.criar("qualificacoes_funcionario", { id: "q1", funcionario_id: "fo1", requisito_id: "rq", sede_id: O, validade: "2026-01-31", criado_em: "", atualizado_em: "" } as never);
    await d.atualizar("tarefas", `t-${D}`, { requisitos: "rq" });
    const r = await como(COORD_D, () => novaRotina("fo1", "08:00"));
    expect(r.status).toBe(422);
    const corpo = JSON.stringify(await r.json());
    expect(corpo).toMatch(/REQUISITO_VENCIDO/);
    expect(corpo).not.toMatch(/2026-01-31/);
    expect(await rotinasDe(D)).toHaveLength(0);
  });
});

describe("E. Leitura", () => {
  it("E0: a lista da rede para o pedido — todas as sedes, só id e nome; só para quem lança", async () => {
    expect((await como(SUP_D, () => sedesDaRede())).status).toBe(403);
    const lista = await (await como(COORD_D, () => sedesDaRede())).json();
    expect(lista.map((s: { id: string }) => s.id)).toEqual(expect.arrayContaining([O, D, X]));
    for (const s of lista) expect(Object.keys(s).sort()).toEqual(["id", "nome_sede"]);
  });
  it("E1/E2/E3: candidatos só para quem lança, com nome e horário — nada do RH, sem desligados", async () => {
    expect((await como(SUP_D, () => candidatos(req(`/api/cessoes/candidatos?sede=${O}`, undefined, "GET")))).status).toBe(403);
    const r = await como(COORD_D, () => candidatos(req(`/api/cessoes/candidatos?sede=${O}`, undefined, "GET")));
    const lista = await r.json();
    expect(lista.map((p: { id: string }) => p.id).sort()).toEqual(["fo1", "fo2"]);
    for (const p of lista) expect(Object.keys(p).sort()).toEqual(["entrada", "id", "nome", "saida"]);
  });
  it("E5: sem sede, não lista a rede", async () => {
    const r = await como(COORD_D, () => candidatos(req("/api/cessoes/candidatos", undefined, "GET")));
    expect(r.status).toBe(400);
  });
  it("E6: quem não opera o destino não vê os recebidos dele", async () => {
    await cessao();
    for (const s of [SUP_X, COORD_O]) {
      const r = await como(s, () => recebidos(req(`/api/cessoes/recebidos?sede=${D}&de=${AMANHA}&ate=${AMANHA}`, undefined, "GET")));
      expect(JSON.stringify(await r.json())).not.toMatch(/fo1/);
    }
  });
  it("E7/E9/E10: o supervisor do destino vê a cópia mínima; devolvida só com bloco aqui", async () => {
    await cessao();
    await cessao({ funcionario_id: "fo2", sede_destino_id: X });
    await bloco("rFx", "fx1", D, "13:00", "13:30");
    const r = await como(SUP_D, () => recebidos(req(`/api/cessoes/recebidos?sede=${D}&de=${AMANHA}&ate=${AMANHA}&devolvidas=fx1,fo2`, undefined, "GET")));
    const corpo = await r.json();
    expect(corpo.cedidas.map((c: { id: string }) => c.id)).toEqual(["fo1"]);
    const [c] = corpo.cedidas;
    expect([c.entrada, c.saida, c.sede_id]).toEqual(["08:00", "11:30", D]);
    for (const campo of ["matricula", "empresa", "nome_completo", "data_admissao", "desligado_em"]) expect(c).not.toHaveProperty(campo);
    expect(corpo.devolvidas).toEqual([{ id: "fx1", nome: "Pessoa fx1" }]);
  });
  it("E8: período longo ou inválido -> 400", async () => {
    for (const q of [`de=${HOJE}&ate=2026-11-30`, "de=xx", `de=${AMANHA}&ate=${HOJE}`]) {
      const r = await como(SUP_D, () => recebidos(req(`/api/cessoes/recebidos?sede=${D}&${q}`, undefined, "GET")));
      expect(r.status).toBe(400);
    }
  });
});

describe("Cópia da cedida", () => {
  it("só as pausas que caem na janela, cortadas nela", async () => {
    const { copiaDaCedida } = await import("@/services/cessaoService");
    const f = funcionario({ intervalos: "09:00-09:15;11:30-13:00;15:00-15:15" });
    const c = copiaDaCedida(f, { id: "c", sede_id: O, data: AMANHA, inicio: "12:30", fim: "16:00" }, D);
    expect([c.entrada, c.saida, c.intervalos, c.intervalo_min]).toEqual(["12:30", "16:00", "12:30-13:00;15:00-15:15", 45]);
    expect([c.intervalo_inicio, c.intervalo_fim]).toEqual(["12:30", "13:00"]);
  });
});

describe("Equipe do destino (o que a agenda e o Acompanhamento mostram)", () => {
  const ced = (inicio: string, fim: string, id = "fo1") =>
    ({ ...funcionario({ id, nome: id, sede_id: D, entrada: inicio, saida: fim }), cedida: { cessao_id: `c-${inicio}`, sede_origem_id: O, data: HOJE, inicio, fim } }) as FuncionarioNaAgenda;
  const r = (inicio: string, fim: string, funcionario_id = "fo1") => ({ funcionario_id, inicio_planejado: inicio, fim_planejado: fim, status: "planejada" as const });
  it("tomada de volta no meio da janela: bloco depois do corte vira devolvida (vai para a cobertura)", () => {
    const eq = equipeComCessoes([], [ced("08:00", "10:00")], [], [r("08:00", "08:30"), r("10:30", "11:00")], D);
    expect(eq).toHaveLength(1);
    expect(eq[0].devolvida).toBe(true);
    expect([eq[0].entrada, eq[0].saida]).toEqual(["08:00", "11:00"]);
  });
  it("tomada de volta às 10:00: a manhã feita na janela não vai para a Cobertura, só o bloco depois do corte", () => {
    const cedidas = [ced("08:00", "10:00")];
    const blocos = [r("08:00", "08:30"), r("10:30", "11:00")];
    const [f] = equipeComCessoes([], cedidas, [], blocos, D);
    expect(f.devolvida).toBe(true); // a coluna vira ausente…
    // …e o que a página passa à Cobertura é só o que a janela não cobre.
    expect(blocos.filter((b) => !blocoCobertoPorCedida(b, cedidas)).map((b) => b.inicio_planejado)).toEqual(["10:30"]);
  });
  it("com todos os blocos na janela, segue cedida", () => {
    const [f] = equipeComCessoes([], [ced("08:00", "10:00")], [], [r("08:00", "08:30")], D);
    expect(f.devolvida).toBeUndefined();
  });
  it("duas cessões da mesma pessoa no dia viram uma coluna só", () => {
    const eq = equipeComCessoes([], [ced("08:00", "10:00"), ced("13:00", "15:00")], [], [r("08:00", "08:30"), r("13:00", "13:30")], D);
    expect(eq).toHaveLength(1);
    expect([eq[0].entrada, eq[0].saida, eq[0].devolvida]).toEqual(["08:00", "15:00", undefined]);
  });
  it("devolvida que o servidor mandou e que já é coluna não duplica", () => {
    const eq = equipeComCessoes([], [ced("08:00", "10:00")], [{ id: "fo1", nome: "fo1" }, { id: "fx1", nome: "fx1" }], [r("13:00", "13:30", "fx1")], D);
    expect(eq.map((f) => f.id)).toEqual(["fo1", "fx1"]);
    expect(eq[1]).toMatchObject({ devolvida: true, entrada: "13:00", saida: "13:30" });
  });
});
