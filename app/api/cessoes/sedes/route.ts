import { comSessao, ok } from "@/lib/api";
import { podeEscrever } from "@/lib/permissions";
import { ErroPermissao } from "@/services/erros";
import { getSedes } from "@/services/sedesService";

/**
 * Sedes ativas da rede, só id e nome: o pedido de cessão escolhe a sede de origem, e o aviso da
 * agenda diz para onde a pessoa foi. `/api/sedes` devolve só as do escopo de quem chama, e o
 * coordenador de uma sede só ficava sem opção nenhuma (auditoria, 09/12/2026).
 */
export async function GET() {
  return comSessao(async (sessao) => {
    if (!podeEscrever(sessao)) throw new ErroPermissao();
    return ok(
      (await getSedes())
        .filter((s) => s.ativo !== false)
        .map((s) => ({ id: s.id, nome_sede: s.nome_sede }))
        .sort((a, b) => a.nome_sede.localeCompare(b.nome_sede, "pt-BR")),
    );
  });
}
