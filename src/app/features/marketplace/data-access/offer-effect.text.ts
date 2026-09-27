import {
  ChallengeApplicability,
  ConsumptionRule,
  OfferItemType,
  StorefrontOffer,
  StorefrontOfferConfiguration,
} from './offer-detail.models';

/** One labelled line of an offer effect, written in plain Spanish for students. */
export interface OfferEffectLine {
  readonly label: string;
  readonly value: string;
}

const ITEM_TYPE_LABELS: Record<OfferItemType, string> = {
  SHIELD: 'Escudo',
  BOOST_XP: 'Potenciador de XP',
  BOOST_COINS: 'Potenciador de monedas',
  LIFE: 'Vida extra',
};

const APPLICABILITY_TEXTS: Record<ChallengeApplicability, string> = {
  ALL: 'Sirve para todos los desafíos',
  THEORETICAL_ONLY: 'Sirve solo en cuestionarios teóricos',
  PRACTICAL_ONLY: 'Sirve solo en ejercicios prácticos de programación',
  NO_EXAMS: 'Sirve en ejercicios teóricos y prácticos, pero no en exámenes',
};

const CONSUMPTION_TEXTS: Record<ConsumptionRule, string> = {
  ALWAYS_CONSUME: 'Se gasta en cada intento, apruebes o no',
  CONSUME_ON_PASS_ONLY: 'Solo se gasta si aprobás',
};

const numberFormat = new Intl.NumberFormat('es-AR');

/** Human name of an item type. */
export function describeItemType(itemType: OfferItemType): string {
  return ITEM_TYPE_LABELS[itemType];
}

/** Price written in coins, e.g. "1.500 monedas". */
export function describePrice(coinPrice: number): string {
  return `${numberFormat.format(coinPrice)} ${coinPrice === 1 ? 'moneda' : 'monedas'}`;
}

/** Plain-language lines that explain every effect parameter of the offer (US-98 CA1). */
export function describeOfferEffect(offer: StorefrontOffer): readonly OfferEffectLine[] {
  const config = offer.configuration;
  switch (offer.itemType) {
    case 'SHIELD':
      return describeShield(config);
    case 'BOOST_XP':
      return describeBoost(config, 'la XP');
    case 'BOOST_COINS':
      return describeBoost(config, 'las monedas');
    case 'LIFE':
      return describeLife(config);
  }
}

/** Availability text: remaining units when the stock is limited. */
export function describeStock(offer: StorefrontOffer): string {
  if (!offer.limitedStock || offer.availableStock == null) {
    return 'Sin límite de unidades';
  }
  const remaining = `${offer.availableStock === 1 ? 'Queda' : 'Quedan'} ${offer.availableStock}`;
  return offer.totalStock == null ? remaining : `${remaining} de ${offer.totalStock}`;
}

function describeShield(config: StorefrontOfferConfiguration): OfferEffectLine[] {
  const lines: OfferEffectLine[] = [];
  if (config.charges != null) {
    lines.push({
      label: 'Protecciones',
      value: `${config.charges} ${config.charges === 1 ? 'protección' : 'protecciones'}`,
    });
  }
  if (config.applicableChallenges != null) {
    lines.push({ label: 'Dónde sirve', value: APPLICABILITY_TEXTS[config.applicableChallenges] });
  }
  return lines;
}

function describeBoost(config: StorefrontOfferConfiguration, target: string): OfferEffectLine[] {
  const lines: OfferEffectLine[] = [];
  if (config.multiplier != null) {
    lines.push({
      label: 'Efecto',
      value: `Multiplica por ${numberFormat.format(config.multiplier)} ${target} que ganás`,
    });
  }
  if (config.boostMode === 'TTL' && config.durationMinutes != null) {
    const unit = config.durationMinutes === 1 ? 'minuto' : 'minutos';
    lines.push({
      label: 'Cuándo aplica',
      value: `Durante ${config.durationMinutes} ${unit} desde que lo activás`,
    });
  }
  if (config.boostMode === 'PER_EXAM' && config.attempts != null) {
    lines.push({
      label: 'Cuándo aplica',
      value:
        config.attempts === 1
          ? 'En tu próximo intento de examen'
          : `En tus próximos ${config.attempts} intentos de examen`,
    });
  }
  if (config.consumptionRule != null) {
    lines.push({ label: 'Consumo', value: CONSUMPTION_TEXTS[config.consumptionRule] });
  }
  return lines;
}

function describeLife(config: StorefrontOfferConfiguration): OfferEffectLine[] {
  if (config.livesGranted == null) {
    return [];
  }
  const lives = config.livesGranted === 1 ? 'vida extra' : 'vidas extra';
  return [{ label: 'Vidas', value: `Te da ${config.livesGranted} ${lives}` }];
}
