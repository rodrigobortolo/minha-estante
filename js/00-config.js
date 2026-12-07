/* -----------------------------------------------------------------
   CONFIGURAÇÃO DA NUVEM (Supabase)
   Cole aqui os dados do seu projeto no Supabase:
     Painel do Supabase → botão "Connect" (ou Settings → API Keys)
   • url:   "Project URL", algo como https://abcdefgh.supabase.co
   • chave: "Publishable key", começa com sb_publishable_
   A chave publishable FOI FEITA para ficar no site (é pública).
   Quem protege os seus dados são as regras do banco (RLS) que estão
   em supabase/estrutura.sql: cada pessoa só vê os próprios itens.
   NUNCA coloque aqui a "secret key" (sb_secret_...).
   Deixando vazio, o site funciona só neste aparelho, como antes.
------------------------------------------------------------------ */
const NUVEM_CONFIG = {
  url: "https://wpvlpqpgunvupqfdkhbe.supabase.co",
  chave: "sb_publishable_ehZ0Rdk1YyMZx1DpI58_Mw_EbpbGml8",
};

const GOOGLE_BOOKS_CHAVE = "AIzaSyC9M_7uEdQa-0pbXLB2_VKTAzt0WqPwkzA";