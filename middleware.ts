import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO } from "./lib/sessionConstants";
import { telaDoReferer } from "./lib/medidorLeituras";

/**
 * Bloqueia o acesso às páginas sem cookie de sessão. A verificação
 * criptográfica do token acontece no servidor (lib/session.ts) — aqui é
 * apenas o portão de entrada.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Tela, método, rota e um id do pedido vão em cabeçalhos para o contador de leituras saber de que ação veio
  // cada uma (lib/medidorLeituras). Sobrescrevem o que o cliente mandar — onde o middleware roda: o matcher
  // pula caminhos terminados em imagem, e por isso o contador também confere os valores (chaveDaAcao).
  const seguir = () => {
    if (!pathname.startsWith("/api/")) return NextResponse.next();
    const cabecalhos = new Headers(req.headers);
    cabecalhos.set("x-rota", pathname);
    cabecalhos.set("x-metodo", req.method);
    cabecalhos.set("x-tela", telaDoReferer(req.headers.get("referer"), req.nextUrl.origin));
    cabecalhos.set("x-req", crypto.randomUUID());
    return NextResponse.next({ request: { headers: cabecalhos } });
  };
  const publico =
    pathname === "/login" ||
    pathname.startsWith("/api/auth/") ||
    // Integração com o Chromos: outro sistema, sem sessão. O portão é o token
    // (CHAVE_CROMOS, ver lib/chaves), conferido dentro de cada rota.
    pathname.startsWith("/api/chromos/") ||
    // Resumo diário das rotas, chamado pelo Vercel Cron sem chave (decisão do dono:
    // nenhum segredo novo). As travas estão em `services/resumoDiarioService.ts`.
    pathname === "/api/agendado/resumo-diario" ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico";

  if (publico) return seguir();

  const temCookie = Boolean(req.cookies.get(COOKIE_SESSAO)?.value);
  if (!temCookie) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
    }
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  return seguir();
}

export const config = {
  // Exclui assets do Next E arquivos estáticos da pasta public/ (logos,
  // favicon, fontes) — senão o redirect de login engole as imagens quando
  // o usuário está deslogado (ex.: a própria tela de login).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff|woff2)$).*)",
  ],
};
