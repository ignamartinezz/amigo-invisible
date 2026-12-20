/**
 * Helpers de WhatsApp — cliente-safe (sin imports del servidor).
 * El envío de links/avisos es 100% manual: acá solo se arman los wa.me.
 */

/** Base pública de la app: NEXT_PUBLIC_APP_URL con fallback a window.location.origin. */
export function appBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured && /^https?:\/\//.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') return window.location.origin;
  return '';
}

export function participantLink(token: string): string {
  return `${appBaseUrl()}/p/${token}`;
}

export function whatsappUrl(phone: string | null, message: string): string {
  const encoded = encodeURIComponent(message);
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function inviteMessage(name: string, eventTitle: string, url: string): string {
  return `¡Hola ${name}! 🎁 Ya está listo el Amigo Invisible (${eventTitle}). Entrá a tu link secreto para ver a quién le regalás y cargar tus pistas: ${url}`;
}

/**
 * Mensaje PRE-SORTEO: manda el link secreto para que el participante deje
 * sus pistas/wishlist antes de que se haga el sorteo (todavía no sabe a quién le regala).
 */
export function preDrawMessage(name: string, eventTitle: string, url: string): string {
  return `¡Hola ${name}! 🎁 Se viene el Amigo Invisible (${eventTitle}). Entrá a tu link secreto y dejá tus pistas/wishlist antes del sorteo: ${url}`;
}

export function questionPingMessage(name: string, url: string): string {
  return `¡Hola ${name}! 🕵️‍♂️ Tu Amigo Invisible te dejó una pregunta anónima. Entrá a tu link secreto para responderla: ${url}`;
}

export function joinLink(inviteToken: string): string {
  return `${appBaseUrl()}/sumarse/${inviteToken}`;
}

export function joinMessage(eventTitle: string, url: string): string {
  return `¡Hola familia! 🎄 Ya armé el Amigo Invisible (${eventTitle}). Entren a este link para anotarse (y pueden anotar a otros familiares que no usen el celu): ${url}`;
}
