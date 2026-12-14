import { useEffect, useState, type ReactNode } from "react";
import { formatAmsterdamTime } from "../lib/format";
import { SERVER_RESOURCE_REFRESH_MS, startServerResourcePoll } from "../services/serverResourcePoll";
import { loadServerResources } from "../services/serverResourceService";
import type { ServerDisk, ServerResourceResponse, ServerResourceStatus } from "../types/serverResources";
import { DashboardDetailModal } from "./DashboardDetailModal";

type ServerResourceDialogProps = {
  serverId: string;
  serverName: string;
  onClose: () => void;
  returnFocus?: HTMLElement | null;
};

function filled(value: string | null | undefined) {
  const text = value?.trim();
  return text ? text : null;
}

function knownPercent(value: number | null | undefined): value is number {
  return value !== null && value !== undefined && Number.isFinite(value);
}

function percentText(value: number | null) {
  if (!knownPercent(value)) return null;
  return `${Math.round(value * 10) / 10}%`;
}

function formatBytes(value: number | null) {
  if (value === null || !Number.isFinite(value)) return null;
  const units = ["B", "KB", "MB", "GB", "TB"];
  let amount = value;
  let index = 0;
  while (amount >= 1024 && index < units.length - 1) {
    amount /= 1024;
    index += 1;
  }
  const shown = amount >= 10 || index === 0 ? Math.round(amount) : Math.round(amount * 10) / 10;
  return `${shown} ${units[index]}`;
}

function clock(iso: string | null) {
  if (!iso) return "–";
  try {
    return formatAmsterdamTime(iso);
  } catch {
    return "–";
  }
}

function statusLabel(status: ServerResourceStatus | null | undefined) {
  if (status === "up") return "In orde";
  if (status === "warning") return "Waarschuwing";
  if (status === "down" || status === "downPartial") return "Storing";
  if (status === "downAcknowledged") return "Bevestigd";
  if (status === "unusual") return "Afwijkend";
  if (status === "paused") return "Gepauzeerd";
  if (!status) return "–";
  return "Onbekend";
}

function statusClass(status: ServerResourceStatus | null | undefined) {
  if (status === "up") return "text-forest";
  if (status === "warning" || status === "unusual") return "text-gold";
  if (status === "down" || status === "downPartial") return "text-[#c45b4a]";
  return "text-mist";
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[16px] border border-veil/12 bg-veil/[0.04] px-4 py-3">
      <p className="text-[12px] tracking-[0.08em] text-mist uppercase">{label}</p>
      <p className="mt-1 font-display text-[28px] leading-none font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function diskHasReading(disk: ServerDisk) {
  return knownPercent(disk.usedPercentage) || disk.freeBytes !== null || disk.totalBytes !== null || disk.usedBytes !== null;
}

function DiskRow({ disk }: { disk: ServerDisk }) {
  const width = disk.usedPercentage === null ? 0 : Math.max(0, Math.min(100, disk.usedPercentage));
  const used = percentText(disk.usedPercentage);
  const free = formatBytes(disk.freeBytes);
  const total = formatBytes(disk.totalBytes);
  const detail = [
    used,
    free ? `vrij ${free}` : null,
    total ? `totaal ${total}` : null,
  ].filter((part): part is string => Boolean(part));
  return (
    <li className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 text-[16px] break-words">{disk.name}</p>
        <p className={`shrink-0 text-[14px] ${statusClass(disk.status)}`}>{statusLabel(disk.status)}</p>
      </div>
      {detail.length > 0 ? <p className="mt-1 text-[14px] text-mist tabular-nums">{detail.join(" · ")}</p> : null}
      {knownPercent(disk.usedPercentage) ? (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-veil/10">
          <div className="h-full rounded-full bg-gold" style={{ width: `${width}%` }} />
        </div>
      ) : null}
    </li>
  );
}

export function ServerResourceDialog({ serverId, serverName, onClose, returnFocus }: ServerResourceDialogProps) {
  const [payload, setPayload] = useState<ServerResourceResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let current: AbortController | null = null;
    const load = () => {
      current?.abort();
      const controller = new AbortController();
      current = controller;
      void loadServerResources(serverId, controller.signal)
        .then((next) => {
          if (!alive) return;
          setPayload(next);
          setFailed(false);
        })
        .catch((error: unknown) => {
          if (!alive || (error instanceof DOMException && error.name === "AbortError")) return;
          if (alive) setFailed(true);
        });
    };
    const stop = startServerResourcePoll(load, SERVER_RESOURCE_REFRESH_MS);
    return () => {
      alive = false;
      current?.abort();
      stop();
    };
  }, [serverId]);

  const server = payload?.server ?? null;
  const stale = Boolean(server) && (failed || payload?.cacheStatus === "stale");
  const unavailable = !server && (failed || payload?.cacheStatus === "unavailable");
  const disks = server?.disks.filter(diskHasReading) ?? [];
  const primaryDisk = disks[0] ?? null;
  const cpuPercent = percentText(server?.cpu?.usedPercent ?? null);
  const memoryPercent = percentText(server?.memory?.usedPercent ?? null);
  const memory = server?.memory ?? null;
  const memoryUsed = formatBytes(memory?.usedBytes ?? null);
  const memoryFree = formatBytes(memory?.freeBytes ?? null);
  const memoryTotal = formatBytes(memory?.totalBytes ?? null);
  const memoryVisible = Boolean(memoryPercent || memoryUsed || memoryFree || memoryTotal);
  const diskPercent = percentText(primaryDisk?.usedPercentage ?? null);
  const uptime = filled(server?.availability?.uptime);
  const ping = filled(server?.availability?.ping);
  const responseTime = filled(server?.availability?.responseTime);
  const lastReboot = filled(server?.availability?.lastReboot);
  const availabilityVisible = Boolean(uptime || ping || responseTime || lastReboot);
  const summary = [
    cpuPercent ? { label: "CPU", value: cpuPercent } : null,
    memoryPercent ? { label: "Geheugen", value: memoryPercent } : null,
    diskPercent ? { label: primaryDisk?.name || "Opslag", value: diskPercent } : null,
    uptime ? { label: "Uptime", value: uptime } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);
  const facts = [
    filled(server?.groupName) ? { label: "Groep", value: filled(server?.groupName)! } : null,
    filled(server?.ipAddress) ? { label: "IP-adres", value: filled(server?.ipAddress)! } : null,
    filled(server?.operatingSystem) ? { label: "Besturingssysteem", value: filled(server?.operatingSystem)! } : null,
    server?.lastUpdatedAt ? { label: "Laatste meting", value: clock(server.lastUpdatedAt) } : null,
    server ? { label: "PRTG-status", value: statusLabel(server.status), className: statusClass(server.status) } : null,
  ].filter((item): item is { label: string; value: string; className?: string } => item !== null);

  return (
    <DashboardDetailModal
      title={server?.serverName || serverName}
      kicker="Server"
      testId="server-resource-dialog"
      onClose={onClose}
      returnFocus={returnFocus}
      subtitle={
        <span className={statusClass(server?.status)}>
          {server ? statusLabel(server.status) : "Gegevens worden opgehaald"}
        </span>
      }
      footer={
        <p>
          {stale ? "Gegevens tijdelijk niet vernieuwd · " : ""}
          Laatst bijgewerkt {clock(server?.retrievedAt ?? payload?.retrievedAt ?? null)}
        </p>
      }
    >
      {!server && !unavailable ? <p className="text-[18px] text-mist">Servergegevens worden opgehaald.</p> : null}
      {unavailable ? <p className="text-[18px] text-mist">{payload?.error || "Servergegevens tijdelijk niet beschikbaar"}</p> : null}
      {server ? (
        <div className="grid gap-6">
          {summary.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {summary.map((item) => (
                <SummaryCard key={item.label} label={item.label} value={item.value} />
              ))}
            </div>
          ) : null}
          {facts.length > 0 ? (
            <dl className="dashboard-detail-fields">
              {facts.map((fact) => (
                <div key={fact.label} className="dashboard-detail-field">
                  <dt>{fact.label}</dt>
                  <dd className={fact.className}>{fact.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {cpuPercent && server.cpu ? (
            <Section title="CPU">
              <p className="text-[18px] tabular-nums">
                {cpuPercent} <span className={statusClass(server.cpu.status)}>{statusLabel(server.cpu.status)}</span>
              </p>
              <p className="text-[14px] text-mist">
                {[server.cpu.sensorName, server.cpu.measuredAt ? clock(server.cpu.measuredAt) : null].filter(Boolean).join(" · ")}
              </p>
            </Section>
          ) : null}
          {memoryVisible && memory ? (
            <Section title="Geheugen">
              {memoryPercent ? <p className="text-[18px] tabular-nums">{memoryPercent} gebruikt</p> : null}
              {memoryUsed || memoryFree || memoryTotal ? (
                <p className="text-[14px] text-mist">
                  {[
                    memoryUsed ? `gebruikt ${memoryUsed}` : null,
                    memoryFree ? `vrij ${memoryFree}` : null,
                    memoryTotal ? `totaal ${memoryTotal}` : null,
                  ].filter(Boolean).join(" · ")}
                </p>
              ) : null}
              <p className={`text-[14px] ${statusClass(memory.status)}`}>
                {[statusLabel(memory.status), memory.measuredAt ? clock(memory.measuredAt) : null].filter(Boolean).join(" · ")}
              </p>
            </Section>
          ) : null}
          {disks.length > 0 ? (
            <Section title="Opslag">
              <ul className="grid gap-3">
                {disks.map((disk) => (
                  <DiskRow key={disk.sourceSensorId} disk={disk} />
                ))}
              </ul>
            </Section>
          ) : null}
          {server.network.length > 0 ? (
            <Section title="Netwerk">
              <ul className="grid gap-2">
                {server.network.map((item) => {
                  const unit = item.unit ?? "";
                  const traffic = [
                    item.inbound !== null ? `in ${item.inbound} ${unit}`.trim() : null,
                    item.outbound !== null ? `uit ${item.outbound} ${unit}`.trim() : null,
                    item.errors !== null ? `fouten ${item.errors}` : null,
                  ].filter(Boolean);
                  return (
                    <li key={item.sourceSensorId} className="text-[16px]">
                      <span className="text-paper">{item.name}</span>{" "}
                      <span className="text-mist tabular-nums">{traffic.join(" · ")}</span>{" "}
                      <span className={statusClass(item.status)}>{statusLabel(item.status)}</span>
                    </li>
                  );
                })}
              </ul>
            </Section>
          ) : null}
          {availabilityVisible ? (
            <Section title="Beschikbaarheid">
              <p className="text-[16px] text-mist">
                {[
                  uptime ? `Uptime ${uptime}` : null,
                  ping ? `ping ${ping}` : null,
                  responseTime ? `responstijd ${responseTime}` : null,
                  lastReboot ? `laatste herstart ${lastReboot}` : null,
                ].filter(Boolean).join(" · ")}
              </p>
            </Section>
          ) : null}
          {server.alerts.length > 0 ? (
            <Section title="Waarschuwingen">
              <ul className="grid gap-2">
                {server.alerts.map((alert) => (
                  <li key={alert.id}>
                    <p className={`text-[16px] ${statusClass(alert.status)}`}>
                      {alert.name} · {statusLabel(alert.status)}
                    </p>
                    <p className="text-[14px] text-mist">
                      {[alert.message || alert.lastvalue, alert.measuredAt ? clock(alert.measuredAt) : null, alert.device]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      ) : null}
    </DashboardDetailModal>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[13px] tracking-[0.08em] text-mist uppercase">{title}</h3>
      {children}
    </section>
  );
}
