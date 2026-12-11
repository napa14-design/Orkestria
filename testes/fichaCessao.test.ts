/**
 * Ficha impressa × cessão (11/12/2026): a pessoa cedida é da equipe do destino na janela — a ficha
 * dela sai lá, só com o que a cessão cobre; na origem, o que cai na janela do empréstimo não sai
 * na ficha dela (é de quem cobrir). Pedido da coordenação da UniBenfica: as novatas emprestadas do
 * colégio precisam assinar a ficha da sede onde estão trabalhando.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { getDataSource } from "@/lib/datasource";
import { reiniciarBanco } from "@/lib/memoryStore";
import { montarEntradas } from "@/services/fichaPdf";
import type { RotinaPlanejada } from "@/types";
import { funcionario, local, tarefa } from "./fixtures";

const O = "s-o";
const D = "s-d";
const DIA = "2026-10-20";
const ds = () => getDataSource();

let n = 0;
async function cessao(extra: Record<string, unknown> = {}) {
  return (await ds()).criar("servicos_eventuais", {
    id: `c${n++}`, sede_id: O, funcionario_id: "fo1", local_id: "", categoria_id: "apoio_outro_setor", data: DIA,
    tipo: "eventual", descricao: "Cedido(a)", inicio: "08:00", fim: "12:00", tempo_min: 0, observacao: "", supervisor_id: "co",
    exigencia: "nao_sei", libera_rota: true, sede_destino_id: D, criado_em: "", atualizado_em: "", ...extra,
  } as never);
}
async function bloco(id: string, funcionario_id: string, sede_id: string, inicio: string, fim: string, extra: Partial<RotinaPlanejada> = {}) {
  return (await ds()).criar("rotinas_planejadas", {
    id, data: DIA, funcionario_id, sede_id, tarefa_id: `t-${sede_id}`, local_id: `l-${sede_id}`, inicio_planejado: inicio, fim_planejado: fim,
    tempo_previsto_min: 30, tempo_visual_min: 30, blocos_ocupados: 1, status: "planejada", observacao: "", supervisor_id: "u",
    criado_em: "", atualizado_em: "", ...extra,
  });
}
/** Horários das linhas da ficha de cada pessoa na sede: { "Pessoa fo1": ["08:00", …] }. */
async function fichas(sede: string) {
  const out: Record<string, string[]> = {};
  for (const e of await montarEntradas(sede, [DIA])) out[e.nome] = [...(out[e.nome] ?? []), ...e.tarefas.map((t) => t.ini)];
  return out;
}

beforeEach(async () => {
  reiniciarBanco();
  const d = await ds();
  const sede = await d.obter("sedes", "christus_dt");
  for (const [id, nome] of [[O, "Colégio"], [D, "Unidade"]]) await d.criar("sedes", { ...sede!, id, nome_sede: nome });
  for (const [id, sede_id] of [["fo1", O], ["fo2", O], ["fd1", D]] as const)
    await d.criar("funcionarios", funcionario({ id, nome: `Pessoa ${id}`, sede_id, matricula: `m-${id}`, empresa: "Firma" }));
  for (const s of [O, D]) {
    await d.criar("locais", local({ id: `l-${s}`, sede_id: s }));
    await d.criar("tarefas", tarefa({ id: `t-${s}`, nome_tarefa: `Tarefa ${s}`, local_id: `l-${s}`, sede_id: s }));
  }
});

describe("Ficha no destino", () => {
  it("F1: a cedida sai na ficha do destino, só com os blocos inteiros dentro da janela", async () => {
    await cessao();
    await bloco("d1", "fo1", D, "08:00", "08:30");
    await bloco("d2", "fo1", D, "11:30", "12:30"); // passa do fim da janela
    await bloco("d3", "fd1", D, "08:00", "08:30");
    expect(await fichas(D)).toEqual({ "Pessoa fo1": ["08:00"], "Pessoa fd1": ["08:00"] });
  });

  it("F2: sem cessão (devolvida, tomada de volta, de outra sede) não sai", async () => {
    await bloco("d1", "fo1", D, "08:00", "08:30");
    await cessao({ funcionario_id: "fo2", sede_destino_id: "s-x" }); // cessão dela para outra sede
    await bloco("d2", "fo2", D, "08:00", "08:30");
    expect(await fichas(D)).toEqual({});
  });

  it("F3: cessão de outro dia, ou gravada por uma sede que não é a da pessoa, não vale", async () => {
    await cessao({ data: "2026-10-21" });
    await cessao({ funcionario_id: "fo2", sede_id: D });
    await bloco("d1", "fo1", D, "08:00", "08:30");
    await bloco("d2", "fo2", D, "08:00", "08:30");
    expect(await fichas(D)).toEqual({});
  });

  it("F4: cedida ausente, transferida ou desligada no dia não sai", async () => {
    await cessao();
    await cessao({ funcionario_id: "fo2" });
    await bloco("d1", "fo1", D, "08:00", "08:30");
    await bloco("d2", "fo2", D, "08:00", "08:30");
    const d = await ds();
    await d.criar("ausencias", { id: "a1", funcionario_id: "fo1", sede_id: O, data_inicio: DIA, data_fim: DIA, tipo: "falta", observacao: "", criado_em: "", atualizado_em: "" } as never);
    await d.atualizar("funcionarios", "fo2", { desligado_em: DIA });
    expect(await fichas(D)).toEqual({});
  });

  it("F5: a ficha leva só o nome — nada do RH", async () => {
    await cessao();
    await bloco("d1", "fo1", D, "08:00", "08:30");
    const [e] = await montarEntradas(D, [DIA]);
    expect(Object.keys(e).sort()).toEqual(["dataBR", "epis", "nome", "pagina", "paginas", "qr", "sedeNome", "tarefas"]);
    expect(JSON.stringify(e)).not.toContain("m-fo1");
  });
});

describe("Ficha na origem", () => {
  it("F6: o que cai na janela do empréstimo sai da ficha dela; o resto fica", async () => {
    await cessao();
    await bloco("o1", "fo1", O, "07:00", "07:30");
    await bloco("o2", "fo1", O, "09:00", "09:30");
    await bloco("o3", "fo1", O, "11:45", "12:15"); // encosta na janela: é dela só em parte, sai
    await bloco("o4", "fo1", O, "13:00", "13:30");
    expect(await fichas(O)).toEqual({ "Pessoa fo1": ["07:00", "13:00"] });
  });

  it("F7: empréstimo para unidade fora do sistema (sem destino) também tira a janela", async () => {
    await cessao({ sede_destino_id: undefined });
    await bloco("o1", "fo1", O, "09:00", "09:30");
    await bloco("o2", "fo1", O, "13:00", "13:30");
    expect(await fichas(O)).toEqual({ "Pessoa fo1": ["13:00"] });
  });

  it("F9: empréstimo antigo gravado por outra sede (de quando a pessoa era de lá) não esconde blocos daqui", async () => {
    await cessao({ sede_id: D, sede_destino_id: "s-x" });
    await bloco("o1", "fo1", O, "09:00", "09:30");
    expect(await fichas(O)).toEqual({ "Pessoa fo1": ["09:00"] });
  });

  it("F8: controle — sem empréstimo, a ficha da origem sai inteira", async () => {
    await bloco("o1", "fo1", O, "09:00", "09:30");
    expect(await fichas(O)).toEqual({ "Pessoa fo1": ["09:00"] });
  });
});
