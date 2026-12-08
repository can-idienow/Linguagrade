// ===== CONFIGURA TUS CREDENCIALES DE SUPABASE (Project Settings > API) =====
const SUPABASE_URL = "https://odigfgqlxgingdgcfowl.supabase.co";
const SUPABASE_KEY = "sb_publishable_eDcGPW9vT97W57_dxglSdA_YEDhO2RF";
// ===========================================================================
// ===== CARRERAS Y MODALIDADES (edita aquí; una por línea) =====
// Lista armada con la oferta publicada por la UTNA. Revísala contra utna.edu.mx/oferta-educativa
const CARRERAS = [
  "TSU en Administración área Capital Humano",
  "TSU en Tecnologías de la Información área Desarrollo de Software Multiplataforma",
  "TSU en Tecnologías de la Información área Entornos Virtuales y Negocios Digitales",
  "TSU en Contaduría",
  "TSU en Mantenimiento Industrial",
  "TSU en Procesos Industriales área Automotriz",
  "TSU en Agricultura Sustentable y Protegida",
  "TSU en Logística área Cadena de Suministro",
  "TSU en Mecánica Automotriz",
  "TSU en Automatización",
  "TSU en Mercadotecnia",
  "TSU en Inteligencia Artificial",
  "Ingeniería en Mantenimiento Industrial",
  "Ingeniería Industrial",
  "Ingeniería en Mecatrónica",
  "Ingeniería en Mecatrónica área Automatización",
  "Ingeniería en Logística",
  "Ingeniería en Agricultura Sustentable y Protegida",
  "Licenciatura en Administración",
  "Licenciatura en Contaduría",
  "Licenciatura en Negocios y Mercadotecnia",
  "Licenciatura en Tecnologías de la Información e Innovación Digital",
];
const MODALIDADES = ["Escolarizada", "Mixta"];
// ===== ACCESO =====
const DOMINIO_PERMITIDO = "@utna.edu.mx";   // solo correos institucionales
const ROLES_PERMITIDOS = ["Developer", "Empleado"];   // roles (tabla usuarios) que pueden entrar
