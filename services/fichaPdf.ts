/**
 * Gera as fichas de rotina como PDF de LAYOUT FIXO (pdf-lib), usando a mesma
 * geometria do leitor OMR (lib/fichaGeometria). É a ficha "oficial" para
 * impressão — o que sai daqui é lido com 100% de confiança por lib/omr.
 */
import { ocupaHorario } from "@/lib/calculations";
import { readFile } from "fs/promises";
import path from "path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { getDataSource } from "@/lib/datasource";
import { getAusencias } from "./ausenciasService";
import { getRotinasPeriodo } from "./rotinasService";
import { getServicosEventuais } from "./servicosEventuaisService";
import { blocosNoEmprestimo, cessaoQueCobre } from "@/lib/emprestimo";
import { noQuadro } from "@/lib/desligamento";
import type { Funcionario, RotinaPlanejada } from "@/types";
import { CAPACIDADE_TAREFAS, CARD, cabeNaFicha, fatiarEmPaginas, declaracaoPos, epiTopo, FID_LADO, fidRects, CAIXA_LADO, PAGINA, TAREFA, tarefaY, deltaTarefas, codigoLinha } from "@/lib/fichaGeometria";
import { formatarDataBR, formatarDuracao, hhmmParaMin } from "@/lib/dateUtils";

const TINTA = rgb(0.13, 0.19, 0.15);
const CINZA = rgb(0.3, 0.34, 0.3);
const CINZA3 = rgb(0.45, 0.45, 0.42);
const ACENTO = rgb(0.61, 0.05, 0.22);
const LINHA = rgb(0.8, 0.78, 0.7);
const PRETO = rgb(0, 0, 0);

const ROT_SERVICO: Record<string, string> = { pesada: "pesada", desincrustante: "desincrustante" };

interface LinhaFicha {
  ini: string;
  fim: string;
  nome: string;
  servico?: string;
  local: string;
  dur: string;
}
interface FichaInput {
  nome: string;
  sedeNome: string;
  dataBR: string;
  qr: string;
  tarefas: LinhaFicha[];
  epis: string[];
  /** 1-based. Só aparece impresso quando a pessoa tem mais de uma página. */
  pagina: number;
  paginas: number;
}

function trunc(font: PDFFont, s: string, size: number, maxW: number): string {
  if (font.widthOfTextAtSize(s, size) <= maxW) return s;
  let r = s;
  while (r.length > 1 && font.widthOfTextAtSize(r + "…", size) > maxW) r = r.slice(0, -1);
  return r + "…";
}

function colunas() {
  const { x0, x1 } = CARD;
  const defs: [string, number][] = [["Horário", 64], ["Tarefa", 178], ["Local", 90], ["Tempo", 44], ["Feito", 40], ["Anotações", 0]];
  const usable = x1 - x0;
  const fixo = defs.reduce((s, [, w]) => s + w, 0);
  let acc = x0;
  return defs.map(([n, w]) => {
    const larg = w || usable - fixo;
    const o = { nome: n, x: acc, w: larg };
    acc += larg;
    return o;
  });
}

function desenhaX(page: PDFPage, cx: number, cy: number) {
  const r = CAIXA_LADO / 2 - 1.5;
  page.drawLine({ start: { x: cx - r, y: cy - r }, end: { x: cx + r, y: cy + r }, thickness: 1.6, color: PRETO });
  page.drawLine({ start: { x: cx - r, y: cy + r }, end: { x: cx + r, y: cy - r }, thickness: 1.6, color: PRETO });
}

async function desenhaFicha(
  doc: PDFDocument,
  fonts: { reg: PDFFont; bold: PDFFont; obl: PDFFont },
  logo: { img: PDFImage; asp: number } | null,
  f: FichaInput,
  marcarTodas: boolean,
) {
  // Mais tarefas do que cabe = ficha ERRADA, não ficha apertada: as marcas se
  // sobrepõem à declaração de EPI e as últimas caixas caem fora da página. Como
  // este papel é assinado, é melhor uma página dizendo o que houve do que uma
  // ficha que parece boa e é lida errado. Falha só nesta pessoa — o resto da
  // sede continua imprimindo.
  if (!cabeNaFicha(f.tarefas.length)) {
    const aviso = doc.addPage([PAGINA.W, PAGINA.H]);
    aviso.drawText(`Ficha não emitida: ${f.nome}`, { x: 60, y: PAGINA.H - 90, size: 14, font: fonts.bold, color: ACENTO });
    const texto = [
      `${f.tarefas.length} tarefas no dia — a ficha comporta ${CAPACIDADE_TAREFAS}.`,
      "",
      "Acima disso as caixas de marcação passam por cima da declaração de EPIs",
      "e as últimas saem fora da página, então a leitura sairia errada.",
      "",
      "O que fazer agora: imprimir por turno (filtrar a agenda) ou registrar",
      "esta pessoa pelo acompanhamento digital, em vez da ficha em papel.",
    ];
    texto.forEach((linha, i) => {
      aviso.drawText(linha, { x: 60, y: PAGINA.H - 120 - i * 16, size: 10, font: fonts.reg, color: TINTA });
    });
    return;
  }

  const page = doc.addPage([PAGINA.W, PAGINA.H]);
  const { x0, x1, yBot, yTop } = CARD;
  const { reg, bold, obl } = fonts;

  page.drawRectangle({ x: x0, y: yBot, width: x1 - x0, height: yTop - yBot, borderColor: TINTA, borderWidth: 1.4 });
  for (const [fx, fy] of fidRects()) page.drawRectangle({ x: fx, y: fy, width: FID_LADO, height: FID_LADO, color: PRETO });

  // cabeçalho: logo + nome + sede·data
  let nomeX = x0 + 18;
  if (logo) {
    const lw = 150, lh = lw / logo.asp;
    page.drawImage(logo.img, { x: x0 + 6, y: yTop - 8 - FID_LADO - 5 - lh, width: lw, height: lh });
    nomeX = x0 + 6 + lw + 22;
  }
  page.drawText(f.nome, { x: nomeX, y: yTop - 44, size: 18, font: bold, color: TINTA });
  // "Página 1 de 2" só aparece quando há mais de uma: numa ficha de folha única
  // seria ruído, e em duas é a diferença entre a pessoa saber que falta assinar
  // a outra ou achar que o dia dela acabou no meio.
  const marcaPagina = f.paginas > 1 ? `  -  Página ${f.pagina} de ${f.paginas}` : "";
  page.drawText(`${f.sedeNome}  -  ${f.dataBR}${marcaPagina}`, { x: nomeX, y: yTop - 59, size: 9, font: reg, color: CINZA });

  // QR (o leitor o localiza sozinho — posição é só visual)
  const qrPng = await doc.embedPng(await QRCode.toBuffer(f.qr, { margin: 1, scale: 6 }));
  page.drawImage(qrPng, { x: x1 - 70, y: yTop - 76, width: 52, height: 52 });
  page.drawText("LEITURA", { x: x1 - 60, y: yTop - 84, size: 6, font: reg, color: PRETO });

  // tabela
  const cols = colunas();
  const ty = 686;
  page.drawLine({ start: { x: x0, y: ty + 10 }, end: { x: x1, y: ty + 10 }, thickness: 0.6, color: TINTA });
  for (const c of cols) {
    const t = c.nome.toUpperCase();
    if (c.nome === "Feito") page.drawText(t, { x: c.x + c.w / 2 - bold.widthOfTextAtSize(t, 7.5) / 2, y: ty, size: 7.5, font: bold, color: CINZA });
    else page.drawText(t, { x: c.x + 4, y: ty, size: 7.5, font: bold, color: CINZA });
  }
  page.drawLine({ start: { x: x0, y: ty - 6 }, end: { x: x1, y: ty - 6 }, thickness: 0.5, color: LINHA });

  const nT = f.tarefas.length;
  const dT = deltaTarefas(nT);
  f.tarefas.forEach((t, idx) => {
    const i = idx + 1;
    const cy = tarefaY(i, nT); // centro da caixa (espaçamento dinâmico)
    const baseY = cy - 4; // baseline do texto da linha
    page.drawText(`${t.ini}-${t.fim}`, { x: cols[0].x + 4, y: baseY, size: 8, font: reg, color: TINTA });
    const lab = trunc(bold, t.nome, 8, cols[1].w - 8);
    page.drawText(lab, { x: cols[1].x + 4, y: baseY, size: 8, font: bold, color: TINTA });
    if (t.servico && ROT_SERVICO[t.servico]) {
      const wl = bold.widthOfTextAtSize(lab, 8);
      const tag = `  · ${ROT_SERVICO[t.servico]}`;
      if (4 + wl + obl.widthOfTextAtSize(tag, 7) <= cols[1].w - 4)
        page.drawText(tag, { x: cols[1].x + 4 + wl, y: baseY, size: 7, font: obl, color: CINZA3 });
    }
    page.drawText(trunc(reg, t.local, 8, cols[2].w - 6), { x: cols[2].x + 4, y: baseY, size: 8, font: reg, color: TINTA });
    page.drawText(t.dur, { x: cols[3].x + 4, y: baseY, size: 8, font: reg, color: TINTA });
    page.drawRectangle({ x: TAREFA.x - 6, y: cy - 6, width: CAIXA_LADO, height: CAIXA_LADO, borderColor: PRETO, borderWidth: 1.2 });
    if (marcarTodas) desenhaX(page, TAREFA.x, cy);
    page.drawLine({ start: { x: x0, y: cy - dT / 2 }, end: { x: x1, y: cy - dT / 2 }, thickness: 0.5, color: LINHA });
  });

  // instrução (abaixo da última linha)
  const ultimaY = tarefaY(nT, nT) - dT / 2;
  page.drawText(
    "Marque um X dentro da caixa do que foi feito. Não escreva sobre os quadrados pretos dos cantos.",
    { x: x0 + 12, y: ultimaY - 14, size: 7.5, font: reg, color: CINZA3 },
  );

  // EPIs no rodapé — UMA declaração (ORK3), não uma caixa por item. Os nomes
  // seguem impressos: a declaração precisa dizer o que de fato foi usado, senão
  // o registro perde valor (a assinatura vale como prova).
  const topoEpi = epiTopo(nT);
  let fimDeclaracao = topoEpi;
  if (f.epis.length) {
    page.drawText("EPIS DESTE DIA", { x: x0 + 12, y: topoEpi + 6, size: 8, font: bold, color: ACENTO });
    const { x: cx, y: cy } = declaracaoPos(nT);
    page.drawRectangle({ x: cx - 6, y: cy - 6, width: CAIXA_LADO, height: CAIXA_LADO, borderColor: PRETO, borderWidth: 1.2 });
    if (marcarTodas) desenhaX(page, cx, cy);
    page.drawText("Declaro que utilizei os EPIs abaixo nas atividades de hoje:", {
      x: cx + 14, y: cy - 3, size: 9, font: bold, color: TINTA,
    });
    // Nomes quebrados por largura, SEM teto de linhas: a declaração diz "os
    // EPIs abaixo", então omitir um item a esvaziaria. O bloco de Observações
    // acompanha (fimDeclaracao é calculado a partir daqui).
    const larguraMax = CARD.x1 - (x0 + 12) - 12;
    const linhasNomes: string[] = [];
    let atual = "";
    for (const nome of f.epis) {
      const tentativa = atual ? `${atual} · ${nome}` : nome;
      if (reg.widthOfTextAtSize(tentativa, 8.5) > larguraMax && atual) {
        linhasNomes.push(atual);
        atual = nome;
      } else atual = tentativa;
    }
    if (atual) linhasNomes.push(atual);
    linhasNomes.forEach((linha, i) => {
      page.drawText(trunc(reg, linha, 8.5, larguraMax), {
        x: x0 + 12, y: cy - 18 - i * 11, size: 8.5, font: reg, color: TINTA,
      });
    });
    fimDeclaracao = cy - 18 - linhasNomes.length * 11;
  }

  // Observações / ocorrências — logo abaixo do que veio antes (EPIs ou tarefas).
  const fimAcima = f.epis.length ? fimDeclaracao : ultimaY - 24;
  const obsTop = Math.max(178, Math.min(228, fimAcima - 24));
  page.drawText("OBSERVAÇÕES / OCORRÊNCIAS DO DIA:", { x: x0 + 12, y: obsTop, size: 8, font: bold, color: ACENTO });
  for (const ly of [obsTop - 20, obsTop - 44, obsTop - 68]) {
    page.drawLine({ start: { x: x0 + 12, y: ly }, end: { x: x1 - 12, y: ly }, thickness: 0.5, color: LINHA });
  }

  // assinaturas
  const sy = yBot + 44;
  page.drawLine({ start: { x: x0 + 30, y: sy }, end: { x: x0 + 230, y: sy }, thickness: 0.8, color: TINTA });
  page.drawLine({ start: { x: x1 - 230, y: sy }, end: { x: x1 - 30, y: sy }, thickness: 0.8, color: TINTA });
  page.drawText("Assinatura do funcionário", { x: x0 + 130 - reg.widthOfTextAtSize("Assinatura do funcionário", 8) / 2, y: sy - 12, size: 8, font: reg, color: CINZA });
  page.drawText("Assinatura do supervisor", { x: x1 - 130 - reg.widthOfTextAtSize("Assinatura do supervisor", 8) / 2, y: sy - 12, size: 8, font: reg, color: CINZA });
}

/**
 * As fichas de um ou mais dias, em ordem de DIA (todas as de segunda, depois as
 * de terça…): é o maço que o supervisor entrega a cada manhã (pedido do dono,
 * 22/10/2026: imprimir a semana de uma vez, em vez de dia por dia). Dia sem
 * nada planejado não gera folha. Lê o período uma vez só, não um dia por vez.
 */
export async function montarEntradas(sedeId: string, datas: string[]): Promise<FichaInput[]> {
  if (datas.length === 0) return [];
  const ds = await getDataSource();
  const [sede, funcs, rotinasDoPeriodo, tarefas, locais, requisitos, ausenciasTodas, eventuais] = await Promise.all([
    ds.obter("sedes", sedeId),
    ds.consultar("funcionarios", [{ campo: "sede_id", op: "==", valor: sedeId }]),
    // Composta (sede + intervalo de data), já indexada: antes lia o dia de todas
    // as sedes e filtrava em memória.
    getRotinasPeriodo(datas[0], datas[datas.length - 1], sedeId),
    ds.consultar("tarefas", [{ campo: "sede_id", op: "==", valor: sedeId }]),
    ds.consultar("locais", [{ campo: "sede_id", op: "==", valor: sedeId }]),
    ds.listar("requisitos"),
    // Só as que alcançam o período (antes: todas as ausências da história da sede).
    getAusencias({ de: datas[0], ate: datas[datas.length - 1], sedeId }),
    // Empréstimos e cessões do período, de qualquer sede: os desta (a pessoa sai da rota na janela)
    // e os recebidos por ela (a cedida trabalha aqui na janela).
    getServicosEventuais(datas[0], datas[datas.length - 1]),
  ]);
  const tPorId = new Map(tarefas.map((t) => [t.id, t]));
  const lPorId = new Map(locais.map((l) => [l.id, l]));
  const reqPorId = new Map(requisitos.map((r) => [r.id, r]));
  const sedeNome = sede?.nome_sede ?? sedeId;
  // Na janela do empréstimo a pessoa não está aqui: o bloco dela é de quem cobrir, não dela.
  // Só os empréstimos gravados por ESTA sede: um antigo, de quando a pessoa era de outra, não vale aqui.
  const emprestada = blocosNoEmprestimo(rotinasDoPeriodo, eventuais.filter((e) => e.sede_id === sedeId));

  // Cessão (11/12/2026): a pessoa de outra sede cedida a esta é da equipe daqui na janela — a ficha
  // dela sai aqui, só com os blocos que a cessão cobre. Sem cessão (devolvida, tomada de volta) não
  // sai: o bloco é da cobertura. Mesma régua da agenda: ela ainda é da sede que cedeu e está no quadro.
  const daSede = new Set(funcs.map((f) => f.id));
  const idsDeFora = [...new Set(rotinasDoPeriodo.map((r) => r.funcionario_id))].filter((id) => !daSede.has(id));
  const deFora = (await Promise.all(idsDeFora.map((id) => ds.obter("funcionarios", id)))).filter((f): f is Funcionario => !!f);
  const ausenciasDeFora = await Promise.all(deFora.map((f) => ds.consultar("ausencias", [{ campo: "funcionario_id", op: "==", valor: f.id }])));
  const cobertoPorCessao = (f: Funcionario, r: RotinaPlanejada) =>
    noQuadro(f, r.data) &&
    !!cessaoQueCobre(eventuais.filter((e) => e.sede_id === f.sede_id), f.id, sedeId, r.data, r.inicio_planejado, r.fim_planejado);

  const entradas: FichaInput[] = [];
  for (const data of datas) {
    const rotinas = rotinasDoPeriodo.filter((r) => r.data === data);
    const ausentes = new Set([
      ...ausenciasTodas.filter((a) => a.data_inicio <= data && data <= a.data_fim).map((a) => a.funcionario_id),
      ...deFora.filter((_, i) => ausenciasDeFora[i].some((a) => a.data_inicio <= data && data <= a.data_fim)).map((f) => f.id),
    ]);
    const dataBR = formatarDataBR(data);
    for (const f of [...funcs, ...deFora].filter((x) => x.ativo && !ausentes.has(x.id))) {
      const daqui = daSede.has(f.id);
      const doFunc = rotinas
        .filter((r) => r.funcionario_id === f.id && ocupaHorario(r) && !emprestada.has(r.id) && (daqui || cobertoPorCessao(f, r)))
        .sort((a, b) => hhmmParaMin(a.inicio_planejado) - hhmmParaMin(b.inicio_planejado));
      if (!doFunc.length) continue;

      const tarefasFicha: LinhaFicha[] = doFunc.map((r) => {
        const t = tPorId.get(r.tarefa_id);
        const l = lPorId.get(r.local_id);
        return {
          ini: r.inicio_planejado,
          fim: r.fim_planejado,
          nome: t?.nome_tarefa ?? "Tarefa",
          servico: t?.tipo_servico,
          local: l ? `${l.nome_local} (${l.andar})` : "",
          dur: formatarDuracao(r.tempo_previsto_min),
        };
      });
      // Uma ENTRADA POR PÁGINA. Quem tem mais tarefas do que cabe numa folha ganha
      // quantas folhas precisar — antes disto a ficha saía com as marcas por cima
      // da declaração de EPI e as últimas caixas fora da página (a CESIU tem
      // pessoas com 54 blocos no dia).
      const paginasRotinas = fatiarEmPaginas(doFunc);
      const paginasTarefas = fatiarEmPaginas(tarefasFicha);
      paginasRotinas.forEach((rotinasDaPagina, i) => {
        // Códigos e nº de tarefas do QR são os DESTA página: cada folha é lida
        // sozinha, e o leitor usa esse `n` para a geometria.
        const codigos = rotinasDaPagina.map((r) =>
          codigoLinha(r.funcionario_id, r.tarefa_id, r.inicio_planejado),
        );
        // ORK3 = mesmo formato do ORK2, mas o bloco de EPI é UMA declaração. A
        // versão no QR é o que faz o leitor escolher a geometria certa — fichas
        // ORK2 já impressas continuam sendo lidas pelo layout antigo.
        const qr = `ORK3|${sedeId}|${data}|${f.id}|${rotinasDaPagina.length}|${codigos.join(",")}`;
        // EPIs DESTA página: declarar os do dia inteiro numa folha que só cobre a
        // manhã faria a pessoa afirmar mais do que a folha registra.
        const episDaPagina: string[] = [];
        const jaNaPagina = new Set<string>();
        for (const r of rotinasDaPagina) {
          for (const id of (tPorId.get(r.tarefa_id)?.requisitos ?? "").split(",").filter(Boolean)) {
            const req = reqPorId.get(id);
            if (req?.tipo === "epi" && !jaNaPagina.has(req.nome)) {
              jaNaPagina.add(req.nome);
              episDaPagina.push(req.nome);
            }
          }
        }
        entradas.push({
          nome: f.nome,
          sedeNome,
          dataBR,
          qr,
          tarefas: paginasTarefas[i],
          epis: episDaPagina,
          pagina: i + 1,
          paginas: paginasRotinas.length,
        });
      });
    }
  }
  return entradas;
}

/** Monta o PDF: uma página (ou mais) por funcionário com rotina, dia a dia. */
export async function gerarFichasPdf(
  sedeId: string,
  datas: string | string[],
  opts: { marcarTodas?: boolean } = {},
): Promise<{ bytes: Uint8Array; fichas: number }> {
  const lista = [...new Set(typeof datas === "string" ? [datas] : datas)].sort();
  const entradas = await montarEntradas(sedeId, lista);

  const doc = await PDFDocument.create();
  const fonts = {
    reg: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    obl: await doc.embedFont(StandardFonts.HelveticaOblique),
  };
  let logo: { img: PDFImage; asp: number } | null = null;
  try {
    const bytes = await readFile(path.join(process.cwd(), "public", "logo-horizontal-fundo-claro.png"));
    const img = await doc.embedPng(bytes);
    logo = { img, asp: img.width / img.height };
  } catch {
    logo = null;
  }

  if (!entradas.length) {
    // página única avisando que não há fichas
    const page = doc.addPage([PAGINA.W, PAGINA.H]);
    const periodo =
      lista.length > 1
        ? `de ${formatarDataBR(lista[0])} a ${formatarDataBR(lista[lista.length - 1])}`
        : `para ${formatarDataBR(lista[0] ?? "")}`;
    page.drawText(`Sem rotinas planejadas ${periodo} nesta sede.`, { x: 60, y: PAGINA.H - 80, size: 12, font: fonts.reg, color: TINTA });
  } else {
    for (const e of entradas) await desenhaFicha(doc, fonts, logo, e, !!opts.marcarTodas);
  }

  const bytes = await doc.save();
  return { bytes, fichas: entradas.length };
}
