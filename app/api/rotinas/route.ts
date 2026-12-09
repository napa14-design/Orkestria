import { comSessao, ok } from "@/lib/api";
import { limitarSedeConsulta, podeAlterarSede, podeEscrever } from "@/lib/permissions";
import { ErroPermissao } from "@/services/erros";
import {
  createRotina,
  getRotinasByData,
  getRotinasPeriodo,
} from "@/services/rotinasService";
import { getDataSource } from "@/lib/datasource";
import { diasDoPeriodo, tetoDoPeriodo } from "@/lib/dateUtils";

/**
 * GET /api/rotinas?data=YYYY-MM-DD[&sede=X]      → rotinas de um dia
 * GET /api/rotinas?de=...&ate=...[&sede=X]       → rotinas de um período
 */
export async function GET(req: Request) {
  return comSessao(async (sessao) => {
    const url = new URL(req.url);
    const sede = limitarSedeConsulta(
      sessao,
      url.searchParams.get("sede") ?? undefined,
    );
    const data = url.searchParams.get("data");
    if (data) return ok(await getRotinasByData(data, sede));
    const de = url.searchParams.get("de");
    const ate = url.searchParams.get("ate");
    if (de && ate) {
      const teto = tetoDoPeriodo(sede);
      if (!diasDoPeriodo(de, ate, teto))
        return ok({ erro: `Período inválido: use datas reais, com "de" antes de "até" e no máximo ${teto} dias.` }, 400);
      return ok(await getRotinasPeriodo(de, ate, sede));
    }
    return ok({ erro: "Informe ?data= ou ?de=&ate=." }, 400);
  });
}

export async function POST(req: Request) {
  return comSessao(async (sessao) => {
    if (!podeEscrever(sessao)) throw new ErroPermissao();
    const dados = await req.json();
    // A sede da rotina vem da tarefa; valida permissão contra ela.
    const ds = await getDataSource();
    const [tarefa, funcionario] = await Promise.all([
      ds.obter("tarefas", dados.tarefa_id),
      ds.obter("funcionarios", dados.funcionario_id),
    ]);
    if (tarefa && !podeAlterarSede(sessao, tarefa.sede_id))
      throw new ErroPermissao("Coordenadores só montam rotinas das sedes que operam.");
    // Pessoa de sede que quem chama não opera: só com cessão dela para a sede da tarefa, e com o
    // bloco inteiro na janela (o serviço confere, porque é ele que sabe o fim do bloco).
    const cessaoObrigatoria = !!funcionario && !podeAlterarSede(sessao, funcionario.sede_id);
    return ok(await createRotina(dados, sessao.id, undefined, { cessaoObrigatoria }), 201);
  });
}
