import { comSessao, ok } from "@/lib/api";
import { dataReal, diasDoPeriodo } from "@/lib/dateUtils";
import { limitarSedeConsulta } from "@/lib/permissions";
import { getDevolvidas, getRecebidos } from "@/services/cessaoService";

/**
 * Quem está cedido a esta sede no período (até 7 dias), como a agenda e o Acompanhamento do
 * destino precisam ver: uma cópia mínima da pessoa, com a jornada = janela. Com `devolvidas`
 * (ids, num dia só), devolve também o nome de quem é de outra sede e ainda tem bloco aqui sem
 * cessão. Lê quem tem escopo na sede, inclusive o supervisor dela.
 */
export async function GET(req: Request) {
  return comSessao(async (sessao) => {
    const url = new URL(req.url);
    const sede = limitarSedeConsulta(sessao, url.searchParams.get("sede") ?? undefined);
    const de = url.searchParams.get("de") ?? "";
    const ate = url.searchParams.get("ate") ?? de;
    if (!sede || !dataReal(de) || !diasDoPeriodo(de, ate, 7)) return ok({ erro: "Informe a sede e um período de até 7 dias." }, 400);
    const cedidas = await getRecebidos(sede, de, ate);
    const pedidos = (url.searchParams.get("devolvidas") ?? "").split(",").filter(Boolean);
    const conhecidas = new Set(cedidas.map((c) => c.id));
    const devolvidas = pedidos.length && de === ate ? await getDevolvidas(sede, de, pedidos.filter((id) => !conhecidas.has(id))) : [];
    return ok({ cedidas, devolvidas });
  });
}
