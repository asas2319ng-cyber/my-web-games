declare const brandSymbol: unique symbol;

export type Brand<TValue, TBrand extends string> = TValue & {
  readonly [brandSymbol]: TBrand;
};

export type WorldId = Brand<string, 'WorldId'>;
export type RegionId = Brand<string, 'RegionId'>;
export type SettlementId = Brand<string, 'SettlementId'>;
export type NpcId = Brand<string, 'NpcId'>;
export type ItemId = Brand<string, 'ItemId'>;
export type SpellId = Brand<string, 'SpellId'>;
export type GrimoireId = Brand<string, 'GrimoireId'>;
export type DungeonId = Brand<string, 'DungeonId'>;
export type GuildId = Brand<string, 'GuildId'>;
export type QuestId = Brand<string, 'QuestId'>;
export type AnimalId = Brand<string, 'AnimalId'>;
export type FactionId = Brand<string, 'FactionId'>;
export type ContinentId = Brand<string, 'ContinentId'>;
export type LocationId = Brand<string, 'LocationId'>;
export type WaystoneId = Brand<string, 'WaystoneId'>;
export type FamilyId = Brand<string, 'FamilyId'>;
export type HouseholdId = Brand<string, 'HouseholdId'>;

function createBrandedId<TBrand extends string>(
  raw: string,
  label: TBrand
): Brand<string, TBrand> {
  const normalized = raw.trim();
  if (normalized.length === 0) {
    throw new Error(`${label} cannot be empty.`);
  }
  return normalized as Brand<string, TBrand>;
}

export const createWorldId = (id: string): WorldId => createBrandedId(id, 'WorldId');
export const createRegionId = (id: string): RegionId => createBrandedId(id, 'RegionId');
export const createSettlementId = (id: string): SettlementId =>
  createBrandedId(id, 'SettlementId');
export const createNpcId = (id: string): NpcId => createBrandedId(id, 'NpcId');
export const createItemId = (id: string): ItemId => createBrandedId(id, 'ItemId');
export const createSpellId = (id: string): SpellId => createBrandedId(id, 'SpellId');
export const createGrimoireId = (id: string): GrimoireId => createBrandedId(id, 'GrimoireId');
export const createDungeonId = (id: string): DungeonId => createBrandedId(id, 'DungeonId');
export const createGuildId = (id: string): GuildId => createBrandedId(id, 'GuildId');
export const createQuestId = (id: string): QuestId => createBrandedId(id, 'QuestId');
export const createAnimalId = (id: string): AnimalId => createBrandedId(id, 'AnimalId');
export const createFactionId = (id: string): FactionId => createBrandedId(id, 'FactionId');
export const createContinentId = (id: string): ContinentId =>
  createBrandedId(id, 'ContinentId');
export const createLocationId = (id: string): LocationId =>
  createBrandedId(id, 'LocationId');
export const createWaystoneId = (id: string): WaystoneId =>
  createBrandedId(id, 'WaystoneId');
export const createFamilyId = (id: string): FamilyId =>
  createBrandedId(id, 'FamilyId');
export const createHouseholdId = (id: string): HouseholdId =>
  createBrandedId(id, 'HouseholdId');
