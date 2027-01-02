import { z } from 'zod';
import { DAYS_PER_SEASON, SEASONS } from '@/core/clock/SimulationClock';
import { CROP_IDS } from '@/simulation/ecosystem/FloraAndResources';
import { WEATHER_TYPES } from '@/simulation/ecosystem/WeatherSystem';

/**
 * Circular-import-safe Phase 6 Ecosystem Save Delta Schema.
 * Intentionally does NOT import from worldSchema.ts or populationSchema.ts.
 */
export const WeatherTypeSchema = z.enum(WEATHER_TYPES);
export const CropIdSchema = z.enum(CROP_IDS);

export const SavedRegionWeatherSchema = z.object({
  regionId: z.string().min(1),
  today: WeatherTypeSchema,
  tomorrow: WeatherTypeSchema,
  temperatureC: z.number().finite(),
  lastUpdatedDay: z.number().int().min(0),
});

export const SavedFarmPlotSchema = z.object({
  plotKey: z.string().min(1),
  x: z.number().int(),
  y: z.number().int(),
  regionId: z.string().min(1),
  tilled: z.boolean(),
  watered: z.boolean(),
  cropId: CropIdSchema.nullable(),
  growthStage: z.number().int().min(0),
  maxGrowthStage: z.number().int().min(0),
  withered: z.boolean(),
  plantedDay: z.number().int().min(0),
  readyToHarvest: z.boolean(),
});

export const SavedRegionalResourceReserveSchema = z.object({
  regionId: z.string().min(1),
  timber: z.number().int().min(0),
  fish: z.number().int().min(0),
  herbs: z.number().int().min(0),
  ore: z.number().int().min(0),
});

export const SavedRegionWildlifeSchema = z.object({
  regionId: z.string().min(1),
  populations: z.record(z.string().min(1), z.number().int().min(0)),
});

export const EcosystemSaveDeltaSchema = z.object({
  season: z.enum(SEASONS),
  day: z.number().int().min(1).max(DAYS_PER_SEASON),
  regionWeather: z.array(SavedRegionWeatherSchema),
  farmPlots: z.array(SavedFarmPlotSchema),
  resourceReserves: z.array(SavedRegionalResourceReserveSchema),
  wildlifePopulations: z.array(SavedRegionWildlifeSchema),
});

export type EcosystemSaveDelta = z.infer<typeof EcosystemSaveDeltaSchema>;
