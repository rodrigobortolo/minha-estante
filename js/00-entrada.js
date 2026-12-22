/* -----------------------------------------------------------------
   TELA DE ABERTURA: e-mail e senha na primeira vez, depois o PIN.
   O funcionamento está em 00-acesso.js (o mesmo arquivo nos três apps).
------------------------------------------------------------------ */
Acesso.iniciar({
  nome: "Minha Estante",
  frase: "HQs, mangás, revistas e livros",
  logo: '<img src="icones/icone-192.png" alt="">',
  url: NUVEM_CONFIG.chave && NUVEM_CONFIG.url,
  avisar: (texto) => avisar(texto),
  antesDeSair: () => enviarAntesDeSair(),
});
