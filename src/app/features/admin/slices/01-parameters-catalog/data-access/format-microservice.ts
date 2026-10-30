import { OWNER_MICROSERVICE_KEYS } from './parameter-definition-creation.models';

/**
 * Standard mapping for known microservice codes/teams in the platform to user-friendly Spanish names.
 */
const KNOWN_SERVICE_LABELS: Readonly<Record<string, string>> = {
  T01: 'Usuarios y Autenticación (T01)',
  T01_USERS: 'Usuarios y Autenticación (T01)',
  T02: 'Cursos y Cohortes (T02)',
  T02_COURSES: 'Cursos y Cohortes (T02)',
  T03: 'Desafíos de Código (T03)',
  T03_CHALLENGES: 'Desafíos de Código (T03)',
  T05: 'Trabajos Prácticos (T05)',
  T05_PRACTICES: 'Trabajos Prácticos (T05)',
  T07: 'Evaluación IA y Feedback (T07)',
  T07_LLM: 'Evaluación IA y Feedback (T07)',
  T08: 'Banco y Vidas (T08)',
  T08_ACCOUNTING: 'Banco y Vidas (T08)',
  T09: 'Mercado y Tienda (T09)',
  T09_MARKET: 'Mercado y Tienda (T09)',
  T10: 'Roadmap y Módulos (T10)',
  T10_ROADMAP: 'Roadmap y Módulos (T10)',
  T12: 'Backoffice y Gobernanza (T12)',
  T12_BACKOFFICE: 'Backoffice y Gobernanza (T12)',
};

/**
 * Formats a raw microservice code (e.g. 'T03', 'T03_CHALLENGES') into a readable Spanish label.
 * If translation lookup function is provided and matches, it can be used; otherwise falls back
 * to standard readable labels or the normalized raw code.
 */
export function formatMicroserviceName(code: string, translate?: (key: string) => string): string {
  if (!code) return '';
  const trimmed = code.trim();
  const normalized = trimmed.toUpperCase();

  // Check direct known dictionary
  if (KNOWN_SERVICE_LABELS[normalized]) {
    // If translate provided, see if there is an i18n key in OWNER_MICROSERVICE_KEYS
    if (translate) {
      const match = OWNER_MICROSERVICE_KEYS.find(
        opt => opt.value.toUpperCase() === normalized || opt.value.split('_')[0] === normalized,
      );
      if (match) {
        const translated = translate(match.labelKey);
        if (translated && translated !== match.labelKey) {
          const teamCode = normalized.includes('_') ? normalized.split('_')[0] : normalized;
          return `${translated} (${teamCode})`;
        }
      }
    }
    return KNOWN_SERVICE_LABELS[normalized];
  }

  // Check prefix match (e.g., 'T03_ANYTHING' -> T03)
  const prefix = normalized.split('_')[0];
  if (prefix && KNOWN_SERVICE_LABELS[prefix]) {
    return KNOWN_SERVICE_LABELS[prefix];
  }

  return trimmed;
}

/**
 * Deduplicates and formats a list of microservices so that duplicate teams (e.g. ['T03', 'T03_CHALLENGES'])
 * produce only one readable item.
 */
export function formatMicroserviceList(
  codes: readonly string[],
  translate?: (key: string) => string,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of codes) {
    if (!raw?.trim()) continue;
    const formatted = formatMicroserviceName(raw, translate);
    // Extract base key (e.g., 'T03' or formatted label) to deduplicate
    const normalizedKey = raw.trim().toUpperCase().split('_')[0] || formatted;
    if (!seen.has(normalizedKey)) {
      seen.add(normalizedKey);
      result.push(formatted);
    }
  }

  return result;
}
