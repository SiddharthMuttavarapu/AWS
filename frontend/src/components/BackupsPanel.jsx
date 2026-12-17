import { formatDurationShort, getPlatformLabel } from '../utils/cache.js';

export default function BackupsPanel({ tripData }) {
  const state = tripData?.evaluation?.state;
  const junction = tripData?.trip?.junction || 'CNB';
  const backupTrains = tripData?.backupTrains || [];
  const isAtRisk = state === 'TIGHT' || state === 'MISSED';

  return (
    <section aria-label="Next connecting trains" className="pt-8 pb-6 lg:pt-10 lg:pb-8">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-2xl font-bold text-[#141413] lg:text-[26px]">
          Next Connecting Trains
        </h3>
        <span className="font-mono-rail text-xs text-[#6B655C] lg:text-sm">
          {isAtRisk
            ? `Recommended backups · from ${junction}`
            : `On standby if delayed · from ${junction}`}
        </span>
      </div>

      {backupTrains.length > 0 ? (
        <div className="divide-y divide-[#D6D1C4] border-t border-b border-[#D6D1C4]">
          {backupTrains.map((train) => (
            <div
              key={train.train}
              className="grid grid-cols-[auto_1fr_auto] items-baseline gap-x-5 gap-y-1 py-5 sm:grid-cols-[96px_1fr_104px_72px]"
            >
              <div className="font-mono-rail text-xl font-bold text-[#141413] lg:text-2xl">
                {train.departure}
              </div>

              <div className="min-w-0">
                <div className="truncate text-base font-semibold text-[#141413]">
                  <span className="font-mono-rail mr-2 text-xs text-[#6B655C] lg:text-sm">
                    {train.train}
                  </span>
                  {train.trainName}
                </div>
                <div className="font-mono-rail mt-0.5 text-xs text-[#6B655C] lg:text-sm">
                  {train.from} → {train.to}
                  {train.arrivalAtDest ? ` · arr ${train.arrivalAtDest}` : ''}
                </div>
              </div>

              <div className="font-mono-rail text-right text-base font-bold text-[#141413] lg:text-lg">
                +{formatDurationShort(train.waitMin)}
              </div>

              <div className="font-mono-rail col-start-3 text-right text-xs text-[#6B655C] sm:col-start-auto lg:text-sm">
                {getPlatformLabel(train.train)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="border-t border-b border-[#D6D1C4] py-5 text-sm text-[#6B655C] lg:text-base">
          No onward trains found in timetable from {junction}.
        </div>
      )}
    </section>
  );
}
