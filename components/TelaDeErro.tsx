"use client";

/**
 * Tela de erro (14/12/2026). Sem ela, um erro de JavaScript na página virava a página BRANCA do Next
 * ("Application error"), sem nada para a coordenação mandar: foi assim que um "Mover" da Cobertura sumiu
 * sem deixar rastro (vídeo da UniBenfica). Aqui ela vê o que aconteceu, tenta de novo sem perder o dia e
 * tem o texto do erro para mandar num print. Só o texto do erro e a tela — nada do cadastro.
 */
import { useEffect } from "react";

export default function TelaDeErro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[tela de erro]", error);
  }, [error]);

  const quando = new Date().toLocaleString("pt-BR", { timeZone: "America/Fortaleza" });
  const onde = typeof window !== "undefined" ? window.location.pathname : "";
  // As primeiras linhas da pilha bastam para achar o arquivo; o resto só ocupa o print.
  const pilha = (error.stack ?? "").split("\n").slice(0, 4).join("\n");

  return (
    <section className="painel" role="alert" style={{ maxWidth: 640, margin: "32px auto", padding: 20, display: "grid", gap: 12 }}>
      <h1 style={{ fontSize: 22, margin: 0 }}>Algo deu errado nesta tela</h1>
      <p style={{ margin: 0, lineHeight: 1.5 }}>
        O que já estava salvo continua salvo. Tente de novo; se repetir, tire um print desta tela e mande para o
        administrador do sistema.
      </p>
      <div className="alerta alerta-erro" style={{ fontSize: 13, display: "grid", gap: 4 }}>
        <strong>{error.message || "Erro sem mensagem"}</strong>
        <span className="num" style={{ color: "var(--tinta-2)" }}>
          {onde} · {quando}
          {error.digest ? ` · ${error.digest}` : ""}
        </span>
      </div>
      {pilha && (
        <details style={{ fontSize: 12 }}>
          <summary>Detalhes técnicos</summary>
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-all", margin: "6px 0 0" }}>{pilha}</pre>
        </details>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-primario" onClick={() => reset()}>
          Tentar de novo
        </button>
        <button type="button" className="btn" onClick={() => window.location.reload()}>
          Recarregar a página
        </button>
      </div>
    </section>
  );
}
