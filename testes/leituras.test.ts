/**
 * Menos leituras do Firestore (01/12/2026): o cadastro da sede vale 15 minutos no navegador, e um contador
 * diz quantas leituras cada rota faz.
 */
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import {
  assuntoDaChave,
  assuntosInvalidados,
  estaFresco,
  invalidarDepoisDeSalvar,
  marcarBuscado,
  VALIDADE_MS,
} from "@/lib/cacheCadastro";
import { chaveDaAcao, chaveDeCampo, Medidor, rotaNormalizada, telaDoReferer } from "@/lib/medidorLeituras";
import { middleware } from "@/middleware";

describe("cache do cadastro", () => {
  it("só chave de cadastro entra; o que muda o dia fica de fora", () => {
    expect(assuntoDaChave("/api/tarefas?sede=x")).toBe("tarefas");
    expect(assuntoDaChave("/api/sedes")).toBe("sedes");
    expect(assuntoDaChave("/api/parametros?resolvidos=1&sede=x")).toBe("parametros");
    expect(assuntoDaChave("funcionarios-das-sedes:a,b?")).toBe("funcionarios");
    for (const k of ["/api/rotinas?data=2026-12-01&sede=x", "/api/execucoes?de=x", "/api/ausencias?data=x", "/api/servicos-eventuais?de=x", "/api/central-dia", "/api/tarefasx", null, 3])
      expect([k, assuntoDaChave(k)]).toEqual([k, null]);
  });

  it("escrita invalida o próprio assunto (e o de outro que ela grava); importação invalida tudo; o resto, nada", () => {
    expect(assuntosInvalidados("/api/tarefas")).toEqual(["tarefas"]);
    expect(assuntosInvalidados("/api/categorias/recalibrar")).toEqual(["tarefas"]); // muda o tempo das tarefas
    expect(assuntosInvalidados("/api/quadro-infra/vincular")).toEqual(["funcionarios"]); // grava a matrícula
    expect(assuntosInvalidados("/api/funcionarios/9a1b2c3d/transferir")).toEqual(["funcionarios"]);
    expect(assuntosInvalidados("/api/importar/aplicar")).toBe("todos");
    expect(assuntosInvalidados("/api/rotinas/gerar")).toEqual([]);
  });

  it("vale 15 minutos depois da busca; salvar esquece na hora, sem rebuscar o que está aberto", () => {
    const agora = 1_000_000;
    marcarBuscado("/api/locais?sede=s1", agora);
    marcarBuscado("/api/tarefas?sede=s1", agora);
    expect(estaFresco("/api/locais?sede=s1", agora + VALIDADE_MS - 1)).toBe(true);
    expect(estaFresco("/api/locais?sede=s1", agora + VALIDADE_MS)).toBe(false);
    expect(estaFresco("/api/nunca-buscada")).toBe(false);

    marcarBuscado("locais-das-sedes:a,b?", agora);
    invalidarDepoisDeSalvar("/api/locais/abc123def");
    expect(estaFresco("/api/locais?sede=s1", agora + 1)).toBe(false);
    expect(estaFresco("locais-das-sedes:a,b?", agora + 1)).toBe(false);
    expect(estaFresco("/api/tarefas?sede=s1", agora + 1)).toBe(true); // outro assunto fica
    invalidarDepoisDeSalvar("/api/rotinas/gerar");
    expect(estaFresco("/api/tarefas?sede=s1", agora + 1)).toBe(true);
    invalidarDepoisDeSalvar("/api/categorias/recalibrar");
    expect(estaFresco("/api/tarefas?sede=s1", agora + 1)).toBe(false);
  });
});

describe("contador de leituras", () => {
  it("rota sem id, e chave que o Firestore aceita", () => {
    expect(rotaNormalizada("/api/funcionarios/9a1b2c3d-1111-2222-3333-444455556666/transferir?x=1")).toBe("/api/funcionarios/:id/transferir");
    expect(rotaNormalizada("/api/rotinas/ri_2026-12-01_mi_x")).toBe("/api/rotinas/:id");
    expect(rotaNormalizada("/api/usuarios/fulano@christus.com.br")).toBe("/api/usuarios/:id"); // lista positiva
    expect(rotaNormalizada("/api/rotinas/pendentes")).toBe("/api/rotinas/pendentes");
    expect(rotaNormalizada("/rotinas")).toBe("outra");
    expect(rotaNormalizada("/api/tarefas")).toBe("/api/tarefas");
    expect(rotaNormalizada(null)).toBe("fora-de-requisicao");
    expect(chaveDeCampo("/api/central-dia")).toBe("api_central-dia");
    expect(telaDoReferer("http://x/rotinas?sede=s1", "http://x")).toBe("rotinas");
    expect(telaDoReferer("http://x/", "http://x")).toBe("inicio");
    expect(telaDoReferer("http://outro/rotinas", "http://x")).toBe("externo");
    expect(telaDoReferer(null, "http://x")).toBe("externo");
    expect(telaDoReferer("lixo", "http://x")).toBe("externo");
    expect(telaDoReferer("http://x/joao.souza@x.com", "http://x")).toBe("outra"); // lista fechada
    expect(telaDoReferer("http://x/tarefas/qualquer-coisa", "http://x")).toBe("tarefas");
    expect(chaveDaAcao("rotinas", "GET", "/api/tarefas")).toBe("rotinas__GET__api_tarefas");
    // Cabeçalho que não passou pelo middleware (caminho ".png"): o contador confere sozinho.
    expect(chaveDaAcao("x".repeat(2000), "INVENTADO", "/api/funcionarios/zz.png")).toBe("outra__-__api_funcionarios_id");
    expect(chaveDaAcao("rotinas", "GET", "/api/" + "a/".repeat(500)).length).toBeLessThan(80);
  });

  it("soma leituras e pedidos por ação, descarrega uma vez por minuto, e falha ao gravar não derruba nada", async () => {
    let t = 0;
    const gravar = vi.fn(async () => {});
    const m = new Medidor(gravar, () => t, 60_000, () => "2026-12-01");
    m.contar("rotinas__GET__api_tarefas", "tarefas", 572, "p1");
    m.contar("rotinas__GET__api_tarefas", "tarefas", 3, "p1"); // o mesmo pedido: conta um só
    m.contar("rotinas__GET__api_tarefas", "tarefas", 10, "p2");
    m.contar("inicio__GET__api_central-dia", "modelos_rotina", 633, "p3");
    m.contar("x", "y", 0, "p4"); // nada lido, nada conta
    await m.talvezDescarregar();
    expect(gravar).not.toHaveBeenCalled(); // ainda dentro do minuto
    t = 60_000;
    await m.talvezDescarregar();
    expect(gravar).toHaveBeenCalledWith(
      "2026-12-01",
      { rotinas__GET__api_tarefas: { leituras: 585, pedidos: 2 }, "inicio__GET__api_central-dia": { leituras: 633, pedidos: 1 } },
      { tarefas: 585, modelos_rotina: 633 },
    );
    t = 200_000;
    await m.talvezDescarregar();
    expect(gravar).toHaveBeenCalledTimes(1); // sem nada novo, não grava
    // Teto de ações distintas: caminho forjado não incha o documento do dia.
    const cheio = new Medidor(gravar, () => 0, 0, () => "d");
    for (let i = 0; i < 400; i++) cheio.contar(`a${i}`, "t", 1);
    await cheio.talvezDescarregar();
    const acoesCheio = (gravar.mock.calls.at(-1) as unknown[])[1] as Record<string, { leituras: number }>;
    expect(Object.keys(acoesCheio)).toHaveLength(301);
    expect(acoesCheio.outras.leituras).toBe(100);
    const quebra = new Medidor(async () => { throw new Error("banco fora"); }, () => 0, 0);
    quebra.contar("a", "b", 1);
    await expect(quebra.talvezDescarregar()).resolves.toBeUndefined();
  });

  it("o middleware põe tela, método, rota e pedido nos cabeçalhos, por cima do que o cliente mandou", () => {
    const pedido = new NextRequest("http://x/api/chromos/resumo", { headers: { "x-rota": "/api/mentira", "x-tela": "mentira", "x-req": "fixo" } });
    const r = middleware(pedido);
    expect(r.headers.get("x-middleware-request-x-rota")).toBe("/api/chromos/resumo");
    expect(r.headers.get("x-middleware-request-x-tela")).toBe("externo");
    expect(r.headers.get("x-middleware-request-x-metodo")).toBe("GET");
    expect(r.headers.get("x-middleware-request-x-req")).not.toBe("fixo");
    const daAgenda = middleware(new NextRequest("http://x/api/tarefas?sede=s", { headers: { referer: "http://x/rotinas?sede=s", cookie: "rf_sessao=x" } }));
    expect(daAgenda.headers.get("x-middleware-request-x-tela")).toBe("rotinas");
  });
});

describe("ausências: só as que alcançam a data", () => {
  it("mesma resposta de antes; e sem o índice novo, cai na sede inteira", async () => {
    const { reiniciarBanco, MemoryDataSource } = await import("@/lib/memoryStore");
    const { getDataSource } = await import("@/lib/datasource");
    const { getAusencias } = await import("@/services/ausenciasService");
    reiniciarBanco();
    const d = await getDataSource();
    const aus = (id: string, sede_id: string, data_inicio: string, data_fim: string) =>
      d.criar("ausencias", { id, funcionario_id: `f-${id}`, sede_id, tipo: "falta", data_inicio, data_fim, observacao: "", criado_em: "", atualizado_em: "" } as never);
    await aus("acabou", "s1", "2026-11-01", "2026-11-20");
    await aus("em-curso", "s1", "2026-11-25", "2026-12-05");
    await aus("hoje", "s1", "2026-12-01", "2026-12-01");
    await aus("depois", "s1", "2026-12-10", "2026-12-12");
    await aus("outra-sede", "s2", "2026-12-01", "2026-12-01");
    const ids = (xs: { id: string }[]) => xs.map((x) => x.id).sort();
    expect(ids(await getAusencias({ data: "2026-12-01", sedeId: "s1" }))).toEqual(["em-curso", "hoje"]);
    expect(ids(await getAusencias({ de: "2026-11-30", ate: "2026-12-10", sedeId: "s1" }))).toEqual(["depois", "em-curso", "hoje"]);
    expect(ids(await getAusencias({ data: "2026-12-01" }))).toEqual(["em-curso", "hoje", "outra-sede"]);
    expect(ids(await getAusencias({ sedeId: "s1" }))).toEqual(["acabou", "depois", "em-curso", "hoje"]); // tela de Ausências: todas
    // Índice sede_id + data_fim ainda não publicado: a consulta composta falha e vale a sede inteira, filtrada.
    const original = MemoryDataSource.prototype.consultar;
    const espiao = vi.spyOn(MemoryDataSource.prototype, "consultar").mockImplementation(async function (this: never, t: never, c: { campo: string }[], o?: never) {
      if (c.length === 2 && c[1].campo === "data_fim") throw new Error("FAILED_PRECONDITION: The query requires an index");
      return original.call(this, t, c as never, o);
    } as never);
    expect(ids(await getAusencias({ data: "2026-12-01", sedeId: "s1" }))).toEqual(["em-curso", "hoje"]);
    espiao.mockRestore();
  });
});

describe("o dia mudou? (a Agenda pergunta antes de reler)", () => {
  it("toda gravação de bloco e realizado leva atualizado_em; a pergunta vê criação, edição e exclusão", async () => {
    const { reiniciarBanco } = await import("@/lib/memoryStore");
    const { getDataSource } = await import("@/lib/datasource");
    const { mudouODia } = await import("@/services/rotinasService");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
    reiniciarBanco();
    const d = await getDataSource();
    const DIA = "2026-12-01";
    for (const r of await d.listar("rotinas_planejadas")) await d.excluir("rotinas_planejadas", r.id);
    const base = { data: DIA, funcionario_id: "christus_f1", sede_id: "s1", tarefa_id: "t", local_id: "l", inicio_planejado: "07:00", fim_planejado: "07:30", tempo_previsto_min: 30, tempo_visual_min: 30, blocos_ocupados: 1, status: "planejada" as const, observacao: "", supervisor_id: "", criado_em: "", atualizado_em: "" };
    await d.criar("rotinas_planejadas", { ...base, id: "b1" });
    await d.criar("rotinas_planejadas", { ...base, id: "b2" });
    expect((await d.obter("rotinas_planejadas", "b1"))?.atualizado_em).toBe("2026-12-01T12:00:00.000Z"); // carimbado
    const lido = "2026-12-01T12:00:01.000Z";
    vi.setSystemTime(new Date("2026-12-01T12:05:00Z"));
    expect(await mudouODia("s1", DIA, lido, 2, 0)).toBe(false); // nada mudou
    expect(await mudouODia("s1", DIA, lido, 3, 0)).toBe(true); // a tela tinha outra contagem
    // Edição sem carimbo explícito (como o remanejo que cede a tarefa): o decorator carimba.
    await d.atualizarSe("rotinas_planejadas", "b1", () => true, { status: "remanejada" });
    expect(await mudouODia("s1", DIA, lido, 2, 0)).toBe(true);
    // Exclusão: a contagem muda.
    expect(await mudouODia("s1", DIA, "2026-12-01T12:06:00.000Z", 2, 0)).toBe(false);
    await d.excluir("rotinas_planejadas", "b2");
    expect(await mudouODia("s1", DIA, "2026-12-01T12:06:00.000Z", 2, 0)).toBe(true);
    // Realizado lançado em lote, sem carimbo: aparece.
    await d.gravarLote([{ tipo: "criar", tabela: "execucoes_realizadas", registro: { id: "e1", rotina_id: "b1", sede_id: "s1", data_execucao: DIA, status_realizado: "conforme_planejado", criado_em: "", atualizado_em: "" } as never }]);
    expect(await mudouODia("s1", DIA, "2026-12-01T12:06:00.000Z", 1, 0)).toBe(true);
    // Outra sede não conta.
    expect(await mudouODia("s2", DIA, "2026-12-01T12:06:00.000Z", 0, 0)).toBe(false);
    vi.useRealTimers();
  });

  it("a rota responde só no escopo de quem pergunta, e na dúvida diz que mudou", async () => {
    const { reiniciarBanco } = await import("@/lib/memoryStore");
    reiniciarBanco();
    const sessaoAtual = { valor: null as unknown };
    vi.doMock("@/lib/session", () => ({ obterSessao: async () => sessaoAtual.valor, gravarSessao: async () => {} }));
    vi.resetModules();
    const { GET } = await import("@/app/api/rotinas/mudou/route");
    const pedir = (q: string) => GET(new Request(`http://x/api/rotinas/mudou?${q}`));
    expect((await pedir("sede=christus_dt&data=2026-12-01&desde=2026-12-01T00:00:00Z&nr=0&ne=0")).status).toBe(401);
    sessaoAtual.valor = { id: "c", nome: "C", email: "c@x.com", perfil: "coordenador", sede_id: "christus_dt", sedes: ["christus_dt"] };
    expect(await (await pedir("sede=christus_dt&data=2026-13-40&desde=x&nr=0&ne=0")).json()).toMatchObject({ mudou: true });
    expect(Date.parse((await (await pedir("")).json()).agora)).toBeGreaterThan(0); // só o relógio
    expect((await pedir("sede=christus_dt&data=2026-12-01&desde=2026-12-01T00:00:00Z&nr=0&ne=0")).status).toBe(200);
    vi.doUnmock("@/lib/session");
  });
});

describe("Agenda: perguntar antes de reler (lib/agendaMudou)", () => {
  it("o relógio do servidor vem ANTES da leitura; relógio que falhou deixa sem marca", async () => {
    const { lerComHora } = await import("@/lib/agendaMudou");
    const ordem: string[] = [];
    const r = await lerComHora(
      async () => (ordem.push("ler"), [1, 2]),
      async () => (ordem.push("relogio"), "2026-12-01T12:00:10.000Z"),
    );
    expect(ordem).toEqual(["relogio", "ler"]);
    expect(r).toEqual({ dado: [1, 2], desde: "2026-12-01T12:00:05.000Z" }); // 5 s de folga
    const semRelogio = await lerComHora(async () => "x", async () => { throw new Error("rede"); });
    expect(semRelogio).toEqual({ dado: "x", desde: null });
  });

  it("na volta: sem marca relê; pergunta que falha relê; mudou relê; igual não relê e anda a marca", async () => {
    const { aoVoltarNaAgenda } = await import("@/lib/agendaMudou");
    const caso = async (desde: string | null, perguntar: () => Promise<{ mudou: boolean; agora: string }>) => {
      const reler = vi.fn();
      const avancar = vi.fn();
      const r = await aoVoltarNaAgenda({ desde, perguntar, reler, avancar });
      return { r, releu: reler.mock.calls.length, avancou: avancar.mock.calls[0]?.[0] };
    };
    const agora = "2026-12-01T12:10:00.000Z";
    expect(await caso(null, async () => ({ mudou: false, agora }))).toEqual({ r: "releu", releu: 1, avancou: undefined });
    expect(await caso("2026-12-01T12:00:00.000Z", async () => { throw new Error("rede"); })).toEqual({ r: "releu", releu: 1, avancou: undefined });
    expect(await caso("2026-12-01T12:00:00.000Z", async () => ({ mudou: true, agora }))).toEqual({ r: "releu", releu: 1, avancou: undefined });
    expect(await caso("2026-12-01T12:00:00.000Z", async () => ({ mudou: false, agora }))).toEqual({ r: "igual", releu: 0, avancou: "2026-12-01T12:09:55.000Z" });
  });

  it("carimbo é sempre a hora da gravação: serviço que manda hora velha (operação longa) não escapa", async () => {
    const { reiniciarBanco } = await import("@/lib/memoryStore");
    const { getDataSource } = await import("@/lib/datasource");
    const { mudouODia } = await import("@/services/rotinasService");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
    reiniciarBanco();
    const d = await getDataSource();
    for (const r of await d.listar("rotinas_planejadas")) await d.excluir("rotinas_planejadas", r.id);
    await d.criar("rotinas_planejadas", { id: "b1", data: "2026-12-01", funcionario_id: "fA", sede_id: "s1", tarefa_id: "t", local_id: "l", inicio_planejado: "07:00", fim_planejado: "07:30", tempo_previsto_min: 30, tempo_visual_min: 30, blocos_ocupados: 1, status: "planejada", observacao: "", supervisor_id: "", criado_em: "", atualizado_em: "2020-01-01T00:00:00.000Z" });
    expect((await d.obter("rotinas_planejadas", "b1"))?.atualizado_em).toBe("2026-12-01T12:00:00.000Z");
    // A tela perguntou às 12:00:01; a operação começou às 12:00:00 e grava às 12:00:05 com a hora do começo.
    vi.setSystemTime(new Date("2026-12-01T12:00:05Z"));
    await d.atualizar("rotinas_planejadas", "b1", { funcionario_id: "fB", atualizado_em: "2026-12-01T12:00:00.000Z" });
    expect(await mudouODia("s1", "2026-12-01", "2026-12-01T12:00:01.000Z", 1, 0)).toBe(true);
    vi.useRealTimers();
  });
});

describe("pôr tarefa na agenda: só os blocos da pessoa (medição de 02 a 15/12/2026)", () => {
  it("não lê o dia da rede; o choque com bloco dela, em qualquer sede, continua recusando", async () => {
    const { reiniciarBanco, MemoryDataSource } = await import("@/lib/memoryStore");
    const { getDataSource } = await import("@/lib/datasource");
    const { createRotina } = await import("@/services/rotinasService");
    const { funcionario, local, tarefa } = await import("./fixtures");
    reiniciarBanco();
    const d = await getDataSource();
    const sede = await d.obter("sedes", "christus_dt");
    for (const id of ["s1", "s2"]) await d.criar("sedes", { ...sede!, id, nome_sede: id });
    await d.criar("funcionarios", funcionario({ id: "f1", nome: "Pessoa 1", sede_id: "s1" }));
    await d.criar("funcionarios", funcionario({ id: "f2", nome: "Pessoa 2", sede_id: "s1" }));
    for (const s of ["s1", "s2"]) {
      await d.criar("locais", local({ id: `l-${s}`, sede_id: s }));
      await d.criar("tarefas", tarefa({ id: `t-${s}`, local_id: `l-${s}`, sede_id: s }));
    }
    const DIA = "2026-12-15"; // terça
    const bloco = (id: string, funcionario_id: string, sede_id: string, inicio: string, fim: string) =>
      d.criar("rotinas_planejadas", {
        id, data: DIA, funcionario_id, sede_id, tarefa_id: `t-${sede_id}`, local_id: `l-${sede_id}`, inicio_planejado: inicio, fim_planejado: fim,
        tempo_previsto_min: 30, tempo_visual_min: 30, blocos_ocupados: 1, status: "planejada", observacao: "", supervisor_id: "u", criado_em: "", atualizado_em: "",
      });
    await bloco("outra-pessoa", "f2", "s1", "08:00", "08:30");
    await bloco("dela-em-outra-sede", "f1", "s2", "09:00", "09:30");
    const espiao = vi.spyOn(MemoryDataSource.prototype, "consultar");
    const pedido = (inicio: string) => createRotina({ data: DIA, funcionario_id: "f1", tarefa_id: "t-s1", inicio_planejado: inicio } as never, "t@t.com");
    await pedido("08:00"); // a outra pessoa no mesmo horário não atrapalha
    await expect(pedido("09:00")).rejects.toThrow(); // o bloco dela, mesmo em outra sede, choca
    const doDia = espiao.mock.calls.filter(([t]) => t === "rotinas_planejadas").map(([, c]) => (c as { campo: string }[]).map((x) => x.campo).sort().join("+"));
    espiao.mockRestore();
    expect(doDia.length).toBeGreaterThan(0);
    expect(doDia.every((c) => c === "data+funcionario_id")).toBe(true);
  });
});
