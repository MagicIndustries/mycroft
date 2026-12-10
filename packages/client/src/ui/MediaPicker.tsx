// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
import { MediaPickerBase } from './MediaPicker.base.js';

export const MediaPicker = MediaPickerBase;
export type { MediaPickerProps, PickableMedia } from './MediaPicker.base.js';
