import { Link } from 'react-router-dom';

import Icon from '../components/Icon';
import NotificationPanel from '../components/NotificationPanel';

export default function Notifications() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow flex items-center gap-2">
            <Icon name="bell" size={13} className="text-teal-500" />
            Activity
          </p>
          <h1
            id="cc-notifications-heading"
            className="mt-2 font-display text-display-sm font-semibold tracking-tight text-ink"
          >
            Notifications
          </h1>
        </div>

        <Link to="/my-complaints" className="btn btn-ghost btn-sm">
          <Icon name="list" size={14} />
          My reports
        </Link>
      </header>

      {/* The panel owns fetching, mark-read, live `notification:new` prepends and
          the load-older control, so the page stays a shell around it. */}
      <section className="mt-5" aria-labelledby="cc-notifications-heading">
        <NotificationPanel variant="page" detailBase="/complaints" />
      </section>
    </div>
  );
}
