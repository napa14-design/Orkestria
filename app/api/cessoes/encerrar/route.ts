import { comSessao, ok } from "@/lib/api";
import { agoraHHMM, dataReal, hojeISO } from "@/lib/dateUtils";
import { podeAlterarSede, podeEscrever } from "@/lib/permissions";
import { encerrarCessao } from "@/services/cessaoService";
import { ErroPermissao } from "@/services/erros";

/**
 * Encerra a cessão de hoje em diante: "Tomar de volta" (quem cedeu) ou "Devolver" (quem
 * recebeu). Dia que já passou não se apaga: o que ela fez lá continua contado.
 */
export async function POST(req: Request) {
  return comSessao(async (sessao) => {
    if (!podeEscrever(sessao)) throw new ErroPermissao();
    const corpo = await req.json().catch(() => null);
    const funcionarioId = typeof corpo?.funcionario_id === "string" ? corpo.funcionario_id : "";
    const destino = typeof corpo?.sede_destino_id === "string" ? corpo.sede_destino_id : "";
    if (!funcionarioId || !destino) return ok({ erro: "Informe a pessoa e a sede." }, 400);
    const hoje = hojeISO();
    const pedido = typeof corpo?.a_partir_de === "string" && dataReal(corpo.a_partir_de) ? corpo.a_partir_de : hoje;
    // "Só o dia" de um dia que já passou não vira "hoje": não há nada a encerrar.
    if (corpo?.so_o_dia === true && pedido < hoje) return ok({ encerrados: 0 });
    const inicio = pedido < hoje ? hoje : pedido;
    const n = await encerrarCessao(
      funcionarioId,
      destino,
      inicio,
      (c) => podeAlterarSede(sessao, c.sede_id) || podeAlterarSede(sessao, c.sede_destino_id ?? ""),
      { data: hoje, hora: agoraHHMM() },
      corpo?.so_o_dia === true ? inicio : undefined,
    );
    return ok({ encerrados: n });
  });
}
