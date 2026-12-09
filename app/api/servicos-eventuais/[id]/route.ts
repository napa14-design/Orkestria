import { comSessao, ok } from "@/lib/api";
import { getDataSource } from "@/lib/datasource";
import { agoraHHMM, hojeISO } from "@/lib/dateUtils";
import { podeAlterarSede, podeEscrever } from "@/lib/permissions";
import { cessaoAindaNaoComecou, cortarCessao } from "@/services/cessaoService";
import { ErroPermissao, ErroValidacao } from "@/services/erros";
import {
  deleteServicoEventual,
  updateServicoEventual,
} from "@/services/servicosEventuaisService";

type Ctx = { params: Promise<{ id: string }> };

async function exigirAcesso(check: (sedeId: string) => boolean, id: string) {
  const ds = await getDataSource();
  const atual = await ds.obter("servicos_eventuais", id);
  if (!atual) throw new Error("Registro não encontrado.");
  if (!check(atual.sede_id))
    throw new ErroPermissao("Coordenadores só alteram eventuais das sedes que operam.");
}

export async function PUT(req: Request, ctx: Ctx) {
  return comSessao(async (sessao) => {
    if (!podeEscrever(sessao)) throw new ErroPermissao();
    const { id } = await ctx.params;
    await exigirAcesso((s) => podeAlterarSede(sessao, s), id);
    const mudancas = await req.json().catch(() => null);
    // Cessão já começada não se edita: o que ela fez lá (e o "emprestada" da origem) ficaria
    // reescrito. Para encerrar, "Tomar de volta" corta na hora de agora (revisão de segurança).
    const atual = await (await getDataSource()).obter("servicos_eventuais", id);
    // O estado de agora E o que ficaria gravado: mover a cessão de amanhã para hoje cedo criava
    // uma já começada por trás (revisão de segurança).
    if (atual?.libera_rota === true && atual.sede_destino_id && (!cessaoAindaNaoComecou(atual) || !cessaoAindaNaoComecou({ ...atual, ...(mudancas ?? {}) })))
      throw new ErroValidacao([{ nivel: "erro", codigo: "CESSAO_COMECADA", mensagem: "Cessão já começada não se edita: use “Tomar de volta”." }]);
    if (mudancas?.sede_id && !podeAlterarSede(sessao, mudancas.sede_id))
      throw new ErroPermissao("Coordenadores não podem mover registros para outra sede.");
    return ok(await updateServicoEventual(id, mudancas, sessao.email));
  });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  return comSessao(async (sessao) => {
    if (!podeEscrever(sessao)) throw new ErroPermissao();
    const { id } = await ctx.params;
    // Cessão: quem recebeu também apaga (devolve). Editar continua só com quem cedeu.
    const atual = await (await getDataSource()).obter("servicos_eventuais", id);
    const destino = atual?.libera_rota === true && atual.sede_destino_id ? atual.sede_destino_id : "";
    const devolve = !!destino && podeAlterarSede(sessao, destino) && !podeAlterarSede(sessao, atual!.sede_id);
    if (!devolve) await exigirAcesso((s) => podeAlterarSede(sessao, s), id);
    if (destino) {
      // Cessão, pelos dois lados: as regras do "Tomar de volta". O passado não se apaga (o que ela
      // fez lá e o "emprestada" da origem); a de hoje já começada é cortada agora, e a que já
      // terminou fica (revisão de segurança, 09/12/2026: apagar liberava "feita" falso na origem).
      const hoje = hojeISO();
      const agora = agoraHHMM();
      // O administrador corrige a lançada por engano (fica no histórico, como toda exclusão).
      if (sessao.perfil !== "administrador" && (atual!.data < hoje || (atual!.data === hoje && atual!.fim <= agora)))
        throw new ErroValidacao([{ nivel: "erro", codigo: "CESSAO_PASSADA", mensagem: "Essa cessão já terminou: fica registrada." }]);
      // Só corta a que está EM CURSO: cortar a já terminada (o administrador chega aqui) esticava o fim
      // até agora e reescrevia a hora seguinte na origem (auditoria).
      if (atual!.data === hoje && atual!.inicio < agora && agora < atual!.fim) {
        await cortarCessao(atual!, agora);
        return ok({ ok: true, cortada: agora });
      }
    }
    await deleteServicoEventual(id);
    return ok({ ok: true });
  });
}
