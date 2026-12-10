import hodorLogoUrl from './hodor-logo.svg';

/**
 * The hodor framework mascot — a shared brand asset, not app-specific
 * (unlike `AdminShellBase`'s `brand` prop, which every real app is
 * expected to set to its OWN logo). Used as part of `AdminShellBase`'s
 * default `brand` fallback for apps that haven't set one yet; also just a
 * plain reusable component for anywhere else the framework wants its own
 * mark (docs, a landing page, …). Transparent background, works against
 * both light and dark surfaces — the source file's own white background
 * fill was stripped before it landed here.
 */
export function HodorLogo({ className }: { className?: string }) {
  return <img src={hodorLogoUrl} alt="hodor" className={className} />;
}
