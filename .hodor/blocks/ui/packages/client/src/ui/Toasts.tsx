// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere: replace a re-export with your own
// implementation (wrap the Base or write from scratch).
export {
  ToastsBase as Toasts,
  useNotificationBase as useNotification,
  serverMessageBase as serverMessage,
  useToastStore,
} from './Toasts.base.js';
export type {
  Toast,
  ToastLevel,
  ToastPosition,
  ToastState,
  ToastsProps,
} from './Toasts.base.js';
