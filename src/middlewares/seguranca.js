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

module.exports = { cabecalhosSeguranca, CSP };
