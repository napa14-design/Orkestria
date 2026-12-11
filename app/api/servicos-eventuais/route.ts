import { comSessao, ok } from "@/lib/api";
import { CATEGORIA_APOIO_OUTRO_SETOR, feriadoDoDia, jornadaDoDia } from "@/lib/calculations";
import { ausenteEm } from "@/services/ausenciasService";
import { noQuadro } from "@/lib/desligamento";
import { getDataSource } from "@/lib/datasource";
import { agoraHHMM, diasDoPeriodo, hojeISO } from "@/lib/dateUtils";
import { leituraCompleta, limitarSedeConsulta, podeAlterarSede, podeEscrever } from "@/lib/permissions";
import { ErroPermissao, ErroValidacao } from "@/services/erros";
import { remanejarCriticasDeAusentes } from "@/services/centralDiaService";
import { passarRotaAosCedidos } from "@/services/cessaoService";
import {
  createServicoEventual,
  diasDoLancamento,
  getServicosEventuais,
} from "@/services/servicosEventuaisService";

export async function GET(req: Request) {
  return comSessao(async (sessao) => {
    const url = new URL(req.url);
    const sede = limitarSedeConsulta(
      sessao,
      url.searchParams.get("sede") ?? undefined,
    );
    const de = url.searchParams.get("de") ?? undefined;
    const ate = url.searchParams.get("ate") ?? undefined;
    // O supervisor só vê isto pelo mostrador da Rotina, que pede um dia ou uma semana.
    if (!leituraCompleta(sessao) && !diasDoPeriodo(de ?? "", ate ?? "", 7))
      return ok({ erro: "Informe um período de até 7 dias." }, 400);
    const lista = await getServicosEventuais(de, ate, sede);
    // Mínimo necessário (LGPD), como nas ausências: o supervisor abre a Rotina e
    // recebe isto para o mostrador, que só precisa de quem, quando e quanto. A
    // descrição e a observação são texto livre. `libera_rota` (sim/não) entra para o
    // Acompanhamento dele oferecer "Feita por…" no horário do empréstimo: sem ele, o
    // servidor recusava o "Feita" e o botão certo não aparecia (auditoria, 23/11/2026).
    return ok(
      leituraCompleta(sessao)
        ? // De quem é a rota assumida só para quem opera o destino: o campo só existe com alguém de lá
          // ausente, e entregue à origem diria isso (revisão de segurança, 11/12/2026).
          lista.map(({ assume_rota_de, ...e }) =>
            assume_rota_de && e.sede_destino_id && podeAlterarSede(sessao, e.sede_destino_id) ? { ...e, assume_rota_de } : e,
          )
        : lista
            .filter((e) => e.funcionario_id)
            .map(({ id, sede_id, funcionario_id, data, inicio, fim, tempo_min, libera_rota }) => ({
              id, sede_id, funcionario_id, data, inicio, fim, tempo_min, ...(libera_rota === true ? { libera_rota: true } : {}),
            })),
    );
  });
}

export async function POST(req: Request) {
  return comSessao(async (sessao) => {
    if (!podeEscrever(sessao)) throw new ErroPermissao();
    let corpo = await req.json().catch(() => null);
    // Cessão (09/12/2026): quem opera a sede de DESTINO pede a pessoa de outra sede, sem aprovação.
    // Nesse caminho o lançamento é montado aqui, campo a campo: do corpo só vêm a pessoa, a sede
    // dela, as datas e a janela. A validação do serviço confere que a pessoa é dessa sede.
    const destino = typeof corpo?.sede_destino_id === "string" ? corpo.sede_destino_id : "";
    const pediuDeFora = !podeAlterarSede(sessao, corpo?.sede_id);
    if (pediuDeFora) {
      if (!destino || corpo?.libera_rota !== true || !podeAlterarSede(sessao, destino))
        throw new ErroPermissao("Coordenadores só registram eventuais das sedes que operam.");
      // Quem recebe não mexe no passado da outra sede (a ocupação e o realizado de lá).
      if (typeof corpo.data !== "string" || corpo.data < hojeISO())
        return ok({ erro: "A cessão começa hoje ou depois." }, 422);
      const sedeDestino = await (await getDataSource()).obter("sedes", destino);
      corpo = {
        sede_id: corpo.sede_id,
        funcionario_id: corpo.funcionario_id,
        local_id: "",
        categoria_id: CATEGORIA_APOIO_OUTRO_SETOR,
        data: corpo.data,
        tipo: "eventual",
        descricao: `Cedido(a) para ${sedeDestino?.nome_sede ?? "outra sede"}`,
        inicio: corpo.inicio,
        fim: corpo.fim,
        tempo_min: 0,
        observacao: "",
        exigencia: "nao_sei",
        libera_rota: true,
        sede_destino_id: destino,
        // "Assume a rota de" (11/12/2026): alguém daqui, conferido no serviço.
        ...(corpo.assume_rota_de ? { assume_rota_de: corpo.assume_rota_de } : {}),
        ate: corpo.ate,
      };
    } else if (corpo?.assume_rota_de && !(destino && podeAlterarSede(sessao, destino))) {
      // Passar a rota de alguém do destino para a cedida mexe na agenda de lá: só quem opera o destino.
      throw new ErroPermissao("Só quem opera a sede que recebe escolhe de quem é a rota.");
    } else if (destino && sessao.perfil !== "administrador" && (typeof corpo?.data !== "string" || corpo.data < hojeISO())) {
      // Cessão também pela origem: só de hoje em diante (a de dia passado ninguém desfaz).
      return ok({ erro: "A cessão começa hoje ou depois." }, 422);
    }
    // ⚠️ Nem a hora que já passou hoje: a cessão das 07:00 pedida às 10:00 tirava da origem a manhã
    // que a pessoa trabalhou lá — o "feito" dela deixava de passar (revisão de segurança, 09/12/2026).
    if (destino && corpo.libera_rota === true && sessao.perfil !== "administrador" && corpo.data === hojeISO() && !(String(corpo.inicio ?? "") >= agoraHHMM()))
      return ok({ erro: `A cessão de hoje começa a partir de agora (${agoraHHMM()}).` }, 422);
    // `ate`: só no empréstimo, um lançamento por dia de trabalho (23/11/2026).
    const { ate, ...dados } = corpo ?? {};
    // De fora, quem não existe, é de outra sede ou sai do quadro até o fim do período responde igual,
    // ANTES do período: o diasDoLancamento recusava os dois com textos e códigos diferentes.
    const pessoa = pediuDeFora ? await (await getDataSource()).obter("funcionarios", String(dados.funcionario_id ?? "")) : null;
    if (pediuDeFora && (!pessoa || pessoa.sede_id !== dados.sede_id || !noQuadro(pessoa, typeof ate === "string" && ate > dados.data ? ate : dados.data)))
      throw new ErroValidacao([{ nivel: "erro", codigo: "FUNC_INEXISTENTE", mensagem: "Escolha a pessoa." }]);
    const dias = await diasDoLancamento(dados, ate);
    // Quem pede de fora não sabe a escala, as ausências nem o horário da pessoa: o servidor confere
    // cada dia — que ela trabalha, não está ausente e a janela cabe na jornada dela (auditoria,
    // 09/12/2026: o pedido de um dia só aceitava domingo, atestado e 18h–22h de quem sai às 16h).
    // ⚠️ A resposta não pode virar consulta de ausência da rede (revisão de segurança, 09/12/2026):
    // primeiro o horário (que não depende de ausência), e só então a disponibilidade, sem dizer o
    // motivo nem — em vários dias — a data. Fora do quadro responde igual a quem não existe.
    if (pediuDeFora && pessoa) {
      const feriados = await (await getDataSource()).listar("feriados");
      const jornadas = dias.map((dia) => jornadaDoDia(pessoa, dia));
      const fora = jornadas.find((j) => j.trabalha && (dados.inicio < j.entrada || dados.fim > j.saida));
      if (fora) return ok({ erro: `A janela precisa caber no horário de ${pessoa.nome} (${fora.entrada}–${fora.saida}).` }, 422);
      for (const [i, dia] of dias.entries())
        if (!jornadas[i].trabalha || feriadoDoDia(feriados, pessoa.sede_id, dia) || (await ausenteEm(pessoa.id, dia)))
          return ok({ erro: dias.length > 1 ? `${pessoa.nome} não está disponível em algum dos dias.` : `${pessoa.nome} não está disponível nesse dia.` }, 422);
    }
    // "Assume a rota de": a titular é do destino e está no quadro até o ÚLTIMO dia — conferido antes
    // de gravar o primeiro, senão o pedido gravava os dias até ela sair e recusava o resto.
    if (dados.assume_rota_de && typeof dados.assume_rota_de === "string" && /^[\w-]{1,100}$/u.test(dados.assume_rota_de)) {
      const titular = await (await getDataSource()).obter("funcionarios", dados.assume_rota_de);
      if (!titular || titular.sede_id !== destino || !noQuadro(titular, dias[dias.length - 1]))
        throw new ErroValidacao([{ nivel: "erro", codigo: "ASSUME_ROTA_INVALIDO", mensagem: "Escolha de quem é a rota que ela assume." }]);
    }
    // Empréstimo de vários dias: a sobreposição é conferida em TODOS antes de gravar o primeiro —
    // senão o 3º dia já emprestado recusava depois de os dois primeiros estarem salvos.
    if (dados.libera_rota === true && dias.length > 1) {
      const dela = await (await getDataSource()).consultar("servicos_eventuais", [
        { campo: "funcionario_id", op: "==", valor: String(dados.funcionario_id ?? "") },
      ]);
      if (dela.some((e) => e.libera_rota === true && dias.includes(e.data) && e.inicio < dados.fim && dados.inicio < e.fim))
        return ok({ erro: "Essa pessoa já está emprestada nesse horário em algum dos dias." }, 422);
    }
    const criados = [];
    for (const data of dias) criados.push(await createServicoEventual({ ...dados, data, supervisor_id: sessao.id }, sessao.email));
    // Empréstimo: as críticas que caem na janela passam sozinhas, como na falta. Uma falha aqui
    // não desfaz o lançamento (já salvo): a Central ainda mostra o que ficou sem dono.
    const remanejos: string[] = [];
    if (dados.libera_rota === true)
      for (const data of dias) {
        try {
          // Só onde a pessoa já tem agenda: os outros dias remanejam quando forem gerados.
          const temAgenda = await (await getDataSource()).contar("rotinas_planejadas", [
            { campo: "funcionario_id", op: "==", valor: String(dados.funcionario_id) },
            { campo: "data", op: "==", valor: data },
          ]);
          if (!temAgenda) continue;
          remanejos.push(...(await remanejarCriticasDeAusentes(dados.sede_id, data, sessao)).map((r) => r.texto));
        } catch (e) {
          console.error("Empréstimo: remanejo automático falhou", data, e instanceof Error ? e.name : "");
        }
      }
    // "Assume a rota de": nos dias em que o destino já tem agenda, a rota da ausente passa já. Os
    // outros passam quando o dia for gerado. Falhar aqui não desfaz a cessão (já salva).
    const rotaAssumida: { de: string; para: string; tarefas: number }[] = [];
    if (dados.assume_rota_de && destino)
      for (const data of dias) {
        try {
          const temAgenda = await (await getDataSource()).contar("rotinas_planejadas", [
            { campo: "sede_id", op: "==", valor: destino },
            { campo: "data", op: "==", valor: data },
          ]);
          // Só o que passou para ESTA pessoa: outra cessão do mesmo dia não entra na conta dela.
          if (temAgenda) rotaAssumida.push(...(await passarRotaAosCedidos(destino, data)).filter((r) => r.paraId === dados.funcionario_id));
        } catch (e) {
          console.error("Cessão: passar a rota assumida falhou", data, e instanceof Error ? e.name : "");
        }
      }
    // Quem pediu de fora não lê nomes nem tarefas da sede que cedeu: só quantas passaram.
    return ok({
      ...criados[0],
      dias: criados.length,
      remanejos: pediuDeFora ? [] : remanejos,
      remanejadas_na_origem: remanejos.length,
      rota_assumida: rotaAssumida.reduce((s, r) => s + r.tarefas, 0),
    }, 201);
  });
}
