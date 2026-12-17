function ToggleRow({ label, checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-[56px] w-full items-center justify-between gap-4 py-4 text-left transition hover:opacity-80 lg:py-5"
    >
      <span className="text-[15px] font-medium text-[#141413] lg:text-base">{label}</span>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
          checked
            ? 'border-[#141413] bg-[#141413]'
            : 'border-[#D6D1C4] bg-[#EBE6DC]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

const STATE_TEXT_COLORS = {
  SAFE: 'text-[#15803D]',
  TIGHT: 'text-[#D97706]',
  MISSED: 'text-[#DC2626]',
};

export default function AlertHistoryPanel({ alerts, alertPrefs, onUpdatePrefs }) {
  const isSnoozed =
    alertPrefs?.snoozeUntil && new Date(alertPrefs.snoozeUntil).getTime() > Date.now();

  const handleToggleTight = (nextVal) => {
    onUpdatePrefs({
      ...alertPrefs,
      alertOnTight: nextVal,
      alertOnlyMissed: nextVal ? false : alertPrefs.alertOnlyMissed,
    });
  };

  const handleToggleOnlyMissed = (nextVal) => {
    onUpdatePrefs({
      ...alertPrefs,
      alertOnlyMissed: nextVal,
      alertOnTight: nextVal ? false : true,
    });
  };

  const handleSnooze = () => {
    if (isSnoozed) {
      onUpdatePrefs({ ...alertPrefs, snoozeUntil: null });
    } else {
      onUpdatePrefs({
        ...alertPrefs,
        snoozeUntil: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      });
    }
  };

  return (
    <aside aria-label="Alerts and notification controls" className="space-y-10">
      {/* 1. Alert Preferences */}
      <div>
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="font-display text-2xl font-bold text-[#141413] lg:text-[26px]">
            Alert Preferences
          </h3>
          <button
            type="button"
            onClick={handleSnooze}
            className={`font-mono-rail inline-flex min-h-[48px] items-center text-xs font-semibold underline underline-offset-4 lg:text-sm ${
              isSnoozed
                ? 'text-[#D97706] decoration-[#D97706]'
                : 'text-[#6B655C] decoration-[#D6D1C4] hover:text-[#141413]'
            }`}
          >
            {isSnoozed
              ? `Snoozed until ${new Date(alertPrefs.snoozeUntil).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`
              : 'Snooze 30m'}
          </button>
        </div>

        <div className="divide-y divide-[#D6D1C4] border-t border-b border-[#D6D1C4]">
          <ToggleRow
            label="Alert on TIGHT"
            checked={Boolean(alertPrefs?.alertOnTight)}
            onChange={handleToggleTight}
          />
          <ToggleRow
            label="Only on MISSED"
            checked={Boolean(alertPrefs?.alertOnlyMissed)}
            onChange={handleToggleOnlyMissed}
          />
          <ToggleRow
            label="Include backup trains"
            checked={Boolean(alertPrefs?.includeBackups)}
            onChange={(val) => onUpdatePrefs({ ...alertPrefs, includeBackups: val })}
          />
        </div>
      </div>

      {/* 2. Chronological Alert Log (Clean text feed, NO stacked boxes) */}
      <div>
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="font-display text-2xl font-bold text-[#141413] lg:text-[26px]">
            Alert Log
          </h3>
          <span className="font-mono-rail text-xs text-[#6B655C] lg:text-sm">
            {alerts.length} sent
          </span>
        </div>

        {alerts.length === 0 ? (
          <p className="border-t border-[#D6D1C4] py-5 text-sm text-[#6B655C] lg:text-base">
            No alerts sent yet. Duplicate checks in the same state are suppressed.
          </p>
        ) : (
          <ul className="divide-y divide-[#D6D1C4] border-t border-b border-[#D6D1C4]">
            {alerts.map((a) => {
              const colorCls = STATE_TEXT_COLORS[a.state] || 'text-[#141413]';
              return (
                <li key={a.alertId || a.ts} className="py-4 lg:py-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`font-mono-rail text-xs font-bold lg:text-sm ${colorCls}`}>
                      {a.previousState} → {a.state}
                    </span>
                    <span className="font-mono-rail text-xs text-[#6B655C]">
                      {new Date(a.ts).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {a.confidence}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[15px] leading-snug text-[#141413] lg:text-base">
                    {a.reason}
                  </p>
                  {a.nextService && a.nextService.length > 0 && (
                    <p className="font-mono-rail mt-1.5 text-xs text-[#6B655C] lg:text-sm">
                      Backups:{' '}
                      {a.nextService
                        .map((n) => `${n.train} (${n.departure})`)
                        .join(', ')}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
