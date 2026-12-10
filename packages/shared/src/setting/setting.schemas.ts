import type { z } from 'zod';
import {
  SettingValueSchemaBase,
  SettingsMapSchemaBase,
  SettingWriteSchemaBase,
  SettingKeySchemaBase,
} from './setting.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere.

export const SettingValueSchema = SettingValueSchemaBase;

export const SettingsMapSchema = SettingsMapSchemaBase;
export type SettingsMap = z.infer<typeof SettingsMapSchema>;

export const SettingWriteSchema = SettingWriteSchemaBase;
export type SettingWrite = z.infer<typeof SettingWriteSchema>;

export const SettingKeySchema = SettingKeySchemaBase;
