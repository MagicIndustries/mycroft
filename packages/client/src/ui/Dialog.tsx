// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
import { DialogFrameBase, ConfirmBase } from './Dialog.base.js';

export const DialogFrame = DialogFrameBase;
export const Confirm = ConfirmBase;
export type { DialogBaseProps, ConfirmProps } from './Dialog.base.js';
