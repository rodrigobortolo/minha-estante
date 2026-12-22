/* -----------------------------------------------------------------
   INÍCIO — escolhe o banco e carrega os dados quando a página abre
------------------------------------------------------------------ */
const tudoCarregado = new Promise(ok => document.addEventListener("DOMContentLoaded", ok, { once: true }));
async function iniciar() {
  aplicarTema();
  agrupar = lerPref("agrupar") !== "0";
  $("agrupar").checked = agrupar;
  bd = await escolherBanco();
  if (bd === bancoMemoria) {
    // Mostra um aviso fixo: os dados não serão guardados
    $("faixaAviso").hidden = false;
  }
  bd = comPerfil(bd);      // mostra só o perfil aberto (02-perfis.js)
  await tudoCarregado;     // desenhar() usa funções dos arquivos que vêm depois deste
  await recarregar();
}
// guardamos a "promessa" do início: a nuvem (16-nuvem.js) espera por ela
const inicioPronto = iniciar();
