// Funções de validação compartilhadas pelos formulários de pesagem e manejo.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Data de hoje (AAAA-MM-DD) no horário de Brasília, qualquer que seja o fuso do servidor
// (Render e EC2 rodam em UTC: sem isto, das 21h à meia-noite "hoje" já seria amanhã).
// O banco usa o mesmo fuso (TimeZone da conexão em src/config/db.js).
const FUSO = 'America/Sao_Paulo';
const formatoDia = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
});

function hojeISO(agora = new Date()) {
  const p = Object.fromEntries(formatoDia.formatToParts(agora).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());

function idValido(v) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// Data no formato AAAA-MM-DD que existe no calendário (rejeita 2026-02-31).
function dataValida(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

// Diferença em dias entre duas datas AAAA-MM-DD (b − a).
function diasEntre(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

function somarDias(data, dias) {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const formatarData = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

module.exports = { UUID, texto, idValido, dataValida, diasEntre, somarDias, formatarData, hojeISO };
