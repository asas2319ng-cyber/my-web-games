import { SettlementId } from '@/core';
import {
  GUILD_TYPES,
  GuildType,
  ReputationSaveState,
} from '@/data/schemas/npcPhase3Schema';

export type ReputationStandingLabel =
  | 'Infamous'
  | 'Distrusted'
  | 'Stranger'
  | 'Accepted'
  | 'Trusted'
  | 'Beloved'
  | 'Renowned Champion';

export const SOCIAL_CLASS_TITLES: Readonly<Record<number, string>> = {
  1: 'Wanderer / Outcast',
  2: 'Commoner',
  3: 'Artisan / Guild Member',
  4: 'Merchant / Landowner',
  5: 'Knight / Magus',
  6: 'Noble / Regional Lord',
  7: 'Royalty / Sovereign Crown',
};

function clampRep(val: number): number {
  return Math.max(-100, Math.min(100, Math.round(val)));
}

export function getReputationStandingLabel(score: number): ReputationStandingLabel {
  if (score <= -40) return 'Infamous';
  if (score <= -10) return 'Distrusted';
  if (score < 15) return 'Stranger';
  if (score < 40) return 'Accepted';
  if (score < 70) return 'Trusted';
  if (score < 90) return 'Beloved';
  return 'Renowned Champion';
}

export interface ReputationSummarySnapshot {
  readonly settlementScore: number;
  readonly settlementLabel: ReputationStandingLabel;
  readonly guildScores: Readonly<Record<GuildType, number>>;
  readonly kingdomScore: number;
  readonly kingdomLabel: ReputationStandingLabel;
  readonly playerSocialTier: number;
  readonly playerSocialTitle: string;
}

/**
 * Multi-tier Reputation System tracking player standing across:
 * 1. Individual Settlements / Villages
 * 2. The 4 Realm Guilds (Adventurer, Mage, Merchant, Artisan)
 * 3. The Kingdom / Realm at large + Player Social Class Tier (1..7)
 */
export class ReputationSystem {
  private readonly settlementRep = new Map<SettlementId, number>();
  private readonly guildRep: Record<GuildType, number> = {
    Adventurer: 0,
    Mage: 0,
    Merchant: 0,
    Artisan: 0,
  };
  private kingdomRep = 0;
  private playerSocialTier = 2; // Starts as Commoner (Tier 2)

  getSettlementReputation(settlementId: SettlementId): number {
    return this.settlementRep.get(settlementId) ?? 0;
  }

  getGuildReputation(guild: GuildType): number {
    return this.guildRep[guild];
  }

  getKingdomReputation(): number {
    return this.kingdomRep;
  }

  getPlayerSocialTier(): number {
    return this.playerSocialTier;
  }

  setPlayerSocialTier(tier: number): void {
    this.playerSocialTier = Math.max(1, Math.min(7, Math.round(tier)));
  }

  adjustSettlementReputation(settlementId: SettlementId, delta: number): number {
    const next = clampRep(this.getSettlementReputation(settlementId) + delta);
    if (next === 0) {
      this.settlementRep.delete(settlementId);
    } else {
      this.settlementRep.set(settlementId, next);
    }
    // Village deeds ripple subtly into Kingdom reputation
    const kingdomRipple = delta > 0 ? Math.max(1, Math.floor(delta * 0.2)) : Math.min(-1, Math.ceil(delta * 0.2));
    this.kingdomRep = clampRep(this.kingdomRep + kingdomRipple);
    return next;
  }

  adjustGuildReputation(guild: GuildType, delta: number): number {
    this.guildRep[guild] = clampRep(this.guildRep[guild] + delta);
    return this.guildRep[guild];
  }

  adjustKingdomReputation(delta: number): number {
    this.kingdomRep = clampRep(this.kingdomRep + delta);
    return this.kingdomRep;
  }

  getSummaryForSettlement(settlementId: SettlementId): ReputationSummarySnapshot {
    const settlementScore = this.getSettlementReputation(settlementId);
    return {
      settlementScore,
      settlementLabel: getReputationStandingLabel(settlementScore),
      guildScores: { ...this.guildRep },
      kingdomScore: this.kingdomRep,
      kingdomLabel: getReputationStandingLabel(this.kingdomRep),
      playerSocialTier: this.playerSocialTier,
      playerSocialTitle: SOCIAL_CLASS_TITLES[this.playerSocialTier] ?? 'Commoner',
    };
  }

  exportSaveState(): ReputationSaveState {
    const settlementReputation: Record<string, number> = {};
    for (const [id, score] of this.settlementRep.entries()) {
      if (score !== 0) {
        settlementReputation[id] = score;
      }
    }
    return {
      settlementReputation,
      guildReputation: { ...this.guildRep },
      kingdomReputation: this.kingdomRep,
      playerSocialTier: this.playerSocialTier,
    };
  }

  restoreSaveState(state?: ReputationSaveState): void {
    this.settlementRep.clear();
    for (const g of GUILD_TYPES) {
      this.guildRep[g] = 0;
    }
    this.kingdomRep = 0;
    this.playerSocialTier = 2;

    if (state === undefined) return;
    for (const [id, score] of Object.entries(state.settlementReputation)) {
      if (score !== 0) {
        this.settlementRep.set(id as SettlementId, clampRep(score));
      }
    }
    for (const g of GUILD_TYPES) {
      this.guildRep[g] = clampRep(state.guildReputation[g]);
    }
    this.kingdomRep = clampRep(state.kingdomReputation);
    this.playerSocialTier = Math.max(1, Math.min(7, Math.round(state.playerSocialTier)));
  }
}
