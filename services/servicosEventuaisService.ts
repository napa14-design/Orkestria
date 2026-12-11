import { exigenciaValida } from "@/lib/atividadeAdicional";
import { CATEGORIA_APOIO_OUTRO_SETOR, feriadoDoDia, horaValida, jornadaDoDia, MAX_MINUTOS_EVENTUAL, minutosDoEventual } from "@/lib/calculations";
import { agoraISO, getDataSource, novoId } from "@/lib/datasource";
import { dataReal, somarDias } from "@/lib/dateUtils";
import { noQuadro } from "@/lib/desligamento";
import type { ServicoEventual } from "@/types";
import { ErroValidacao } from "./erros";

type DadosEventual = Omit<
  ServicoEventual,
  "id" | "criado_por" | "criado_em" | "atualizado_por" | "atualizado_em"
>;

/**
 * Só o que o formulário preenche. Espalhar o corpo deixava gravar `criado_por` e
 * `criado_em`, e a autoria do lançamento é o que sobra para conferir quem mede o quê.
 */
function soCamposDoEventual<T extends Partial<DadosEventual>>(corpo: T): T {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo))
    throw new ErroValidacao([{ nivel: "erro", codigo: "CORPO_INVALIDO", mensagem: "Lançamento inválido." }]);
  const CAMPOS = ["sede_id", "funcionario_id", "local_id", "categoria_id", "data", "tipo", "descricao", "inicio", "fim", "tempo_min", "observacao", "supervisor_id", "exigencia", "libera_rota", "sede_destino_id", "assume_rota_de"] as const;
  return Object.fromEntries(CAMPOS.filter((c) => c in corpo).map((c) => [c, corpo[c]])) as T;
}

/** `exigeTipo`: ao lançar, e na edição que mexe no tipo ou passa o registro para "Apoio a outro setor". */
function validar(dados: Partial<DadosEventual>, exigeTipo = false) {
  const erros = [];
  // Tipo da atividade adicional: só os valores do catálogo; obrigatório ao LANÇAR "Apoio a
  // outro setor" (há "Não sei informar"). O legado sem tipo segue editável: não classificado.
  if (dados.exigencia != null && dados.exigencia !== "" && !exigenciaValida(dados.exigencia))
    erros.push({ nivel: "erro" as const, codigo: "EXIGENCIA_INVALIDA", mensagem: "Tipo de atividade inválido." });
  if (exigeTipo && dados.categoria_id === CATEGORIA_APOIO_OUTRO_SETOR && !exigenciaValida(dados.exigencia))
    erros.push({ nivel: "erro" as const, codigo: "SEM_EXIGENCIA", mensagem: "Diga o que a pessoa fez (ou “Não sei informar”)." });
  // Empréstimo: tira a pessoa da rota na janela — sem pessoa e horário não há janela, e fora
  // do "Apoio a outro setor" o horário não contaria como apoio.
  if (dados.libera_rota != null && typeof dados.libera_rota !== "boolean")
    erros.push({ nivel: "erro" as const, codigo: "EMPRESTIMO_INVALIDO", mensagem: "Empréstimo inválido." });
  if (
    dados.libera_rota === true &&
    (dados.categoria_id !== CATEGORIA_APOIO_OUTRO_SETOR || !dados.funcionario_id || !horaValida(dados.inicio ?? "") || !horaValida(dados.fim ?? "") || !((dados.fim ?? "") > (dados.inicio ?? "")))
  )
    erros.push({ nivel: "erro" as const, codigo: "EMPRESTIMO_SEM_HORARIO", mensagem: "Empréstimo precisa de pessoa, início e fim (Apoio a outro setor)." });
  // Cessão: só no empréstimo, para outra sede. É ela que abre a agenda do destino à pessoa.
  if (dados.sede_destino_id != null && dados.sede_destino_id !== "") {
    if (typeof dados.sede_destino_id !== "string" || dados.libera_rota !== true || dados.sede_destino_id === dados.sede_id)
      erros.push({ nivel: "erro" as const, codigo: "CESSAO_INVALIDA", mensagem: "A cessão é um empréstimo para outra sede." });
  }
  // "Assume a rota de": só na cessão, e não a rota da própria cedida.
  if (dados.assume_rota_de != null && dados.assume_rota_de !== "") {
    // Formato de id antes de ler: "a/b" derruba o `doc()` do Firestore (500 em vez de recusa).
    if (typeof dados.assume_rota_de !== "string" || !/^[\w-]{1,100}$/u.test(dados.assume_rota_de) || !dados.sede_destino_id || dados.libera_rota !== true || dados.assume_rota_de === dados.funcionario_id)
      erros.push({ nivel: "erro" as const, codigo: "ASSUME_ROTA_INVALIDO", mensagem: "“Assume a rota de” só vale na cessão, com alguém da sede que recebe." });
  }
  if (!dados.sede_id) erros.push({ nivel: "erro" as const, codigo: "SEM_SEDE", mensagem: "Informe a sede." });
  // Id que não é texto derruba o `doc()` do Firestore: viraria 500 em vez de recusa.
  if ([dados.sede_id, dados.funcionario_id, dados.local_id, dados.categoria_id, dados.supervisor_id].some((v) => v != null && typeof v !== "string"))
    erros.push({ nivel: "erro" as const, codigo: "VINCULO_INVALIDO", mensagem: "Sede, funcionário, local ou categoria inválidos." });
  if (typeof dados.descricao !== "string" || !dados.descricao.trim())
    erros.push({ nivel: "erro" as const, codigo: "SEM_DESCRICAO", mensagem: "Descreva o serviço/ocorrência." });
  // A data entra na conta da ocupação: uma inválida criava um dia fantasma no período.
  if (typeof dados.data !== "string" || !dataReal(dados.data))
    erros.push({ nivel: "erro" as const, codigo: "DATA_INVALIDA", mensagem: "Informe uma data válida." });
  if (dados.tipo !== "eventual" && dados.tipo !== "imprevisto")
    erros.push({ nivel: "erro" as const, codigo: "TIPO_INVALIDO", mensagem: "Escolha o tipo." });
  if (dados.observacao != null && typeof dados.observacao !== "string")
    erros.push({ nivel: "erro" as const, codigo: "OBSERVACAO_INVALIDA", mensagem: "Observação inválida." });
  for (const hora of [dados.inicio, dados.fim])
    if (hora != null && hora !== "" && !horaValida(hora))
      erros.push({ nivel: "erro" as const, codigo: "HORA_INVALIDA", mensagem: "Informe um horário válido (HH:mm)." });
  const comHorario = horaValida(dados.inicio) && horaValida(dados.fim);
  // Com horário invertido, nada contaria e a queixa original voltaria sem aviso.
  if (comHorario && dados.fim! <= dados.inicio!)
    erros.push({ nivel: "erro" as const, codigo: "HORARIO_INVERTIDO", mensagem: "O fim precisa ser depois do início." });
  // Com horário, o tempo digitado é descartado: não há por que recusar por causa dele.
  // Sem horário, tem de haver tempo: com 0, gravava e o mostrador não mudava, a mesma
  // queixa que trouxe o eventual para a ocupação (auditoria, 04/11/2026).
  const tempoCru = dados.tempo_min as unknown;
  const tempo = typeof tempoCru === "number" || (typeof tempoCru === "string" && tempoCru.trim()) ? Number(tempoCru) : NaN;
  // Depois de arredondar: é o que grava, e 0,4 min viraria o mesmo zero.
  if (!comHorario && (!Number.isFinite(tempo) || Math.round(tempo) <= 0 || tempo > MAX_MINUTOS_EVENTUAL))
    erros.push({ nivel: "erro" as const, codigo: "TEMPO_INVALIDO", mensagem: "Informe início e fim, ou o tempo em minutos (até 1.440)." });
  if (erros.length) throw new ErroValidacao(erros);
}

async function validarVinculos(dados: DadosEventual): Promise<void> {
  const ds = await getDataSource();
  const [sede, funcionario, local, categoria, destino] = await Promise.all([
    ds.obter("sedes", dados.sede_id),
    dados.funcionario_id ? ds.obter("funcionarios", dados.funcionario_id) : Promise.resolve(null),
    dados.local_id ? ds.obter("locais", dados.local_id) : Promise.resolve(null),
    dados.categoria_id ? ds.obter("categorias", dados.categoria_id) : Promise.resolve(null),
    dados.sede_destino_id ? ds.obter("sedes", dados.sede_destino_id) : Promise.resolve(null),
  ]);
  const erros = [];
  if (!sede)
    erros.push({ nivel: "erro" as const, codigo: "SEDE_INEXISTENTE", mensagem: "Sede informada não existe." });
  if (dados.sede_destino_id && !destino)
    erros.push({ nivel: "erro" as const, codigo: "SEDE_INEXISTENTE", mensagem: "Sede de destino não existe." });
  // Pessoa fora do quadro no dia não é cedida: ela não aparece em agenda nenhuma. Mesma mensagem da
  // pessoa que não existe: quem pede é de outra sede e não fica sabendo do desligamento.
  if (dados.sede_destino_id && funcionario && !noQuadro(funcionario, String(dados.data ?? "")))
    erros.push({ nivel: "erro" as const, codigo: "FUNC_INEXISTENTE", mensagem: "Escolha a pessoa." });
  if (dados.funcionario_id && !funcionario)
    erros.push({ nivel: "erro" as const, codigo: "FUNC_INEXISTENTE", mensagem: dados.sede_destino_id ? "Escolha a pessoa." : "Funcionário não existe." });
  else if (funcionario && funcionario.sede_id !== dados.sede_id)
    erros.push({ nivel: "erro" as const, codigo: "FUNC_OUTRA_SEDE", mensagem: "Funcionário não pertence à sede informada." });
  if (dados.local_id && !local)
    erros.push({ nivel: "erro" as const, codigo: "LOCAL_INEXISTENTE", mensagem: "Local não existe." });
  else if (local && local.sede_id !== dados.sede_id)
    erros.push({ nivel: "erro" as const, codigo: "LOCAL_OUTRA_SEDE", mensagem: "Local não pertence à sede informada." });
  // A rota assumida é de alguém da sede que RECEBE, no quadro no dia: nunca da origem nem de uma terceira.
  if (dados.assume_rota_de && dados.sede_destino_id) {
    const titular = await ds.obter("funcionarios", dados.assume_rota_de);
    if (!titular || titular.sede_id !== dados.sede_destino_id || !noQuadro(titular, String(dados.data ?? "")))
      erros.push({ nivel: "erro" as const, codigo: "ASSUME_ROTA_INVALIDO", mensagem: "Escolha de quem é a rota que ela assume." });
  }
  if (dados.categoria_id && !categoria)
    erros.push({ nivel: "erro" as const, codigo: "CATEGORIA_INEXISTENTE", mensagem: "Categoria não existe." });
  if (erros.length) throw new ErroValidacao(erros);
}

/** Lista por intervalo de data (campo único) + filtro de sede em memória. */
/** Um empréstimo não passa de um mês num lançamento: acima disso é transferência, não empréstimo. */
export const MAX_DIAS_EMPRESTIMO = 31;

/**
 * Os dias de um lançamento: só a data, ou — no empréstimo com "Até" — cada dia de trabalho da
 * pessoa no período (pula a folga pela escala e o feriado da sede). Recusa período invertido,
 * longo demais ou sem nenhum dia de trabalho.
 */
export async function diasDoLancamento(dados: Partial<DadosEventual>, ate: unknown): Promise<string[]> {
  const inicio = String(dados.data ?? "");
  if (ate == null || ate === "" || ate === inicio) return [inicio];
  const recusa = (mensagem: string) => new ErroValidacao([{ nivel: "erro", codigo: "PERIODO_INVALIDO", mensagem }]);
  if (dados.libera_rota !== true) throw recusa("Vários dias de uma vez só no empréstimo.");
  if (typeof ate !== "string" || !dataReal(ate) || !dataReal(inicio) || ate < inicio) throw recusa("Informe um \"até\" depois do início.");
  const datas: string[] = [];
  for (let d = inicio; d <= ate; d = somarDias(d, 1)) {
    datas.push(d);
    if (datas.length > MAX_DIAS_EMPRESTIMO) throw recusa(`Empréstimo de até ${MAX_DIAS_EMPRESTIMO} dias por lançamento.`);
  }
  const ds = await getDataSource();
  const [funcionario, feriados] = await Promise.all([ds.obter("funcionarios", String(dados.funcionario_id ?? "")), ds.listar("feriados")]);
  // Outra sede responde igual a inexistente: a resposta não diz que a pessoa existe nem a folga
  // dela a quem opera outra sede (revisão de segurança, 24/11/2026).
  if (!funcionario || funcionario.sede_id !== dados.sede_id) throw recusa("Escolha a pessoa.");
  const uteis = datas.filter((d) => jornadaDoDia(funcionario, d).trabalha && !feriadoDoDia(feriados, funcionario.sede_id, d));
  if (!uteis.length) throw recusa("Nenhum dia de trabalho da pessoa nesse período.");
  return uteis;
}

export async function getServicosEventuais(
  de?: string,
  ate?: string,
  sede?: string,
): Promise<ServicoEventual[]> {
  const ds = await getDataSource();
  const cond = [];
  if (de) cond.push({ campo: "data", op: ">=" as const, valor: de });
  if (ate) cond.push({ campo: "data", op: "<=" as const, valor: ate });
  const lista = cond.length
    ? await ds.consultar("servicos_eventuais", cond)
    : await ds.listar("servicos_eventuais");
  return sede ? lista.filter((e) => e.sede_id === sede) : lista;
}

export async function createServicoEventual(
  corpo: DadosEventual,
  autor: string,
): Promise<ServicoEventual> {
  const dados = soCamposDoEventual(corpo);
  validar(dados, true);
  await validarVinculos(dados);
  const ds = await getDataSource();
  // A mesma pessoa não vai para dois lugares na mesma hora: com duas cessões sobrepostas, as
  // duas sedes contariam com ela.
  if (dados.libera_rota === true) {
    const doDia = (await ds.consultar("servicos_eventuais", [{ campo: "funcionario_id", op: "==", valor: dados.funcionario_id }]))
      .filter((e) => e.libera_rota === true && e.data === dados.data);
    if (doDia.some((e) => e.inicio < dados.fim && dados.inicio < e.fim))
      throw new ErroValidacao([{ nivel: "erro", codigo: "EMPRESTIMO_SOBREPOSTO", mensagem: "Essa pessoa já está emprestada nesse horário." }]);
  }
  const agora = agoraISO();
  return ds.criar("servicos_eventuais", {
    ...dados,
    id: novoId(), // depois do spread: id do corpo não sobrescreve registro alheio
    // Com início e fim, grava o tempo do horário: é ele que conta na ocupação, e a
    // lista mostrava outro número quando o digitado era diferente.
    tempo_min: Math.round(minutosDoEventual(dados)),
    criado_por: autor,
    criado_em: agora,
    atualizado_por: autor,
    atualizado_em: agora,
  });
}

export async function updateServicoEventual(
  id: string,
  corpo: Partial<DadosEventual>,
  autor: string,
): Promise<ServicoEventual> {
  // `supervisor_id` é de quem registrou: a rota o define na criação, e editar não muda.
  // O destino da cessão também não muda: editar não pode mandar a pessoa para uma sede que não pediu.
  // A rota assumida idem: editar não passa a agenda de outra pessoa do destino para a cedida.
  const { supervisor_id: _registrouQuem, sede_destino_id: _destino, assume_rota_de: _assume, ...mudancas } = soCamposDoEventual(corpo);
  const ds = await getDataSource();
  const atual = await ds.obter("servicos_eventuais", id);
  if (!atual) throw new Error("Registro não encontrado.");
  const destino = { ...atual, ...mudancas };
  // O legado sem tipo continua editável; o que não pode é apagar o tipo nem virar apoio sem ele.
  // A tela manda o formulário inteiro (o legado vai com exigencia ""): conta só se o valor mudou.
  validar(
    destino,
    (mudancas.exigencia !== undefined && (mudancas.exigencia ?? "") !== (atual.exigencia ?? "")) ||
      (mudancas.categoria_id !== undefined && mudancas.categoria_id !== atual.categoria_id),
  );
  // A rota assumida foi conferida ao pedir e não muda: a titular desligada depois não trava a edição.
  await validarVinculos({ ...destino, assume_rota_de: undefined });
  // Com "Assume a rota de", a data e o horário decidem quando a rota de alguém do destino passa para
  // a cedida: quem não opera o destino não pode mudá-los pela edição (revisão de segurança, 11/12/2026).
  if (atual.assume_rota_de && (["data", "inicio", "fim"] as const).some((k) => mudancas[k] !== undefined && mudancas[k] !== atual[k]))
    throw new ErroValidacao([{ nivel: "erro", codigo: "CESSAO_COM_ROTA", mensagem: "Esta cessão assume a rota de alguém: para mudar o dia ou o horário, exclua e peça de novo." }]);
  // Cessão: trocar a pessoa daria à outra sede alguém que ela não pediu. Exclua e peça de novo.
  if (atual.sede_destino_id && mudancas.funcionario_id !== undefined && mudancas.funcionario_id !== atual.funcionario_id)
    throw new ErroValidacao([{ nivel: "erro", codigo: "CESSAO_INVALIDA", mensagem: "A pessoa da cessão não se troca: exclua e lance de novo." }]);
  // A mesma trava do lançamento: editar não põe a pessoa em dois empréstimos ao mesmo tempo.
  if (destino.libera_rota === true && destino.funcionario_id) {
    const doDia = (await ds.consultar("servicos_eventuais", [{ campo: "funcionario_id", op: "==", valor: destino.funcionario_id }]))
      .filter((e) => e.id !== id && e.libera_rota === true && e.data === destino.data);
    if (doDia.some((e) => e.inicio < destino.fim && destino.inicio < e.fim))
      throw new ErroValidacao([{ nivel: "erro", codigo: "EMPRESTIMO_SOBREPOSTO", mensagem: "Essa pessoa já está emprestada nesse horário." }]);
  }
  return ds.atualizar("servicos_eventuais", id, {
    ...mudancas,
    tempo_min: Math.round(minutosDoEventual(destino)),
    atualizado_por: autor,
    atualizado_em: agoraISO(),
  });
}

export async function deleteServicoEventual(id: string): Promise<void> {
  const ds = await getDataSource();
  await ds.excluir("servicos_eventuais", id);
}
