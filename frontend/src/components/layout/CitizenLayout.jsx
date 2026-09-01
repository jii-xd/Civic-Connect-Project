import { Outlet } from 'react-router-dom';

import Navbar from '../Navbar';
import { TILE_ATTRIBUTION } from '../../utils/constants';

/**
 * Chrome for everything a resident sees. `pb-24` on small screens keeps content
 * clear of the fixed tab strip.
 */
export default function CitizenLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <Navbar />

      <main id="cc-main" className="flex-1 pb-24 md:pb-12">
        <Outlet />
      </main>

      <footer className="hidden border-t border-stone-200 bg-paper py-6 md:block">
        <div className="mx-auto flex max-w-shell flex-wrap items-center justify-between gap-3 px-6">
          <p className="text-micro text-stone-500">
            CivicConnect AI · an open civic reporting service for Chennai
          </p>
          <p
            className="text-[0.7rem] text-stone-400 [&_a]:underline [&_a]:decoration-stone-300"
            /* OpenStreetMap's licence requires the attribution to be visible. */
            dangerouslySetInnerHTML={{ __html: `Maps ${TILE_ATTRIBUTION}` }}
          />
        </div>
      </footer>
    </div>
  );
}
