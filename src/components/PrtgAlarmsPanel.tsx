import { useState } from "react";
import { motion } from "framer-motion";
import { OctagonAlert, TriangleAlert } from "lucide-react";
import type { PrtgAlarm, PrtgAlarmStatus } from "../types";
import { CardState } from "./CardState";
import { PrtgAlarmDetail } from "./PrtgAlarmDetail";

type PrtgAlarmsPanelProps = {
  alarms: PrtgAlarm[];
  status: "loading" | "error" | "empty" | "ready" | "fallback";
  message?: string;
  refreshing?: boolean;
};

type AlarmKind = "down" | "warning" | "unusual" | "quiet";

const statusLabel: Record<PrtgAlarmStatus, string> = {
  warning: "Warning",
  down: "Down",
  unusual: "Unusual",
  downPartial: "Partial",
  downAcknowledged: "Bevestigd",
};

function shortName(value: string) {
  return value.replace(/\.teunesen\.local$/i, "").replace(/\.local$/i, "");
}

function alarmKind(alarm: PrtgAlarm): AlarmKind {
  if (alarm.acknowledged || alarm.status === "downAcknowledged") return "quiet";
  if (alarm.status === "down" || alarm.status === "downPartial") return "down";
  if (alarm.status === "warning") return "warning";
  if (alarm.status === "unusual") return "unusual";
  return "quiet";
}

function kindRank(kind: AlarmKind) {
  if (kind === "down") return 0;
  if (kind === "warning") return 1;
  if (kind === "unusual") return 2;
  return 3;
}

function countLabel(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

function rowClass(kind: AlarmKind, onDownCard: boolean) {
  if (kind === "down") return "alarm-row-down";
  if (kind === "warning") return onDownCard ? "alarm-row-warning alarm-row-warning-on-down" : "alarm-row-warning";
  if (kind === "unusual") return "alarm-row-unusual";
  return onDownCard ? "alarm-row-quiet-on-down" : "alarm-row-quiet";
}

function badgeClass(kind: AlarmKind) {
  if (kind === "down") return "bg-white text-[#9d0c08]";
  if (kind === "warning") return "alarm-badge-warning";
  if (kind === "unusual") return "bg-water/25 text-water";
  return "bg-white/10 text-current";
}

function AlarmBanner({ downCount, warningCount }: { downCount: number; warningCount: number }) {
  if (downCount > 0) {
    return (
      <div className="alarm-banner-down -mx-5 -mt-4 mb-3 flex items-center justify-between gap-3 px-5 py-3.5" role="status">
        <div className="flex min-w-0 items-center gap-3">
          <OctagonAlert className="h-10 w-10 shrink-0 text-white" strokeWidth={2.4} aria-hidden />
          <div className="min-w-0">
            <h2 className="font-display text-[36px] leading-none font-bold tracking-[0.03em] text-white uppercase">Storing</h2>
            <p className="mt-1 text-[15px] font-semibold text-white/85">
              {countLabel(downCount, "open storing", "open storingen")}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-display text-[42px] leading-none font-bold text-white tabular-nums">{downCount}</p>
          {warningCount > 0 ? (
            <p className="mt-1 text-[14px] font-bold text-[#ffe9a0]">
              {countLabel(warningCount, "waarschuwing", "waarschuwingen")}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="alarm-banner-warning -mx-5 -mt-4 mb-3 flex items-center justify-between gap-3 px-5 py-3" role="status">
      <div className="flex min-w-0 items-center gap-3">
        <TriangleAlert className="h-9 w-9 shrink-0" strokeWidth={2.4} aria-hidden />
        <div className="min-w-0">
          <h2 className="font-display text-[32px] leading-none font-bold tracking-[0.03em] uppercase">Waarschuwing</h2>
          <p className="mt-1 text-[15px] font-semibold opacity-80">
            {countLabel(warningCount, "open waarschuwing", "open waarschuwingen")}
          </p>
        </div>
      </div>
      <p className="font-display text-[40px] leading-none font-bold tabular-nums">{warningCount}</p>
    </div>
  );
}

export function PrtgAlarmsPanel({ alarms, status, message, refreshing = false }: PrtgAlarmsPanelProps) {
  const [selected, setSelected] = useState<PrtgAlarm | null>(null);

  if (status === "loading") {
    return <CardState status="loading" title="Storingen" message="PRTG-gegevens worden opgehaald." />;
  }
  if (status === "error") {
    return <CardState status="error" title="Storingen" message={message || "PRTG niet gekoppeld"} />;
  }
  if (status === "empty" || alarms.length === 0) {
    return (
      <div className="tv-card flex h-full min-h-0 flex-col overflow-hidden px-5 py-4" data-refreshing={refreshing}>
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-display text-[28px] leading-none font-semibold tracking-[-0.015em]">Storingen</h2>
          <p className="text-[15px] text-forest">Geen</p>
        </div>
        <div className="mt-4 flex min-h-0 flex-1 items-center justify-center rounded-[18px] border border-veil/10 bg-veil/[0.03] px-4">
          <p className="text-center text-[17px] text-mist">{message || "Geen open waarschuwingen."}</p>
        </div>
      </div>
    );
  }

  const ordered = [...alarms].sort(
    (left, right) => kindRank(alarmKind(left)) - kindRank(alarmKind(right)) || left.device.localeCompare(right.device, "nl"),
  );
  const downCount = ordered.filter((alarm) => alarmKind(alarm) === "down").length;
  const warningCount = ordered.filter((alarm) => alarmKind(alarm) === "warning").length;
  const beacon = downCount > 0 ? "down" : warningCount > 0 ? "warning" : "calm";

  return (
    <>
      <div
        className={`tv-card flex h-full min-h-0 flex-col overflow-hidden px-5 py-4 ${beacon === "down" ? "alarm-beacon-down" : ""} ${beacon === "warning" ? "alarm-beacon-warning" : ""}`}
        data-refreshing={refreshing}
      >
        {beacon === "calm" ? (
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-display text-[28px] leading-none font-semibold tracking-[-0.015em]">Storingen</h2>
            <p className="text-[15px] text-mist">{ordered.length} actief</p>
          </div>
        ) : (
          <AlarmBanner downCount={downCount} warningCount={warningCount} />
        )}
        <ul
          className={`prtg-alarms-scroll flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1 ${beacon === "calm" ? "mt-3" : ""}`}
        >
          {ordered.map((alarm, index) => {
            const kind = alarmKind(alarm);
            const quietText = kind === "quiet" || kind === "unusual";
            return (
              <motion.li
                key={alarm.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(index, 5) * 0.03, ease: "easeOut" }}
              >
                <button
                  type="button"
                  className={`relative w-full rounded-[16px] px-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${rowClass(kind, beacon === "down")} ${kind === "down" ? "py-3.5" : "py-3"} ${kind === "quiet" ? "opacity-80" : ""}`}
                  onClick={() => setSelected(alarm)}
                >
                  <div className="flex items-center gap-2">
                    {kind === "down" ? <OctagonAlert className="h-6 w-6 shrink-0 text-white" strokeWidth={2.4} aria-hidden /> : null}
                    {kind === "warning" ? <TriangleAlert className="h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden /> : null}
                    <p
                      className={`min-w-0 flex-1 truncate font-display font-bold tracking-[-0.01em] ${kind === "down" ? "text-[26px]" : kind === "warning" ? "text-[22px]" : "text-[20px] font-semibold"}`}
                    >
                      {shortName(alarm.device)}
                    </p>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[13px] font-bold tracking-[0.04em] uppercase ${badgeClass(kind)}`}
                    >
                      {statusLabel[alarm.status]}
                    </span>
                  </div>
                  <p className={`mt-1 truncate font-medium ${kind === "down" ? "text-[18px] text-white/95" : kind === "warning" ? "text-[16px]" : "text-[15px]"} ${quietText ? "text-mist" : ""}`}>
                    {alarm.sensor}
                    {alarm.message ? ` · ${alarm.message}` : ""}
                  </p>
                  {alarm.sinceLabel ? (
                    <p className={`mt-1 text-[14px] font-semibold ${kind === "down" ? "text-white/80" : kind === "warning" ? "opacity-75" : "text-slate"}`}>
                      Speelt al {alarm.sinceLabel}
                    </p>
                  ) : null}
                </button>
              </motion.li>
            );
          })}
        </ul>
      </div>
      {selected ? <PrtgAlarmDetail alarm={selected} onClose={() => setSelected(null)} /> : null}
    </>
  );
}
