"use client";

/**
 * Emprestar uma pessoa a outra unidade (24/11/2026, decisão do dono: sai da atividade adicional e
 * vem para o "Remanejo entre sedes"). É um lançamento de "Apoio a outro setor" com `libera_rota`:
 * as horas contam como apoio, as críticas do horário passam sozinhas para outra pessoa, e a
 * Central propõe as demais. Não é ausência: não entra em Ausências nem conta como falta.
 * Coordenador vê e lança só nas sedes dele (o servidor confere de novo); administrador, em todas.
 *
 * Cessão (09/12/2026): emprestada a uma SEDE do sistema, a pessoa aparece na agenda de lá na janela
 * e recebe tarefa. E quem opera a sede que precisa pode PEDIR a pessoa de outra sede ("Pedir de
 * outra sede"): já fica com ela, e a sede de origem vê o aviso na agenda e pode tomar de volta.
 */
import { useMemo, useState } from "react";
import useSWR from "swr";
import Modal from "@/components/Modal";
import SeletorSede from "@/components/SeletorSede";
import { useSessao } from "@/components/SessaoContexto";
import { CATEGORIA_APOIO_OUTRO_SETOR } from "@/lib/calculations";
import { apiDelete, apiPost, ErroApi, fetcher } from "@/lib/clientApi";
import { formatarDataBR, hhmmParaMin, hojeISO, somarDias } from "@/lib/dateUtils";
import { podeEscrever } from "@/lib/permissions";
import { sedeDaTela } from "@/lib/sedeDaTela";
import type { FuncionarioNaAgenda } from "@/lib/emprestimo";
import type { Ausencia, Funcionario, Sede, ServicoEventual } from "@/types";

type Candidato = { id: string; nome: string; entrada: string; saida: string };

const DESTINO_LIVRE = "outra";
const vazio = { pessoa: "", de: "", ate: "", inicio: "", fim: "", destino: "", destinoTexto: "", origem: "" };

export default function EmprestimosEntreSedes() {
  const sessao = useSessao();
  const [sedeEscolhida, setSedeEscolhida] = useState("");
  const [form, setForm] = useState({ ...vazio, de: hojeISO() });
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<ServicoEventual | null>(null);
  const [modo, setModo] = useState<"emprestar" | "pedir">("emprestar");
  const pedir = modo === "pedir";

  const { data: sedes } = useSWR<Sede[]>("/api/sedes", fetcher);
  // A rede inteira (só id e nome): /api/sedes traz só as do escopo, e o coordenador de uma sede só
  // não teria de onde pedir nem para onde emprestar.
  const { data: rede } = useSWR<Pick<Sede, "id" | "nome_sede">[]>("/api/cessoes/sedes", fetcher);
  const sedeId = sedeDaTela(sedes, sedeEscolhida, null);
  const { data: funcionarios } = useSWR<Funcionario[]>(sedeId ? `/api/funcionarios?sede=${sedeId}` : null, fetcher);
  // Hoje em diante, um mês: o que ainda importa para a operação.
  const ate = somarDias(hojeISO(), 31);
  const { data: eventuais, mutate } = useSWR<ServicoEventual[]>(
    sedeId ? `/api/servicos-eventuais?de=${hojeISO()}&ate=${ate}&sede=${sedeId}` : null,
    fetcher,
  );

  // Pedir: a lista vem da sede de origem escolhida, só nome e horário.
  const { data: candidatos } = useSWR<Candidato[]>(pedir && form.origem ? `/api/cessoes/candidatos?sede=${form.origem}` : null, fetcher);
  // Recebidas nos próximos 7 dias, para "Devolver".
  const { data: recebidas, mutate: mutateRecebidas } = useSWR<{ cedidas: FuncionarioNaAgenda[] }>(
    sedeId ? `/api/cessoes/recebidos?sede=${sedeId}&de=${hojeISO()}&ate=${somarDias(hojeISO(), 6)}` : null,
    fetcher,
  );
  const [devolvendo, setDevolvendo] = useState("");
  // "Assume a rota de" (11/12/2026): só no pedido, e só se alguém daqui está ausente no período.
  // null = automático (com uma ausente só, já vem ela); "" = ninguém, escolhido.
  const [assume, setAssume] = useState<string | null>(null);
  const fimDoPeriodo = form.ate && form.ate >= form.de ? form.ate : form.de;
  const { data: ausencias } = useSWR<Ausencia[]>(
    pedir && sedeId && form.de ? `/api/ausencias?sede=${sedeId}&de=${form.de}&ate=${fimDoPeriodo}` : null,
    fetcher,
  );

  const pessoas = useMemo(
    () =>
      pedir
        ? candidatos ?? []
        : (funcionarios ?? []).filter((f) => f.ativo !== false && !f.desligado_em).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [funcionarios, candidatos, pedir],
  );
  const nomeDe = useMemo(() => new Map((funcionarios ?? []).map((f) => [f.id, f.nome])), [funcionarios]);
  const ausentesNoPeriodo = useMemo(() => {
    const ids = new Set((ausencias ?? []).filter((a) => a.data_inicio <= fimDoPeriodo && form.de <= a.data_fim).map((a) => a.funcionario_id));
    return (funcionarios ?? [])
      .filter((f) => ids.has(f.id) && f.ativo !== false && !f.desligado_em)
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [ausencias, funcionarios, form.de, fimDoPeriodo]);
  // A escolha só vale enquanto a pessoa está na lista: mudar o período pode tirá-la, e a tela
  // mostraria uma coisa ("Ninguém") enquanto o pedido levaria outra (auditoria, 11/12/2026).
  const escolhida = assume === "" || ausentesNoPeriodo.some((f) => f.id === assume) ? assume : null;
  const assumeFinal = !pedir ? "" : escolhida ?? (ausentesNoPeriodo.length === 1 ? ausentesNoPeriodo[0].id : "");
  const emprestimos = useMemo(
    () => (eventuais ?? []).filter((e) => e.libera_rota).sort((a, b) => a.data.localeCompare(b.data) || a.inicio.localeCompare(b.inicio)),
    [eventuais],
  );

  if (!sessao || !podeEscrever(sessao)) return null;

  function escolherPessoa(id: string) {
    const f = pessoas.find((p) => p.id === id);
    // Preenche com a jornada dela; para só parte do dia, é só mudar.
    setForm((s) => ({ ...s, pessoa: id, inicio: s.inicio || f?.entrada || "", fim: s.fim || f?.saida || "" }));
  }

  const destinoFinal = pedir
    ? (rede ?? []).find((s) => s.id === sedeId)?.nome_sede ?? ""
    : form.destino === DESTINO_LIVRE
      ? form.destinoTexto.trim()
      : (rede ?? []).find((s) => s.id === form.destino)?.nome_sede ?? "";
  // Para uma sede do sistema é cessão: a pessoa aparece na agenda de lá.
  const sedeDestino = pedir ? sedeId : form.destino && form.destino !== DESTINO_LIVRE ? form.destino : "";

  async function emprestar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setFeito("");
    if (pedir && !form.origem) return setErro("Escolha de qual sede vem a pessoa.");
    if (!form.pessoa) return setErro("Escolha a pessoa.");
    if (!form.de) return setErro("Escolha o dia.");
    if (form.ate && form.ate < form.de) return setErro("O “até” precisa ser depois do início.");
    if (!(hhmmParaMin(form.fim) > hhmmParaMin(form.inicio))) return setErro("Informe início e fim, com o fim depois do início.");
    if (!destinoFinal) return setErro("Diga para onde a pessoa vai.");
    setSalvando(true);
    try {
      const r = await apiPost<{ dias?: number; remanejos?: string[]; remanejadas_na_origem?: number; rota_assumida?: number }>("/api/servicos-eventuais", {
        sede_id: pedir ? form.origem : sedeId,
        funcionario_id: form.pessoa,
        local_id: "",
        categoria_id: CATEGORIA_APOIO_OUTRO_SETOR,
        data: form.de,
        tipo: "eventual",
        descricao: `Emprestado(a) para ${destinoFinal}`,
        inicio: form.inicio,
        fim: form.fim,
        tempo_min: hhmmParaMin(form.fim) - hhmmParaMin(form.inicio),
        observacao: "",
        exigencia: "nao_sei",
        libera_rota: true,
        ...(sedeDestino ? { sede_destino_id: sedeDestino } : {}),
        ...(assumeFinal ? { assume_rota_de: assumeFinal } : {}),
        ate: form.ate || undefined,
      });
      const dias = r?.dias ?? 1;
      const passadas = r?.remanejadas_na_origem ?? r?.remanejos?.length ?? 0;
      const quem = pessoas.find((p) => p.id === form.pessoa)?.nome ?? "Pessoa";
      const titular = assumeFinal ? nomeDe.get(assumeFinal) ?? "a ausente" : "";
      const rota = !titular
        ? ""
        : (r?.rota_assumida ? ` ${r.rota_assumida} tarefa(s) de ${titular} já passaram para ${quem}.` : "") +
          ` Nos dias em que ${titular} estiver ausente, a rota dela no horário passa para ${quem} ao gerar o dia.`;
      setFeito(
        pedir
          ? `${quem} está com esta sede${dias > 1 ? ` em ${dias} dias` : ""}, ${form.inicio}–${form.fim}. Já aparece na agenda daqui; a sede de origem vê o aviso.${rota}`
          : `${quem} emprestado(a)${dias > 1 ? ` em ${dias} dias` : ""}. ` +
              (passadas ? `${passadas} tarefa(s) crítica(s) passaram para outra pessoa. ` : "") +
              "As demais do horário aparecem na Central do dia.",
      );
      setForm({ ...vazio, de: form.de, origem: form.origem });
      setAssume(null);
      await Promise.all([mutate(), mutateRecebidas()]);
    } catch (err) {
      setErro(err instanceof ErroApi ? err.message : "Não foi possível registrar o empréstimo.");
    } finally {
      setSalvando(false);
    }
  }

  async function devolver(c: NonNullable<FuncionarioNaAgenda["cedida"]>, funcionarioId: string) {
    setDevolvendo(c.cessao_id);
    setErro("");
    try {
      await apiPost("/api/cessoes/encerrar", { funcionario_id: funcionarioId, sede_destino_id: sedeId, a_partir_de: c.data, so_o_dia: true });
      await mutateRecebidas();
    } catch (err) {
      setErro(err instanceof ErroApi ? err.message : "Não foi possível devolver.");
    } finally {
      setDevolvendo("");
    }
  }

  async function excluir() {
    if (!excluindo) return;
    try {
      // Cessão: pelo mesmo caminho do "Tomar de volta" da agenda — só aquele dia, e o de hoje já
      // começado é cortado agora (apagar inteiro liberava "feita" falso na origem).
      if (excluindo.sede_destino_id)
        await apiPost("/api/cessoes/encerrar", {
          funcionario_id: excluindo.funcionario_id,
          sede_destino_id: excluindo.sede_destino_id,
          a_partir_de: excluindo.data,
          so_o_dia: true,
        });
      else await apiDelete(`/api/servicos-eventuais/${excluindo.id}`);
      await mutate();
    } catch (err) {
      setErro(err instanceof ErroApi ? err.message : "Não foi possível excluir.");
    } finally {
      setExcluindo(null);
    }
  }

  return (
    <section className="painel" style={{ padding: 16, display: "grid", gap: 12, marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap", justifyContent: "space-between" }}>
        <div>
          <h2 style={{ fontSize: 18, margin: 0 }}>{pedir ? "Pedir uma pessoa de outra sede" : "Emprestar uma pessoa a outra unidade"}</h2>
          <p style={{ color: "var(--tinta-2)", margin: "2px 0 0", fontSize: 13 }}>
            {pedir
              ? "Ela fica com esta sede no horário e já pode receber tarefa na agenda daqui. A sede dela é avisada e pode tomar de volta."
              : "Ela sai da rota no horário: as tarefas críticas passam sozinhas para outra pessoa e a Central propõe as demais. As horas contam como apoio. Não é ausência."}
          </p>
          <div role="group" aria-label="O que fazer" style={{ display: "flex", gap: 6, marginTop: 8 }}>
            {(["emprestar", "pedir"] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`btn btn-mini ${modo === m ? "btn-primario" : "btn-fantasma"}`}
                aria-pressed={modo === m}
                onClick={() => {
                  setModo(m);
                  setAssume(null);
                  setForm({ ...vazio, de: form.de });
                  setErro("");
                  setFeito("");
                }}
              >
                {m === "emprestar" ? "Emprestar daqui" : "Pedir de outra sede"}
              </button>
            ))}
          </div>
        </div>
        <SeletorSede sedes={sedes ?? []} valor={sedeId} aoMudar={(id) => { setSedeEscolhida(id); setAssume(null); setForm({ ...vazio, de: form.de }); }} />
      </div>

      <form onSubmit={emprestar} style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", alignItems: "end" }}>
        {pedir && (
          <label className="campo">
            <span className="rotulo">De qual sede *</span>
            <select value={form.origem} onChange={(e) => setForm({ ...form, origem: e.target.value, pessoa: "", inicio: "", fim: "" })}>
              <option value="">Escolha…</option>
              {(rede ?? []).filter((s) => s.id !== sedeId).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome_sede}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="campo">
          <span className="rotulo">Pessoa *</span>
          <select value={form.pessoa} onChange={(e) => escolherPessoa(e.target.value)}>
            <option value="">Escolha…</option>
            {pessoas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
        {!pedir && (<label className="campo">
          <span className="rotulo">Para onde *</span>
          <select value={form.destino} onChange={(e) => setForm({ ...form, destino: e.target.value })}>
            <option value="">Escolha…</option>
            {(rede ?? []).filter((s) => s.id !== sedeId).map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome_sede}
              </option>
            ))}
            <option value={DESTINO_LIVRE}>Outra unidade (escrever)…</option>
          </select>
        </label>)}
        {!pedir && form.destino === DESTINO_LIVRE && (
          <label className="campo">
            <span className="rotulo">Qual unidade *</span>
            <input type="text" value={form.destinoTexto} placeholder="Ex.: Aldeota" onChange={(e) => setForm({ ...form, destinoTexto: e.target.value })} />
          </label>
        )}
        <label className="campo">
          <span className="rotulo">Dia *</span>
          <input type="date" value={form.de} onChange={(e) => setForm({ ...form, de: e.target.value })} />
        </label>
        <label className="campo">
          <span className="rotulo">Até (opcional)</span>
          <input type="date" value={form.ate} min={form.de} onChange={(e) => setForm({ ...form, ate: e.target.value })} />
        </label>
        <label className="campo">
          <span className="rotulo">Início *</span>
          <input type="time" value={form.inicio} onChange={(e) => setForm({ ...form, inicio: e.target.value })} />
        </label>
        <label className="campo">
          <span className="rotulo">Fim *</span>
          <input type="time" value={form.fim} onChange={(e) => setForm({ ...form, fim: e.target.value })} />
        </label>
        {pedir && ausentesNoPeriodo.length > 0 && (
          <label className="campo">
            <span className="rotulo">Assume a rota de</span>
            <select value={assumeFinal} onChange={(e) => setAssume(e.target.value)}>
              <option value="">Ninguém (só a cessão)</option>
              {ausentesNoPeriodo.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="submit" className="btn btn-primario" disabled={salvando || !sedeId}>
          {salvando ? "Registrando…" : pedir ? "Pedir" : "Emprestar"}
        </button>
      </form>
      <p style={{ margin: 0, fontSize: 11, color: "var(--tinta-3)" }}>
        Com “Até”, vale o mesmo horário em cada dia de trabalho da pessoa (pula folga e feriado). O horário vem da jornada dela;
        para algumas horas, mude início e fim.
        {pedir && ausentesNoPeriodo.length > 0 && " Com “Assume a rota de”, as tarefas de quem está ausente no horário passam sozinhas para ela, todo dia da ausência."}
      </p>
      {erro && <div className="alerta alerta-erro">{erro}</div>}
      {feito && <div className="alerta alerta-ok" role="status">{feito}</div>}

      {(recebidas?.cedidas ?? []).length > 0 && (
        <div>
          <span className="rotulo">Cedidas a esta sede (próximos 7 dias)</span>
          <ul style={{ listStyle: "none", padding: 0, margin: "6px 0 0", display: "grid", gap: 6 }}>
            {(recebidas?.cedidas ?? []).map((f) => (
              <li key={f.cedida!.cessao_id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 13, borderBottom: "1px dashed var(--linha)", paddingBottom: 6 }}>
                <span className="num" style={{ minWidth: 84 }}>{formatarDataBR(f.cedida!.data)}</span>
                <span className="num" style={{ color: "var(--tinta-2)", minWidth: 96 }}>{f.cedida!.inicio}–{f.cedida!.fim}</span>
                <strong>{f.nome}</strong>
                <span style={{ color: "var(--tinta-2)", flex: 1, minWidth: 160 }}>de {f.cedida!.sede_origem_nome || "outra sede"}</span>
                <button type="button" className="btn btn-mini btn-fantasma" disabled={!!devolvendo} onClick={() => void devolver(f.cedida!, f.id)}>
                  {devolvendo === f.cedida!.cessao_id ? "Devolvendo…" : "Devolver"}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <span className="rotulo">Empréstimos de hoje em diante</span>
        {emprestimos.length === 0 ? (
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--tinta-3)" }}>Nenhum nesta sede.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: "6px 0 0", display: "grid", gap: 6 }}>
            {emprestimos.map((e) => (
              <li key={e.id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 13, borderBottom: "1px dashed var(--linha)", paddingBottom: 6 }}>
                <span className="num" style={{ minWidth: 84 }}>{formatarDataBR(e.data)}</span>
                <span className="num" style={{ color: "var(--tinta-2)", minWidth: 96 }}>{e.inicio}–{e.fim}</span>
                <strong>{nomeDe.get(e.funcionario_id) ?? "?"}</strong>
                <span style={{ color: "var(--tinta-2)", flex: 1, minWidth: 160 }}>{e.descricao}</span>
                <button type="button" className="btn btn-mini btn-fantasma" onClick={() => setExcluindo(e)}>
                  {e.sede_destino_id ? "Tomar de volta" : "Excluir"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal titulo="Excluir empréstimo" aberto={!!excluindo} aoFechar={() => setExcluindo(null)} larguraMax={460}>
        {excluindo && (
          <div style={{ display: "grid", gap: 14 }}>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
              Excluir o empréstimo de <strong>{nomeDe.get(excluindo.funcionario_id) ?? "?"}</strong> em {formatarDataBR(excluindo.data)}{" "}
              ({excluindo.inicio}–{excluindo.fim})? As tarefas que já passaram para outra pessoa não voltam sozinhas: desfaça pela
              Central do dia.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-fantasma" onClick={() => setExcluindo(null)}>
                Cancelar
              </button>
              <button type="button" className="btn btn-primario" onClick={() => void excluir()}>
                Excluir
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
