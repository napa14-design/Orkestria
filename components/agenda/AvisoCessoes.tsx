"use client";

/**
 * Cessão entre sedes, na agenda do dia (09/12/2026). Uma linha por pessoa:
 * - na sede que CEDEU: "Fulana está cedida para X, 08:00–11:30" e "Tomar de volta";
 * - na que RECEBEU: "Fulana (do Colégio) está aqui 08:00–11:30" e "Devolver".
 * Os dois encerram só aquele dia. Hoje, corta na hora de agora; o que ela já fez fica.
 * O pedido em si fica no Remanejo entre sedes.
 */
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { apiPost, ErroApi, fetcher } from "@/lib/clientApi";
import { agoraHHMM, hojeISO } from "@/lib/dateUtils";
import type { FuncionarioNaAgenda } from "@/lib/emprestimo";
import type { Funcionario, Sede, ServicoEventual } from "@/types";

interface Props {
  data: string;
  eventuais: Pick<ServicoEventual, "id" | "funcionario_id" | "inicio" | "fim" | "libera_rota" | "sede_destino_id">[];
  funcionarios: (Funcionario | FuncionarioNaAgenda)[];
  sedes: Sede[];
  podeMexer: boolean;
  aoMudar: () => void;
}

export default function AvisoCessoes({ data, eventuais, funcionarios, sedes, podeMexer, aoMudar }: Props) {
  const { mutate } = useSWRConfig();
  const [ocupado, setOcupado] = useState("");
  const [erro, setErro] = useState("");
  const nome = new Map(funcionarios.map((f) => [f.id, f.nome]));
  const cedidasDaqui = eventuais.filter((e) => e.libera_rota === true && e.sede_destino_id);
  // O destino costuma estar fora do escopo de quem cedeu: o nome vem da lista da rede.
  const { data: rede } = useSWR<Pick<Sede, "id" | "nome_sede">[]>(cedidasDaqui.length && podeMexer ? "/api/cessoes/sedes" : null, fetcher);
  const nomeSede = new Map([...sedes, ...(rede ?? [])].map((s) => [s.id, s.nome_sede]));
  const recebidas = funcionarios.filter((f): f is FuncionarioNaAgenda & { cedida: NonNullable<FuncionarioNaAgenda["cedida"]> } => !!(f as FuncionarioNaAgenda).cedida);
  if (!cedidasDaqui.length && !recebidas.length) return null;
  // Janela que já acabou não se devolve: o botão some, o aviso fica como registro do dia.
  const hoje = hojeISO();
  const aberta = (fim: string) => data > hoje || (data === hoje && fim > agoraHHMM());

  async function encerrar(chave: string, funcionario_id: string, sede_destino_id: string) {
    setOcupado(chave);
    setErro("");
    try {
      await apiPost("/api/cessoes/encerrar", { funcionario_id, sede_destino_id, a_partir_de: data, so_o_dia: true });
      await mutate((k) => typeof k === "string" && (k.startsWith("/api/cessoes/") || k.startsWith("/api/servicos-eventuais")));
      aoMudar();
    } catch (err) {
      setErro(err instanceof ErroApi ? err.message : "Não foi possível encerrar a cessão.");
    } finally {
      setOcupado("");
    }
  }

  const linha = { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" as const, fontSize: 13 };
  return (
    <div className="alerta alerta-aviso" role="status" style={{ display: "grid", gap: 6, marginBottom: 10 }}>
      {cedidasDaqui.map((e) => (
        <div key={e.id} style={linha}>
          <span>
            <strong>{nome.get(e.funcionario_id) ?? "Pessoa"}</strong> {aberta(e.fim) ? "está" : "esteve"} cedido(a) para{" "}
            <strong>{nomeSede.get(e.sede_destino_id!) ?? "outra sede"}</strong>, <span className="num">{e.inicio}–{e.fim}</span>.
          </span>
          {podeMexer && aberta(e.fim) && (
            <button type="button" className="btn btn-mini btn-fantasma" disabled={!!ocupado} onClick={() => void encerrar(e.id, e.funcionario_id, e.sede_destino_id!)}>
              {ocupado === e.id ? "Tomando…" : "Tomar de volta"}
            </button>
          )}
        </div>
      ))}
      {recebidas.map((f) => (
        <div key={`${f.id}-${f.cedida.cessao_id}`} style={linha}>
          <span>
            <strong>{f.nome}</strong> ({f.cedida.sede_origem_nome || "outra sede"}) {aberta(f.cedida.fim) ? "está" : "esteve"} cedido(a) a esta sede,{" "}
            <span className="num">{f.cedida.inicio}–{f.cedida.fim}</span>.
          </span>
          {podeMexer && aberta(f.cedida.fim) && (
            <button type="button" className="btn btn-mini btn-fantasma" disabled={!!ocupado} onClick={() => void encerrar(f.cedida.cessao_id, f.id, f.sede_id)}>
              {ocupado === f.cedida.cessao_id ? "Devolvendo…" : "Devolver"}
            </button>
          )}
        </div>
      ))}
      {erro && <div className="alerta alerta-erro">{erro}</div>}
    </div>
  );
}
