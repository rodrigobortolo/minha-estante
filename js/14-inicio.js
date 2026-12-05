/* -----------------------------------------------------------------
   INÍCIO — escolhe o banco e carrega os dados quando a página abre
------------------------------------------------------------------ */
async function iniciar() {
  aplicarTema();
  agrupar = lerPref("agrupar") !== "0";
  $("agrupar").checked = agrupar;
  bd = await escolherBanco();
  if (bd === bancoMemoria) {
    // Mostra um aviso fixo: os dados não serão guardados
    $("faixaAviso").hidden = false;
  }
  await recarregar();
}
iniciar();
