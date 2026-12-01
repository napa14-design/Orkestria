/** Helpers de fetch do lado do cliente (SWR + mutações). */
import type { AlertaValidacao } from "@/types";
import { invalidarDepoisDeSalvar } from "./cacheCadastro";

export class ErroApi extends Error {
  status: number;
  alertas: AlertaValidacao[];

  constructor(mensagem: string, status: number, alertas: AlertaValidacao[] = []) {
    super(mensagem);
    this.status = status;
    this.alertas = alertas;
  }
}

async function tratar<T>(res: Response): Promise<T> {
  // Sessão expirada → volta ao login. Mas na própria tela de login, um 401
  // (senha incorreta) deve mostrar a mensagem, não recarregar a página.
  if (
    res.status === 401 &&
    typeof window !== "undefined" &&
    window.location.pathname !== "/login"
  ) {
    window.location.href = "/login";
  }
  const corpo = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ErroApi(
      (corpo as { erro?: string }).erro ?? `Erro ${res.status}`,
      res.status,
      (corpo as { alertas?: AlertaValidacao[] }).alertas ?? [],
    );
  }
  return corpo as T;
}

/** Fetcher padrão do SWR. */
export const fetcher = async <T = unknown>(url: string): Promise<T> =>
  tratar<T>(await fetch(url));

/** Escrita: depois de dar certo, o cadastro que ela mexeu deixa de valer no cache (lib/cacheCadastro). */
async function escrever<T>(url: string, init: RequestInit): Promise<T> {
  const r = await tratar<T>(await fetch(url, init));
  invalidarDepoisDeSalvar(url);
  return r;
}

export const apiPost = async <T = unknown>(url: string, corpo: unknown): Promise<T> =>
  escrever<T>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

export const apiPut = async <T = unknown>(url: string, corpo: unknown): Promise<T> =>
  escrever<T>(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

export const apiDelete = async <T = unknown>(url: string): Promise<T> => escrever<T>(url, { method: "DELETE" });
