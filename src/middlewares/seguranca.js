// Cabeçalhos HTTP de segurança (RNF06). Equivalente ao que o pacote helmet faria,
// escrito à mão para não depender de um pacote a mais.
const producao = process.env.NODE_ENV === 'production';

// Só carrega scripts, estilos e imagens do próprio site; impede que a página seja
// aberta dentro de outro site e que formulários enviem dados para outro endereço.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

function cabecalhosSeguranca(req, res, next) {
  res.set({
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  });
  // Em produção (atrás de HTTPS), o navegador passa a usar sempre HTTPS por 1 ano.
  if (producao) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
}

// Proteção contra envio forjado de formulário por outro site (CSRF), em duas camadas:
// 1. o cookie de sessão é SameSite=Lax (app.js): o navegador não o envia em POST vindo de outro site;
// 2. aqui, todo POST que o navegador marca como vindo de outro site (cabeçalho Sec-Fetch-Site,
//    enviado por todos os navegadores atuais) é recusado. "same-origin" = página do próprio
//    sistema; "none" = ação direta do usuário. Pedidos sem o cabeçalho (navegadores antigos,
//    scripts e testes) seguem protegidos pela camada 1.
const ORIGENS_ACEITAS = ['same-origin', 'none'];

function recusarEnvioExterno(req, res, next) {
  const origem = req.get('Sec-Fetch-Site');
  if (req.method !== 'POST' || !origem || ORIGENS_ACEITAS.includes(origem)) return next();
  res.status(403).render('paginas/mensagem', {
    titulo: 'Envio recusado', ativo: '',
    texto: 'O formulário não foi enviado a partir do Vaca Amarela. Abra o sistema pelo endereço de sempre e tente novamente.',
  });
}

module.exports = { cabecalhosSeguranca, recusarEnvioExterno, CSP };
