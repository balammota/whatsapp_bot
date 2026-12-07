/** Normaliza a dígitos y JID de WhatsApp. */
export function digitsOnly(phone: string): string {
  return phone.replace(/\D/g, "");
}

/**
 * México: números móviles suelen ir como 521XXXXXXXXXX en WhatsApp.
 * Si ya trae 521..., se respeta. Si trae 52 y 10 dígitos locales, se inserta el 1.
 */
export function toWhatsAppJid(phone: string): string {
  let digits = digitsOnly(phone);

  if (digits.startsWith("52") && !digits.startsWith("521") && digits.length === 12) {
    digits = `521${digits.slice(2)}`;
  }

  return `${digits}@s.whatsapp.net`;
}

export function renderTemplate(template: string, nombre: string): string {
  return template.replaceAll("{nombre}", nombre.trim());
}
