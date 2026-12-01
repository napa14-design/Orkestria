import { comSessao, ok } from "@/lib/api";
import { dataReal } from "@/lib/dateUtils";
import { limitarSedeConsulta } from "@/lib/permissions";
import { mudouODia } from "@/services/rotinasService";

/**
 * GET /api/rotinas/mudou?sede=&data=&desde=<ISO>&nr=<blocos>&ne=<realizados> → { mudou, agora }.
 * Sem `desde`: só o relógio do servidor (`agora`), sem ler nada — a tela marca dali o "desde" seguinte.
 *
 * A Agenda pergunta isto ao voltar para a aba, antes de reler o dia (01/12/2026, pedido do dono: "só ler se
 * teve alteração"). Custa umas 4 leituras (contagens no índice), contra as centenas de reler o dia. Na
 * dúvida — sede ou data inválidas, índice ainda não publicado — responde `mudou: true` e a tela relê, como antes.
 */
export async function GET(req: Request) {
  return comSessao(async (sessao) => {
    const url = new URL(req.url);
    // O relógio é o do servidor: o do aparelho pode estar adiantado, e o `Date` de resposta guardada, velho.
    const agora = new Date().toISOString();
    if (!url.searchParams.get("desde")) return ok({ mudou: true, agora });
    const sede = limitarSedeConsulta(sessao, url.searchParams.get("sede") ?? undefined);
    const data = url.searchParams.get("data") ?? "";
    const desde = url.searchParams.get("desde") ?? "";
    const nr = Number(url.searchParams.get("nr"));
    const ne = Number(url.searchParams.get("ne"));
    if (!sede || sede === "geral" || !dataReal(data) || Number.isNaN(Date.parse(desde)) || !Number.isInteger(nr) || !Number.isInteger(ne))
      return ok({ mudou: true, agora });
    return ok({ mudou: await mudouODia(sede, data, new Date(desde).toISOString(), nr, ne), agora });
  });
}
