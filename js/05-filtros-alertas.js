/* -----------------------------------------------------------------
   PARTE N — FILTRAR POR AUTOR, EDITORA, MÊS, TIPO OU STATUS
   Usado ao clicar nas Estatísticas e nos nomes da ficha.
------------------------------------------------------------------ */
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function casaFiltroExtra(i) {
  const v = filtroExtra.valor.toLowerCase();
  if (filtroExtra.campo === "autor")
    return (i.autor || "").split(",").some(a => a.trim().toLowerCase() === v);
  if (filtroExtra.campo === "editora") return (i.editora || "").trim().toLowerCase() === v;
  if (filtroExtra.campo === "mes") return i.status === "lido" && (i.dataLeitura || "").startsWith(filtroExtra.valor);
  return true;
}
function rotuloFiltroExtra() {
  const { campo, valor } = filtroExtra;
  if (campo === "mes") return `Lidos em ${MESES[Number(valor.slice(5, 7)) - 1]}/${valor.slice(0, 4)}`;
  return `${campo === "autor" ? "Autor" : "Editora"}: ${valor}`;
}

function filtrarPor(campo, valor) {
  visao = "itens";
  filtroSerie = "";
  if (campo === "tipo") { filtroTipo = valor; filtroExtra = null; }
  else if (campo === "status") { $("filtroStatus").value = valor; filtroExtra = null; }
  else if (campo === "genero") { desenhar(); $("filtroGenero").value = valor; filtroExtra = null; }
  else filtroExtra = { campo, valor };
  $("busca").value = "";
  desenhar();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* -----------------------------------------------------------------
   PARTE L — ALERTAS: lembrete de backup
------------------------------------------------------------------ */
function desenharAlertas() {
  const alertas = [];

  // 1. Backup: nunca feito, ou há 7 dias ou mais (e não adiado)
  const ultimo = Number(lerPref("ultimo-backup")) || 0;
  const adiadoAte = Number(lerPref("adiar-backup")) || 0;
  const dias = ultimo ? diasDesde(ultimo) : null;
  if (itens.length > 0 && bd !== bancoMemoria && bd.nome !== "nuvem" && Date.now() > adiadoAte && (dias === null || dias >= 7)) {
    alertas.push(`
      <div class="alerta">
        <span>💾 ${dias === null
          ? `Você ainda não fez backup dos seus <b>${itens.length} itens</b>. Eles ficam só neste navegador.`
          : `Seu último backup foi há <b>${dias} dias</b>.`}</span>
        <button type="button" class="btn principal" data-alerta="backup">Exportar agora</button>
        <button type="button" class="link" data-alerta="adiar">Lembrar amanhã</button>
      </div>`);
  }

  $("alertas").innerHTML = alertas.join("");
}

$("alertas").addEventListener("click", (e) => {
  const acao = e.target.dataset.alerta;
  if (acao === "backup") $("btnExportar").click();
  if (acao === "adiar") { gravarPref("adiar-backup", Date.now() + 86400000); desenhar(); }
});
