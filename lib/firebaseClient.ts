/**
 * Implementação do DataSource sobre o Firebase Firestore (banco definitivo).
 *
 * Cada tabela vira uma coleção; cada registro é um documento cujo ID é o
 * próprio campo `id`. Usa o firebase-admin (server-side) com service account —
 * o frontend continua sem acesso direto ao banco, tudo passa pelos serviços.
 *
 * Variáveis de ambiente necessárias (Console Firebase → Configurações do
 * projeto → Contas de serviço → Gerar nova chave privada):
 *   FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
 */
import { FieldValue, getFirestore, type DocumentData, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import { LoteMudou, type CondicaoConsulta, type DataSource, type OperacaoLote, type OpcoesConsulta } from "./datasource";

/** O que `WriteBatch` e `Transaction` têm em comum: o mesmo lote monta nos dois. */
type Escritor = {
  create(ref: DocumentReference, dado: DocumentData): unknown;
  set(ref: DocumentReference, dado: DocumentData): unknown;
  update(ref: DocumentReference, dado: DocumentData): unknown;
  delete(ref: DocumentReference): unknown;
};
import { obterAppAdmin } from "./firebaseAdmin";
import { exigirId, semUndefined } from "./semUndefined";
import { chaveDaAcao, Medidor } from "./medidorLeituras";
import { after } from "next/server";

/**
 * A ação e o pedido, postos nos cabeçalhos pelo middleware (`x-tela`, `x-metodo`, `x-rota`, `x-req`). Fora
 * de uma requisição (script, teste) o `headers()` do Next lança, e a leitura conta como "fora-de-requisicao".
 */
async function acaoAtual(): Promise<{ acao: string; pedido?: string }> {
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    const rota = h.get("x-rota");
    if (!rota) return { acao: chaveDaAcao("fora-de-requisicao", "-", "-") };
    // chaveDaAcao confere tela, método e rota: o cabeçalho pode não ter passado pelo middleware.
    const pedido = h.get("x-req");
    return { acao: chaveDaAcao(h.get("x-tela") ?? "externo", h.get("x-metodo") ?? "-", rota), pedido: pedido && pedido.length <= 64 ? pedido : undefined };
  } catch {
    return { acao: chaveDaAcao("fora-de-requisicao", "-", "-") };
  }
}
import { TABELAS_SO_DE_INCLUSAO, type MapaTabelas, type NomeTabela } from "./schema";

export class FirebaseDataSource implements DataSource {
  private db: Firestore;

  private medidor: Medidor;

  constructor() {
    this.db = getFirestore(obterAppAdmin());
    // Uma escrita por minuto por instância, com incremento (01/12/2026; ver lib/medidorLeituras.ts).
    this.medidor = new Medidor(async (dia, acoes, tabelas) => {
      const inc = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).map(([k, n]) => [k, FieldValue.increment(n)]));
      const porAcao = Object.fromEntries(
        Object.entries(acoes).map(([k, a]) => [k, { leituras: FieldValue.increment(a.leituras), pedidos: FieldValue.increment(a.pedidos) }]),
      );
      await this.db.collection("medicao_leituras").doc(dia).set({ dia, acoes: porAcao, tabelas: inc(tabelas) }, { merge: true });
    });
  }

  /** Conta o que a consulta leu (consulta vazia também cobra uma leitura). */
  private async contarLidos(tabela: string, n: number): Promise<void> {
    const { acao, pedido } = await acaoAtual();
    this.medidor.contar(acao, tabela, Math.max(1, n), pedido);
    // Sem esperar: a leitura não paga a escrita da contagem. Mas não solta no ar: com `after`, a
    // descarga roda depois da resposta e a Vercel segura a função até ela terminar. Solta, ela
    // congelava junto com a função e acordava minutos depois com o prazo estourado
    // ("[medidor] ... DEADLINE_EXCEEDED" nos logs, 14/12/2026) — e a soma se perdia.
    // Fora de um pedido (script, teste) o `after` lança: aí vale o jeito antigo.
    try {
      after(() => this.medidor.talvezDescarregar());
    } catch {
      void this.medidor.talvezDescarregar();
    }
  }

  async listar<K extends NomeTabela>(tabela: K): Promise<MapaTabelas[K][]> {
    const snap = await this.db.collection(tabela).get();
    await this.contarLidos(tabela, snap.size);
    return snap.docs.map((doc) => doc.data() as MapaTabelas[K]);
  }

  async consultar<K extends NomeTabela>(
    tabela: K,
    condicoes: CondicaoConsulta[],
    opcoes?: OpcoesConsulta,
  ): Promise<MapaTabelas[K][]> {
    // Condições sobre um único campo → índice automático (sem índice composto).
    let q: FirebaseFirestore.Query = this.db.collection(tabela);
    for (const c of condicoes) q = q.where(c.campo, c.op, c.valor);
    if (opcoes?.ordenarPor) q = q.orderBy(opcoes.ordenarPor, opcoes.decrescente ? "desc" : "asc");
    if (opcoes?.limite !== undefined) q = q.limit(opcoes.limite);
    const snap = await q.get();
    await this.contarLidos(tabela, snap.size);
    return snap.docs.map((doc) => doc.data() as MapaTabelas[K]);
  }

  async contar(tabela: NomeTabela, condicoes: CondicaoConsulta[]): Promise<number> {
    let q: FirebaseFirestore.Query = this.db.collection(tabela);
    for (const c of condicoes) q = q.where(c.campo, c.op, c.valor);
    const n = (await q.count().get()).data().count;
    // Agregação: uma leitura a cada mil entradas do índice.
    await this.contarLidos(tabela, Math.ceil(n / 1000));
    return n;
  }

  async obter<K extends NomeTabela>(tabela: K, id: string): Promise<MapaTabelas[K] | null> {
    const doc = await this.db.collection(tabela).doc(id).get();
    await this.contarLidos(tabela, 1);
    return doc.exists ? (doc.data() as MapaTabelas[K]) : null;
  }

  async criar<K extends NomeTabela>(tabela: K, registro: MapaTabelas[K]): Promise<MapaTabelas[K]> {
    const id = exigirId(tabela, registro);
    await this.db.collection(tabela).doc(id).set(semUndefined(registro));
    return registro;
  }

  async atualizar<K extends NomeTabela>(
    tabela: K,
    id: string,
    mudancas: Partial<MapaTabelas[K]>,
  ): Promise<MapaTabelas[K]> {
    const ref = this.db.collection(tabela).doc(id);
    // Transação garante leitura+escrita consistentes (o que o Sheets não dava).
    return this.db.runTransaction(async (tx) => {
      const doc = await tx.get(ref);
      if (!doc.exists) throw new Error(`Registro ${id} não encontrado em ${tabela}.`);
      const atualizado = { ...(doc.data() as MapaTabelas[K]), ...semUndefined(mudancas) };
      tx.set(ref, atualizado);
      return atualizado;
    });
  }

  async atualizarSe<K extends NomeTabela>(
    tabela: K,
    id: string,
    condicao: (atual: MapaTabelas[K]) => boolean,
    mudancas: Partial<MapaTabelas[K]>,
  ): Promise<MapaTabelas[K] | null> {
    const ref = this.db.collection(tabela).doc(id);
    return this.db.runTransaction(async (tx) => {
      const doc = await tx.get(ref);
      if (!doc.exists) throw new Error(`Registro ${id} não encontrado em ${tabela}.`);
      if (!condicao(doc.data() as MapaTabelas[K])) return null;
      const atualizado = { ...(doc.data() as MapaTabelas[K]), ...semUndefined(mudancas) };
      tx.set(ref, atualizado);
      return atualizado;
    });
  }

  async excluir(tabela: NomeTabela, id: string): Promise<void> {
    await this.db.collection(tabela).doc(id).delete();
  }

  async excluirSe<K extends NomeTabela>(
    tabela: K,
    ids: string[],
    condicao: (atual: MapaTabelas[K]) => boolean,
  ): Promise<string[]> {
    const excluidos: string[] = [];
    for (let i = 0; i < ids.length; i += 400) {
      const refs = ids.slice(i, i + 400).map((id) => this.db.collection(tabela).doc(id));
      if (!refs.length) continue;
      excluidos.push(
        ...(await this.db.runTransaction(async (tx) => {
          const docs = await tx.getAll(...refs);
          const sai = docs.filter((d) => d.exists && condicao(d.data() as MapaTabelas[K]));
          for (const d of sai) tx.delete(d.ref);
          return sai.map((d) => d.id);
        })),
      );
    }
    return excluidos;
  }

  /**
   * `WriteBatch`: o Firestore aplica tudo ou nada. Dois detalhes que importam:
   *
   * 1. `batch.set()`/`update()` **validam o dado na hora de montar**, antes de
   *    qualquer commit. É por isso que este caminho teria evitado a importação
   *    pela metade da CESIU: o `undefined` estouraria com ZERO documentos
   *    gravados, em vez de 86 locais órfãos.
   * 2. O limite é de **500 escritas por lote**. Acima disso partimos em pedaços,
   *    e a atomicidade passa a valer por pedaço — nunca fica documento pela
   *    metade, mas pode faltar um pedaço inteiro. Quem chama recebe o erro e a
   *    operação é idempotente (id determinístico), então repetir completa.
   * 3. Com `excluir` + `seAinda`, o pedaço vira **transação**: lê os condicionados, confere
   *    e só então grava; condição falhou, nada do pedaço é gravado (`LoteMudou`). O 1º pedaço
   *    confere as condições do lote INTEIRO: conferindo só as dele, uma corrida no 2º pedaço
   *    deixava o 1º gravado — num desligamento retroativo de ~500 blocos, ficha desligada e
   *    evento no Quadro, e a releitura batia no evento já gravado (auditoria, 19/11/2026).
   *    Sobra a janela entre um commit e outro, e cada pedaço seguinte confere de novo os seus.
   */
  async gravarLote(operacoes: OperacaoLote[]): Promise<void> {
    const LIMITE = 500;
    const refDe = (op: OperacaoLote) =>
      this.db.collection(op.tabela).doc(op.tipo === "criar" ? exigirId(op.tabela, op.registro) : op.id);
    const montar = (lote: Escritor, pedaco: OperacaoLote[]) => {
      for (const op of pedaco) {
        const ref = refDe(op);
        // Tabela só de inclusão: `create` falha se o documento já existe — e o lote
        // inteiro com ele. Fecha a corrida de dois cliques no mesmo desligamento.
        if (op.tipo === "criar" && (op.exigirNovo || TABELAS_SO_DE_INCLUSAO.has(op.tabela))) lote.create(ref, semUndefined(op.registro));
        else if (op.tipo === "criar") lote.set(ref, semUndefined(op.registro));
        else if (op.tipo === "atualizar") lote.update(ref, semUndefined(op.mudancas));
        else lote.delete(ref);
      }
    };
    const condicionadasEm = (ops: OperacaoLote[]) =>
      ops.filter((op): op is Extract<OperacaoLote, { tipo: "excluir" }> => op.tipo === "excluir" && !!op.seAinda);
    for (let i = 0; i < operacoes.length; i += LIMITE) {
      const pedaco = operacoes.slice(i, i + LIMITE);
      const condicionadas = condicionadasEm(i === 0 ? operacoes : pedaco);
      if (!condicionadas.length) {
        const lote = this.db.batch();
        montar(lote, pedaco);
        await lote.commit();
        continue;
      }
      await this.db.runTransaction(async (tx) => {
        const docs = await tx.getAll(...condicionadas.map(refDe));
        docs.forEach((doc, k) => {
          const op = condicionadas[k];
          if (!doc.exists || !op.seAinda!(doc.data() as MapaTabelas[NomeTabela])) throw new LoteMudou(op.tabela, op.id);
        });
        montar(tx, pedaco);
      });
    }
  }
}
