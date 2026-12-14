"use client";

/**
 * Cobertura de ausências: lista as tarefas planejadas de funcionários
 * ausentes ("órfãs") e sugere colegas para assumi-las, pela régua da Central.
 */
import { useEffect, useMemo, useState } from "react";
import { jornadaDoDia, ocupaHorario, resumoFuncionario } from "@/lib/calculations";
import { agoraHHMM, formatarDuracao, hhmmParaMin, hojeISO } from "@/lib/dateUtils";
import { avaliarCandidatos, type CandidatoAvaliado } from "@/lib/redistribuicao";
import type {
  Funcionario,
  Local,
  ParametrosResolvidos,
  QualificacaoFuncionario,
  Requisito,
  RotinaPlanejada,
  Tarefa,
} from "@/types";

const CHAVE_MINIMIZADO = "orkestria:cobertura-minimizada";

export default function CoberturaPanel({
  funcionarios,
  ausencias,
  rotinas,
  tarefas,
  locais,
  requisitos,
  qualificacoes,
  parametros,
  aoMover,
  naoOrfa,
}: {
  /** Bloco de quem está ausente que mesmo assim não é órfão (o feito na janela de uma cessão). */
  naoOrfa?: (r: RotinaPlanejada) => boolean;
  funcionarios: Funcionario[];
  /** funcionario_id → rótulo da ausência. */
  ausencias: Map<string, string>;
  rotinas: RotinaPlanejada[];
  tarefas: Tarefa[];
  locais: Local[];
  requisitos: Requisito[];
  qualificacoes: QualificacaoFuncionario[];
  parametros: ParametrosResolvidos;
  /** Ausente = só leitura (supervisor): lista as órfãs, sem remanejar. */
  aoMover?: (rotinaId: string, funcionarioId: string, inicio: string) => void;
}) {
  // Minimizado fica lembrado neste navegador; lido depois de montar (o servidor
  // não tem localStorage).
  const [minimizado, setMinimizado] = useState(false);
  useEffect(() => {
    try {
      setMinimizado(localStorage.getItem(CHAVE_MINIMIZADO) === "1");
    } catch {
      // Sem storage, abre sempre aberto.
    }
  }, []);
  const [destinos, setDestinos] = useState<Record<string, string>>({});

  const tarefaPorId = useMemo(() => new Map(tarefas.map((t) => [t.id, t])), [tarefas]);
  const funcPorId = useMemo(
    () => new Map(funcionarios.map((f) => [f.id, f])),
    [funcionarios],
  );

  const orfas = useMemo(
    () =>
      rotinas
        .filter(
          (r) =>
            ausencias.has(r.funcionario_id) &&
            (r.status === "planejada" || r.status === "pendente") &&
            !naoOrfa?.(r),
        )
        .sort((a, b) => a.inicio_planejado.localeCompare(b.inicio_planejado)),
    [rotinas, ausencias, naoOrfa],
  );

  const livrePorPessoa = useMemo(
    () =>
      new Map(
        funcionarios.map((f) => [
          f.id,
          resumoFuncionario(f, rotinas.filter((r) => r.funcionario_id === f.id), parametros).ociosidade_prevista_min,
        ]),
      ),
    [funcionarios, rotinas, parametros],
  );

  // Pela mesma régua da Central: primeiro quem assume sem alerta, do mais leve ao
  // mais cheio. Quem tem alerta continua na lista, porque o "Mover" pede autorização.
  const candidatosPorOrfa = useMemo(() => {
    const ocupando = rotinas.filter(ocupaHorario);
    return new Map(
      orfas.map((r) => {
        const tarefa = tarefaPorId.get(r.tarefa_id);
        const local = locais.find((l) => l.id === tarefa?.local_id);
        const disponiveisIds = new Set(
          funcionarios.filter((f) => !ausencias.has(f.id) && jornadaDoDia(f, r.data).trabalha).map((f) => f.id),
        );
        return [
          r.id,
          tarefa && local
            ? avaliarCandidatos({
                rotina: r,
                funcionarios,
                disponiveisIds,
                rotinasDoDia: ocupando,
                tarefa,
                local,
                parametros,
                requisitosCatalogo: requisitos,
                qualificacoes,
                // Encaixe na janela da cedida: de agora em diante, se o dia é hoje.
                aPartirDe: r.data === hojeISO() ? Math.ceil(hhmmParaMin(agoraHHMM()) / 5) * 5 : 0,
              }).filter((c) => !tarefa.restricao_genero || c.funcionario.genero === tarefa.restricao_genero)
            : [],
        ];
      }),
    );
  }, [orfas, tarefaPorId, locais, funcionarios, ausencias, rotinas, parametros, requisitos, qualificacoes]);

  if (orfas.length === 0) return null;

  const alternar = () => {
    setMinimizado((m) => {
      try {
        localStorage.setItem(CHAVE_MINIMIZADO, m ? "0" : "1");
      } catch {
        // Sem storage, vale só enquanto a tela estiver aberta.
      }
      return !m;
    });
  };

  // O motivo vai na opção porque cada alerta dá numa coisa ao clicar em "Mover":
  // conflito pede autorização, sobrecarga só avisa depois e requisito é recusado.
  const opcao = ({ funcionario, alertas, inicio }: CandidatoAvaliado) => (
    <option key={funcionario.id} value={funcionario.id}>
      {funcionario.nome} (livre: {formatarDuracao(livrePorPessoa.get(funcionario.id) ?? 0)})
      {inicio ? ` — às ${inicio}, no horário dela` : ""}
      {alertas.length ? ` — ${alertas.map((a) => a.mensagem).join(" ")}` : ""}
    </option>
  );

  return (
    <div
      className="painel entra"
      style={{ marginBottom: 14, borderLeft: "6px solid var(--vermelho)" }}
    >
      <div className="painel-cabecalho" style={{ padding: "10px 14px", display: "flex", alignItems: "center", gap: 10 }}>
        <span className="rotulo" style={{ color: "var(--vermelho)", flex: 1 }}>
          ⚠ Cobertura de ausência — {orfas.length} tarefa(s) sem responsável
        </span>
        {/* Com muitas órfãs a lista empurra a agenda para baixo (pedido de 10/11/2026). */}
        <button className="btn btn-mini" type="button" onClick={alternar} aria-expanded={!minimizado}>
          {minimizado ? "Mostrar" : "Minimizar"}
        </button>
      </div>
      {!minimizado && (
      <div style={{ padding: "10px 14px", display: "grid", gap: 8 }}>
        {orfas.map((r) => {
          const tarefa = tarefaPorId.get(r.tarefa_id);
          const ausente = funcPorId.get(r.funcionario_id);
          const destino = destinos[r.id] ?? "";
          const candidatos = candidatosPorOrfa.get(r.id) ?? [];
          const semAlerta = candidatos.filter((c) => c.alertas.length === 0);
          const comAlerta = candidatos.filter((c) => c.alertas.length > 0);
          // Duas linhas fixas (11/12/2026): hora e tarefa; embaixo, a escolha e o "Mover". Numa linha só,
          // o nome longo empurrava a caixa para fora da tela, e cada linha quebrava num lugar diferente.
          return (
            <div
              key={r.id}
              style={{
                display: "grid",
                gridTemplateColumns: "84px minmax(0, 1fr)",
                gap: "4px 10px",
                alignItems: "baseline",
                fontSize: 13,
                paddingBottom: 8,
                borderBottom: "1px dashed var(--linha)",
              }}
            >
              <span className="num" style={{ color: "var(--tinta-2)" }}>
                {r.inicio_planejado}–{r.fim_planejado}
              </span>
              <span style={{ minWidth: 0 }}>
                <strong>{tarefa?.nome_tarefa ?? "Tarefa"}</strong>{" "}
                <span style={{ color: "var(--tinta-3)" }}>
                  (de {ausente?.nome ?? "?"} · {formatarDuracao(r.tempo_previsto_min)})
                </span>
              </span>
              {aoMover && (
                <div style={{ gridColumn: 2, display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>
                  <select
                    value={destino}
                    onChange={(e) => setDestinos((d) => ({ ...d, [r.id]: e.target.value }))}
                    aria-label={`Remanejar ${tarefa?.nome_tarefa ?? "tarefa"} das ${r.inicio_planejado} para`}
                    style={{ fontSize: 12, padding: 4, flex: 1, minWidth: 0, maxWidth: 520 }}
                  >
                    <option value="">— remanejar para —</option>
                    {semAlerta.length > 0 && <optgroup label="Sem alerta">{semAlerta.map(opcao)}</optgroup>}
                    {comAlerta.length > 0 && <optgroup label="Com alerta">{comAlerta.map(opcao)}</optgroup>}
                  </select>
                  <button
                    className="btn btn-mini btn-primario"
                    style={{ flexShrink: 0 }}
                    disabled={!destino}
                    // A cedida que não trabalha no horário da tarefa recebe no primeiro horário livre dela.
                    onClick={() => aoMover(r.id, destino, candidatos.find((c) => c.funcionario.id === destino)?.inicio ?? r.inicio_planejado)}
                    title="Move mantendo o horário (ou no horário da pessoa emprestada); conflitos são validados"
                  >
                    Mover →
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {aoMover && (
          <p style={{ fontSize: 11, color: "var(--tinta-3)" }}>
            A movimentação mantém o horário original e passa pelas validações normais:
            conflito pede autorização, sobrecarga só avisa depois de mover e requisito
            faltando é recusado. Para quem veio emprestado de outra sede e não trabalha no
            horário da tarefa, ela vai para o primeiro horário livre da pessoa (“às HH:MM”).
            Se conflitar, arraste o card manualmente para outro horário do colega.
          </p>
        )}
      </div>
      )}
    </div>
  );
}
