import { comSessao, ok } from "@/lib/api";
import { hojeISO } from "@/lib/dateUtils";
import { podeAlterarSede, podeEscrever } from "@/lib/permissions";
import { getCandidatosDaSede } from "@/services/cessaoService";
import { ErroPermissao } from "@/services/erros";

/**
 * Pessoas de OUTRA sede, para o pedido de cessão: nome e horário (nada do RH). Só quem lança
 * (coordenador, administrador). A própria sede não vem por aqui: ela já tem a lista completa.
 */
export async function GET(req: Request) {
  return comSessao(async (sessao) => {
    if (!podeEscrever(sessao)) throw new ErroPermissao();
    const sede = new URL(req.url).searchParams.get("sede") ?? "";
    if (!sede) return ok({ erro: "Informe a sede." }, 400);
    if (podeAlterarSede(sessao, sede) && sessao.perfil !== "administrador") return ok([]);
    return ok(await getCandidatosDaSede(sede, hojeISO()));
  });
}
