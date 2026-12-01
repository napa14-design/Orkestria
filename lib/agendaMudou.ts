/**
 * "Só reler o dia se mudou" (pedido do dono, 01/12/2026), sem React, para o teste provar o efeito.
 *
 * Cada leitura do dia guarda a hora do SERVIDOR pedida ANTES dela (menos 5 s de folga): o que for gravado
 * depois desse instante aparece na próxima pergunta. Na dúvida — sem hora, pergunta que falhou — relê.
 */

/** 5 s antes da hora do servidor: uma gravação que terminou enquanto a leitura saía não escapa. */
export const comFolga = (agora: string) => new Date(Date.parse(agora) - 5000).toISOString();

/**
 * Lê `url` e devolve junto o "desde" da próxima pergunta. O relógio vem antes da leitura: pedido depois,
 * uma gravação no meio do caminho ficaria para trás da marca e nunca apareceria (auditoria, 01/12/2026).
 * Relógio que falhou: sem marca — a próxima volta relê.
 */
export async function lerComHora<T>(
  buscar: () => Promise<T>,
  relogio: () => Promise<string>,
): Promise<{ dado: T; desde: string | null }> {
  let desde: string | null = null;
  try {
    desde = comFolga(await relogio());
  } catch {
    desde = null;
  }
  return { dado: await buscar(), desde };
}

/** A volta para a aba: pergunta, e relê se mudou ou se não deu para saber. */
export async function aoVoltarNaAgenda(a: {
  desde: string | null | undefined;
  perguntar: (desde: string) => Promise<{ mudou: boolean; agora: string }>;
  reler: () => void;
  /** Nada mudou até `agora`: a marca pode andar até ali. */
  avancar: (desde: string) => void;
}): Promise<"releu" | "igual"> {
  if (!a.desde) {
    a.reler();
    return "releu";
  }
  try {
    const r = await a.perguntar(a.desde);
    if (r.mudou) {
      a.reler();
      return "releu";
    }
    a.avancar(comFolga(r.agora));
    return "igual";
  } catch {
    a.reler();
    return "releu";
  }
}
