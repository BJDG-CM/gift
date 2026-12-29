/** The app icon, drawn from the same paths as design/icon.mjs. */
export function Logo({ size = 96 }: { size?: number }) {
  return <img src={logoUrl} width={size} height={size} alt="" />;
}

import logoUrl from './logo.svg';
