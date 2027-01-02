import { z } from 'zod';
import { LIVESTOCK_SPECIES } from '@/simulation/animals/LivestockSystem';
import { MOUNT_TYPES } from '@/simulation/animals/MountSystem';
import { PET_COMMANDS, PET_SPECIES } from '@/simulation/animals/PetCompanionSystem';

/**
 * Circular-import-safe Phase 6 Animals Save Delta Schema.
 * Uses local primitive schemas and NEVER imports from worldSchema.ts or populationSchema.ts.
 */
const AnimalTileCoordSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

const AnimalItemQualitySchema = z.enum(['Normal', 'Silver', 'Gold', 'Masterwork']);

export const LivestockSpeciesSchema = z.enum(LIVESTOCK_SPECIES);
export const PetSpeciesSchema = z.enum(PET_SPECIES);
export const PetCommandSchema = z.enum(PET_COMMANDS);
export const MountTypeSchema = z.enum(MOUNT_TYPES);

export const SavedLivestockEntitySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  species: LivestockSpeciesSchema,
  housing: z.enum(['Coop', 'Barn', 'ArcanePen']),
  settlementId: z.string().min(1),
  affection: z.number().min(0).max(100),
  happiness: z.number().min(0).max(100),
  fedToday: z.boolean(),
  pettedToday: z.boolean(),
  grazingOutside: z.boolean(),
  daysSinceLastYield: z.number().int().min(0),
  acquiredDay: z.number().int().min(0),
});

export const SavedPendingLivestockYieldSchema = z.object({
  id: z.string().min(1),
  animalId: z.string().min(1),
  animalName: z.string().min(1),
  produceLabel: z.enum(['Egg', 'Milk', 'Wool', 'ManaDew', 'GoldenEgg']),
  itemKey: z.enum(['farm_eggs', 'fresh_milk', 'raw_wool', 'mana_dew', 'golden_egg']),
  quality: AnimalItemQualitySchema,
  quantity: z.number().int().positive(),
  producedDay: z.number().int().min(0),
});

export const SavedCompanionPetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  species: PetSpeciesSchema,
  origin: z.enum(['adopted', 'tamed_wild']),
  bondLevel: z.number().int().min(1).max(10),
  bondXp: z.number().int().min(0).max(100),
  command: PetCommandSchema,
  fedToday: z.boolean(),
  pettedToday: z.boolean(),
  position: AnimalTileCoordSchema,
  homePosition: AnimalTileCoordSchema,
  acquiredDay: z.number().int().min(0),
});

export const SavedSaddlebagSlotSchema = z.object({
  itemKey: z.string().min(1),
  quality: AnimalItemQualitySchema,
  quantity: z.number().int().positive(),
});

export const SavedRidingMountSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: MountTypeSchema,
  isRented: z.boolean(),
  rentalExpiresDay: z.number().int().min(0).nullable(),
  bondLevel: z.number().int().min(1).max(10),
  bondXp: z.number().int().min(0).max(100),
  stamina: z.number().finite().min(0),
  maxStamina: z.number().finite().positive(),
  stabledAtSettlementId: z.string().min(1).nullable(),
  parkedPosition: AnimalTileCoordSchema,
  fedToday: z.boolean(),
  saddlebag: z.array(SavedSaddlebagSlotSchema),
  acquiredDay: z.number().int().min(0),
});

export const AnimalSaveDeltaSchema = z.object({
  livestock: z.object({
    hayStock: z.number().int().min(0),
    nextAnimalSeq: z.number().int().min(1),
    nextYieldSeq: z.number().int().min(1),
    animals: z.array(SavedLivestockEntitySchema),
    pendingYields: z.array(SavedPendingLivestockYieldSchema),
  }),
  pets: z.object({
    activePetId: z.string().min(1).nullable(),
    nextPetSeq: z.number().int().min(1),
    pets: z.array(SavedCompanionPetSchema),
    wildTamingProgress: z.record(z.string().min(1), z.number().int().min(0).max(100)),
  }),
  mounts: z.object({
    activeMountId: z.string().min(1).nullable(),
    isMounted: z.boolean(),
    nextMountSeq: z.number().int().min(1),
    mounts: z.array(SavedRidingMountSchema),
    wildMountTamingProgress: z.record(z.string().min(1), z.number().int().min(0).max(100)),
  }),
});

export type AnimalSaveDelta = z.infer<typeof AnimalSaveDeltaSchema>;
