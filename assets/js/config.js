/* Endereço do banco de dados real da Lens Hubb (Supabase, São Paulo).
   Esta chave é pública de propósito: quem protege os dados são as regras do banco.
   NUNCA coloque aqui a chave "secret" / "service_role" nem a senha do banco.
   Usado só pelo site real (pasta real/). A demonstração não usa o banco. */
const LENSHUBB_CONFIG = {
  url: 'https://dvgzngfegvqgxbsmsruo.supabase.co',
  chavePublica: 'sb_publishable_iHXfhE78hyPRDMHz6OX4cA_jPwM92Pf'
};
