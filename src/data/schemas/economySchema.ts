import { z } from 'zod';
import { ITEM_QUALITIES } from '@/data/definitions/items';

export const ItemQualitySchema = z.enum(ITEM_QUALITIES);

export const SatchelItemSchema = z.object({
  itemKey: z.string().min(1),
  quality: ItemQualitySchema,
  quantity: z.number().int().positive(),
});

export const PendingConsignmentSchema = z.object({
  id: z.string().min(1),
  settlementId: z.string().min(1),
  consignorId: z.string().min(1),
  itemKey: z.string().min(1),
  quality: ItemQualitySchema,
  quantity: z.number().int().positive(),
  queuedDay: z.number().int().min(0),
});

export const SavedPlayerBusinessSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  settlementId: z.string().min(1),
  kind: z.enum([
    'general_store',
    'smithy',
    'tavern',
    'bakery',
    'apothecary',
    'arcane_shop',
    'workshop',
    'farmstead',
    'trading_house',
  ]),
  capitalGold: z.number().finite().min(0),
  cumulativeProfitGold: z.number().finite(),
  foundedDay: z.number().int().min(0),
});

export const EconomySaveDeltaSchema = z.object({
  playerGold: z.number().finite().min(0),
  playerSatchel: z.array(SatchelItemSchema),
  bankGoldBalance: z.number().finite().min(0),
  bankInterestEarnedTotal: z.number().finite().min(0),
  bankLastInterestDay: z.number().int().min(0),
  vaultSlots: z.array(SatchelItemSchema),
  pendingConsignments: z.array(PendingConsignmentSchema),
  playerBusinesses: z.array(SavedPlayerBusinessSchema),
});

export type EconomySaveDelta = z.infer<typeof EconomySaveDeltaSchema>;
