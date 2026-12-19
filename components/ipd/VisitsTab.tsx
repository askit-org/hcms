"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarPlus,
  Clock,
  Droplets,
  Pencil,
  Plus,
  Stethoscope,
  Syringe,
  Trash2,
  User,
} from "lucide-react";
import styles from "./ipd.module.css";
import RoundDrawer from "./RoundDrawer";
import {
  dayLogForDate,
  fmtDate,
  inr,
  localDateKey,
  stayDates,
  stayDayOf,
} from "./format";
import { getDayRounds, getRoundSessionMeta } from "@/lib/utils/ipd";
import { useIpdMutations } from "@/lib/hooks/useQueries";
import ConfirmModal from "@/components/ConfirmModal";
import { toast } from "@/components/Toast";
import { getErrorMessage } from "@/lib/utils/error";
import type { IpdAdmission, IpdDoctorRound } from "@/lib/providers/types";

interface Props {
  admission: IpdAdmission;
  canEdit: boolean;
  autoAdd?: boolean;
}

export default function VisitsTab({ admission, canEdit, autoAdd }: Props) {
  const today = localDateKey();
  const admissionDay = localDateKey(admission.admissionDate);
  const isOpen = admission.status === "ADMITTED";
  const editable = canEdit && isOpen;

  // Calculate the effective discharge day if discharged
  const effectiveDischargeDay = useMemo(() => {
    if (isOpen) return null;
    if (admission.dischargeDate) return localDateKey(admission.dischargeDate);
    const logs = admission.dayWiseLogs || [];
    const lastLog = logs[logs.length - 1];
    return lastLog?.date ? localDateKey(lastLog.date) : admissionDay;
  }, [isOpen, admission.dischargeDate, admission.dayWiseLogs, admissionDay]);

  // Active selected date (never defaults to today for old/discharged admissions)
  const [selected, setSelected] = useState<string>(() => {
    if (!isOpen) {
      const logs = admission.dayWiseLogs || [];
      if (logs.length > 0) {
        const lastLog = logs[logs.length - 1];
        if (lastLog?.date) return localDateKey(lastLog.date);
      }
      if (admission.dischargeDate) return localDateKey(admission.dischargeDate);
      return admissionDay;
    }

    const daysSince = stayDayOf(today, admission.admissionDate);
    if (daysSince >= 1 && daysSince <= 7) {
      return today;
    }

    const logs = admission.dayWiseLogs || [];
    if (logs.length > 0) {
      const lastLog = logs[logs.length - 1];
      if (lastLog?.date) return localDateKey(lastLog.date);
    }
    return today >= admissionDay ? today : admissionDay;
  });

  const [drawer, setDrawer] = useState<{
    open: boolean;
    date: string;
    round: IpdDoctorRound | null;
  }>({
    open: false,
    date: selected,
    round: null,
  });

  const [toDelete, setToDelete] = useState<{
    round: IpdDoctorRound;
    dayNumber: number;
  } | null>(null);
  const { updateDayLog, deleteDayLog } = useIpdMutations();

  useEffect(() => {
    if (autoAdd && editable) {
      setDrawer({ open: true, date: selected, round: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAdd]);

  // Compile all dates of the stay + any date from dayWiseLogs + current selected date
  const allDates = useMemo(() => {
    const set = new Set<string>();

    // 1. Always include all dates that have recorded logs
    for (const log of admission.dayWiseLogs || []) {
      if (log.date) set.add(localDateKey(log.date));
    }

    // 2. Always include admission date (Day 1)
    set.add(admissionDay);

    if (isOpen) {
      // Active stay
      const daysSince = stayDayOf(today, admission.admissionDate);
      // Recent active stay: show full calendar progression up to today
      if (daysSince >= 1 && daysSince <= 7) {
        for (const d of stayDates(admission)) {
          set.add(d);
        }
      } else {
        // Older active stay: don't flood with dozens of blank days, but include today
        if (today >= admissionDay) {
          set.add(today);
        }
      }

      if (selected && selected >= admissionDay) {
        set.add(selected);
      }
    } else {
      // Discharged stay: strictly bound to stay duration
      const discDay = effectiveDischargeDay;
      if (discDay) {
        set.add(discDay);
        const stayLength = stayDayOf(discDay, admission.admissionDate);
        if (stayLength >= 1 && stayLength <= 14) {
          for (const d of stayDates(admission)) {
            if (d <= discDay) set.add(d);
          }
        }
      }

      if (selected && selected >= admissionDay && (!discDay || selected <= discDay)) {
        set.add(selected);
      }
    }

    return [...set].filter(Boolean).sort();
  }, [admission, selected, admissionDay, isOpen, today, effectiveDischargeDay]);

  // Next chronological day for 1-click continuation
  const nextDayDate = useMemo(() => {
    const maxDate = allDates.length > 0 ? allDates[allDates.length - 1] : admissionDay;
    const base = maxDate;
    const d = new Date(`${base}T00:00:00`);
    d.setDate(d.getDate() + 1);
    return localDateKey(d);
  }, [allDates, admissionDay]);

  const nextDayNum = stayDayOf(nextDayDate, admission.admissionDate);

  const activeLog = dayLogForDate(admission, selected);
  const rounds = activeLog ? getDayRounds(activeLog) : [];
  const dayInjectionsAndFluids = rounds.flatMap((r) =>
    (r.injectionsAndFluids || []).map((item) => ({ ...item, roundTime: r.time })),
  );
  const dayCharges = activeLog ? Number(activeLog.dailyCharges) || 0 : 0;
  const currentDayNo = stayDayOf(selected, admission.admissionDate);

  // Remove visit round
  const handleRemoveRound = async () => {
    if (!activeLog || !toDelete) return;
    try {
      const remaining = rounds.filter((r) => r.id !== toDelete.round.id);
      if (remaining.length === 0) {
        await deleteDayLog.mutateAsync({
          id: admission.id,
          dayNumber: activeLog.dayNumber,
        });
      } else {
        const allProcedures = remaining.flatMap((r) => r.procedures || []);
        const totalCharges = remaining.reduce(
          (sum, r) => sum + (Number(r.charges) || 0),
          0,
        );
        const latestRound = remaining[remaining.length - 1];

        await updateDayLog.mutateAsync({
          id: admission.id,
          dayNumber: activeLog.dayNumber,
          input: {
            date: activeLog.date || selected,
            doctorNotes: latestRound?.doctorNotes || "",
            nursingNotes: latestRound?.nursingNotes || "",
            dietNotes: latestRound?.dietNotes || "",
            medicinesAdministered: latestRound?.medicinesAdministered || "",
            vitals: latestRound?.vitals || {},
            medications: latestRound?.medications || [],
            injectionsAndFluids: remaining.flatMap((r) => r.injectionsAndFluids || []),
            procedures: allProcedures,
            dailyCharges: totalCharges,
            rounds: remaining,
          },
        });
      }
      toast("Visit removed.", "success");
    } catch (err) {
      toast(getErrorMessage(err, "Could not remove the visit."), "error");
    } finally {
      setToDelete(null);
    }
  };

  const openAddForDate = (targetDate: string) => {
    setSelected(targetDate);
    setDrawer({ open: true, date: targetDate, round: null });
  };

  return (
    <div>
      {/* ── Top Bar: Title ── */}
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontWeight: 700,
            fontSize: "1.05rem",
            color: "var(--text-primary)",
          }}
        >
          Doctor Visits &amp; Daily Care Rounds
        </div>
        <div className="text-xs text-secondary">
          Select any day from the list to view its bedside rounds, vitals, clinical progress, medications, and procedures.
        </div>
      </div>

      {/* ── Two-Column Layout: Days one below each (Left) & Data next to them (Right) ── */}
      <div className={styles.progressLayout}>
        {/* ── Left Column: Days one below each ── */}
        <aside style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "0 2px",
            }}
          >
            <span
              style={{
                fontSize: "0.74rem",
                color: "var(--text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.5px",
                fontWeight: 700,
              }}
            >
              Days of Stay
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              {isOpen && selected !== today && today >= admissionDay && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => setSelected(today)}
                  title={`Jump to Today (${fmtDate(today)})`}
                  style={{ fontSize: "0.72rem", padding: "2px 6px" }}
                >
                  ↳ Today
                </button>
              )}
              {selected !== admissionDay && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => setSelected(admissionDay)}
                  title={`Jump to Day 1 (${fmtDate(admissionDay)})`}
                  style={{ fontSize: "0.72rem", padding: "2px 6px" }}
                >
                  ↳ Day 1
                </button>
              )}
            </div>
          </div>

          {/* Vertical list of days "one below each" */}
          <div
            className={styles.dayList}
            role="tablist"
            aria-label="Days of inpatient stay"
          >
            {allDates.map((d) => {
              const dayLog = dayLogForDate(admission, d);
              const count = dayLog ? getDayRounds(dayLog).length : 0;
              const isToday = d === today && isOpen;
              const isSelected = d === selected;
              const isMissing = count === 0 && d <= today && isOpen;
              const dayNum = stayDayOf(d, admission.admissionDate);

              return (
                <button
                  key={d}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`${styles.dayItem} ${isSelected ? styles.dayItemActive : ""}`}
                  onClick={() => setSelected(d)}
                  title={
                    count
                      ? `${count} visit${count === 1 ? "" : "s"} recorded`
                      : "No visits recorded for this day"
                  }
                >
                  <div className={styles.dayTitle}>
                    <span>
                      Day {dayNum}
                      {isToday ? " · Today" : ""}
                    </span>
                    {(count > 0 || isMissing) && (
                      <span
                        className={styles.dateChipDot}
                        style={{
                          background:
                            count > 0
                              ? isSelected
                                ? "var(--accent)"
                                : "var(--green)"
                              : "var(--amber)",
                        }}
                        aria-hidden
                      />
                    )}
                  </div>
                  <div
                    className={styles.daySub}
                    style={{
                      fontWeight: 600,
                      color: isSelected
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                    }}
                  >
                    {fmtDate(d)}
                  </div>
                  <div
                    className={styles.daySub}
                    style={{
                      fontSize: "0.72rem",
                      color: isMissing ? "var(--amber)" : "var(--text-muted)",
                    }}
                  >
                    {count > 0
                      ? `${count} visit${count === 1 ? "" : "s"} logged`
                      : isMissing
                        ? "No visits recorded"
                        : "Planned"}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quick Actions in Left Sidebar: + Next Day */}
          {editable && (
            <div style={{ marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{
                  width: "100%",
                  borderRadius: 8,
                  borderStyle: "dashed",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  padding: "8px 10px",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                  background: "rgba(13, 148, 136, 0.08)",
                }}
                onClick={() => openAddForDate(nextDayDate)}
                title={`Chart visit for next day (${fmtDate(nextDayDate)})`}
              >
                <Plus size={14} /> Next Day (Day {nextDayNum})
              </button>
            </div>
          )}
        </aside>

        {/* ── Right Panel: Selected Day Data shown next to days list ── */}
        <div style={{ minWidth: 0 }}>
          <div className="card">
            <div
              className="flex-between"
              style={{
                marginBottom: 16,
                gap: 10,
                flexWrap: "wrap",
                borderBottom: "1px solid var(--border)",
                paddingBottom: 12,
              }}
            >
              <div>
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: "1.1rem",
                    color: "var(--text-primary)",
                  }}
                >
                  Day {currentDayNo} · {fmtDate(selected)}
                  {selected === today && isOpen && (
                    <span
                      className="badge badge-green"
                      style={{ marginLeft: 8, fontSize: "0.74rem" }}
                    >
                      Today
                    </span>
                  )}
                </div>
                <div
                  className="text-xs text-secondary"
                  style={{ marginTop: 2 }}
                >
                  {rounds.length}{" "}
                  {rounds.length === 1 ? "visit / round" : "visits / rounds"}{" "}
                  recorded
                  {dayCharges > 0
                    ? ` · Procedure charges: ${inr(dayCharges)}`
                    : ""}
                </div>
              </div>

              {editable && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openAddForDate(selected)}
                    style={{ fontWeight: 700 }}
                  >
                    <Plus size={15} /> Add Visit for Day {currentDayNo}
                  </button>
                </div>
              )}
            </div>

            {/* Day Injections & IV Fluids Summary Strip */}
            {dayInjectionsAndFluids.length > 0 && (
              <div
                style={{
                  marginBottom: 14,
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "rgba(59, 130, 246, 0.06)",
                  border: "1px solid rgba(59, 130, 246, 0.22)",
                }}
              >
                <div
                  style={{
                    fontSize: "0.74rem",
                    fontWeight: 700,
                    color: "var(--blue, #3b82f6)",
                    textTransform: "uppercase",
                    letterSpacing: "0.4px",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    marginBottom: 6,
                  }}
                >
                  <Droplets size={13} />
                  <span>Day {currentDayNo} Injections &amp; IV Fluids Log ({dayInjectionsAndFluids.length})</span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {dayInjectionsAndFluids.map((item, idx) => (
                    <span
                      key={item.id || idx}
                      style={{
                        background: "var(--surface-solid)",
                        border: `1px solid ${item.kind === "IV_FLUID" ? "rgba(59, 130, 246, 0.35)" : "rgba(13, 148, 136, 0.35)"}`,
                        padding: "3px 8px",
                        borderRadius: 6,
                        fontSize: "0.78rem",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      {item.kind === "IV_FLUID" ? (
                        <Droplets size={12} style={{ color: "var(--blue, #3b82f6)" }} />
                      ) : (
                        <Syringe size={12} style={{ color: "var(--accent)" }} />
                      )}
                      <strong>{item.name}</strong>
                      {item.doseOrVolume ? ` · ${item.doseOrVolume}` : ""}
                      {item.route ? ` (${item.route === "IV_INFUSION" ? "IV Drip" : item.route})` : ""}
                      {item.frequencyOrRate ? ` · ${item.frequencyOrRate}` : ""}
                      {(item.administeredAt || item.roundTime) ? ` @ ${item.administeredAt || item.roundTime}` : ""}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Visits Timeline or Empty State */}
            {rounds.length === 0 ? (
              <div className="empty-state" style={{ padding: "36px 16px" }}>
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: "50%",
                    background: "var(--surface-3)",
                    color: "var(--text-muted)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    margin: "0 auto 12px",
                  }}
                >
                  <Stethoscope size={26} />
                </div>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: "1rem",
                    color: "var(--text-primary)",
                    marginBottom: 4,
                  }}
                >
                  No visits recorded for Day {currentDayNo} ({fmtDate(selected)}
                  )
                </div>
                <p
                  style={{
                    maxWidth: 460,
                    margin: "0 auto 16px",
                    fontSize: "0.86rem",
                    color: "var(--text-secondary)",
                  }}
                >
                  Record doctor rounds, bedside vitals, nursing observations,
                  medications, and procedures for this day.
                </p>
                {editable && (
                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      justifyContent: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openAddForDate(selected)}
                    >
                      <Plus size={15} /> Record Visit for Day {currentDayNo}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className={styles.timeline}>
                {rounds.map((r, idx) => {
                  const meta = getRoundSessionMeta(r.roundType);
                  const isNursing = (r.roundType || "")
                    .toLowerCase()
                    .includes("nurs");
                  const v = r.vitals || {};
                  const vitalChips = [
                    v.bp && `BP: ${v.bp} mmHg`,
                    v.pulse && `Pulse: ${v.pulse} bpm`,
                    v.temp && `Temp: ${v.temp} °F`,
                    v.spo2 && `SpO₂: ${v.spo2}%`,
                    v.respRate && `RR: ${v.respRate}/min`,
                    v.sugar && `Sugar: ${v.sugar} mg/dL`,
                  ].filter(Boolean) as string[];

                  const roundProcTotal = (r.procedures || []).reduce(
                    (sum, p) =>
                      sum +
                      (Number(p.totalPrice) ||
                        (Number(p.quantity) || 1) * (Number(p.unitPrice) || 0)),
                    0,
                  );

                  return (
                    <article
                      key={r.id || idx}
                      className="card card-sm"
                      style={{
                        borderLeft: `4px solid ${isNursing ? "var(--blue)" : "var(--accent)"}`,
                        background: "var(--surface-solid)",
                        boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
                        marginBottom: 10,
                      }}
                    >
                      {/* Round Header */}
                      <div className={styles.entryHead}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            flexWrap: "wrap",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "0.86rem",
                              fontWeight: 700,
                              color: "var(--text-primary)",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                            }}
                          >
                            <Clock size={14} style={{ color: "var(--accent)" }} />
                            <span>{r.time || "Visit"}</span>
                          </span>

                          {r.doctorName && (
                            <span
                              style={{
                                fontSize: "0.84rem",
                                color: "var(--text-muted)",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                              }}
                            >
                              <User size={13} /> {r.doctorName}
                            </span>
                          )}
                        </div>

                        {editable && (
                          <div className={styles.entryActions}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              aria-label="Edit visit"
                              title="Edit visit"
                              onClick={() =>
                                setDrawer({
                                  open: true,
                                  date: selected,
                                  round: r,
                                })
                              }
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: "var(--red)" }}
                              aria-label="Delete visit"
                              title="Delete visit"
                              onClick={() =>
                                setToDelete({
                                  round: r,
                                  dayNumber: activeLog!.dayNumber,
                                })
                              }
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Vitals Pills */}
                      {vitalChips.length > 0 && (
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 6,
                            marginTop: 8,
                          }}
                        >
                          {vitalChips.map((c) => (
                            <span
                              key={c}
                              className="badge badge-teal"
                              style={{
                                fontSize: "0.75rem",
                                padding: "3px 8px",
                              }}
                            >
                              {c}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Doctor Notes */}
                      {r.doctorNotes && (
                        <div
                          style={{
                            marginTop: 8,
                            fontSize: "0.88rem",
                            color: "var(--text-primary)",
                            whiteSpace: "pre-wrap",
                            lineHeight: 1.5,
                          }}
                        >
                          {r.doctorNotes}
                        </div>
                      )}

                      {/* Nursing Notes */}
                      {r.nursingNotes && (
                        <div
                          style={{
                            marginTop: 6,
                            fontSize: "0.82rem",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <strong style={{ color: "var(--blue)" }}>
                            Nursing Directives:
                          </strong>{" "}
                          {r.nursingNotes}
                        </div>
                      )}

                      {/* Diet Notes */}
                      {r.dietNotes && (
                        <div
                          style={{
                            marginTop: 4,
                            fontSize: "0.82rem",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <strong>Diet:</strong> {r.dietNotes}
                        </div>
                      )}

                      {/* Medications Ordered */}
                      {(r.medications || []).length > 0 && (
                        <div
                          style={{
                            marginTop: 8,
                            borderTop: "1px solid var(--border-light)",
                            paddingTop: 6,
                          }}
                        >
                          <span
                            style={{
                              fontSize: "0.76rem",
                              fontWeight: 700,
                              color: "var(--text-muted)",
                              textTransform: "uppercase",
                            }}
                          >
                            Medicines Given / Ordered:
                          </span>
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              gap: 6,
                              marginTop: 4,
                            }}
                          >
                            {r.medications!.map((m, i) => (
                              <span
                                key={i}
                                style={{
                                  background: "var(--surface-1)",
                                  border: "1px solid var(--border)",
                                  padding: "2px 8px",
                                  borderRadius: 6,
                                  fontSize: "0.78rem",
                                }}
                              >
                                <strong>{m.name}</strong>
                                {m.dose ? ` · ${m.dose}` : ""}
                                {m.timing ? ` (${m.timing})` : ""}
                                {m.instructions ? ` · ${m.instructions}` : ""}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Injections & IV Fluids Administered */}
                      {(r.injectionsAndFluids || []).length > 0 && (
                        <div
                          style={{
                            marginTop: 8,
                            borderTop: "1px solid var(--border-light)",
                            paddingTop: 6,
                          }}
                        >
                          <span
                            style={{
                              fontSize: "0.76rem",
                              fontWeight: 700,
                              color: "var(--text-muted)",
                              textTransform: "uppercase",
                            }}
                          >
                            Injections &amp; IV Fluids:
                          </span>
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              gap: 6,
                              marginTop: 4,
                            }}
                          >
                            {r.injectionsAndFluids!.map((item, i) => {
                              const isFluid = item.kind === "IV_FLUID";
                              return (
                                <span
                                  key={item.id || i}
                                  style={{
                                    background: isFluid
                                      ? "rgba(59, 130, 246, 0.08)"
                                      : "rgba(13, 148, 136, 0.08)",
                                    border: `1px solid ${isFluid ? "rgba(59, 130, 246, 0.3)" : "rgba(13, 148, 136, 0.3)"}`,
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    fontSize: "0.78rem",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 5,
                                  }}
                                >
                                  {isFluid ? (
                                    <Droplets size={12} style={{ color: "var(--blue, #3b82f6)" }} />
                                  ) : (
                                    <Syringe size={12} style={{ color: "var(--accent)" }} />
                                  )}
                                  <span>
                                    <strong>{item.name}</strong>
                                    {item.doseOrVolume ? ` · ${item.doseOrVolume}` : ""}
                                    {item.route ? ` · ${item.route === "IV_INFUSION" ? "IV Drip" : item.route}` : ""}
                                    {item.frequencyOrRate ? ` · ${item.frequencyOrRate}` : ""}
                                    {item.administeredAt ? ` @ ${item.administeredAt}` : ""}
                                    {item.administeredBy ? ` · by ${item.administeredBy}` : ""}
                                    {item.notes ? ` (${item.notes})` : ""}
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Procedures & Charges */}
                      {(r.procedures || []).length > 0 && (
                        <div
                          style={{
                            marginTop: 8,
                            borderTop: "1px solid var(--border-light)",
                            paddingTop: 6,
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 8,
                          }}
                        >
                          <div>
                            <span
                              style={{
                                fontSize: "0.76rem",
                                fontWeight: 700,
                                color: "var(--text-muted)",
                                textTransform: "uppercase",
                              }}
                            >
                              Procedures &amp; Hospital Charges:
                            </span>
                            <div
                              style={{
                                fontSize: "0.82rem",
                                color: "var(--text-primary)",
                                marginTop: 2,
                              }}
                            >
                              {r
                                .procedures!.map(
                                  (p) =>
                                    `${p.name}${p.quantity > 1 ? ` × ${p.quantity}` : ""} (${inr(p.totalPrice || p.quantity * p.unitPrice)})`,
                                )
                                .join(", ")}
                            </div>
                          </div>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: "0.88rem",
                              color: "var(--accent)",
                            }}
                          >
                            Visit Charges: {inr(roundProcTotal)}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Round Drawer Form ── */}
      {drawer.open && (
        <RoundDrawer
          key={`${drawer.round?.id || 'new'}-${drawer.date}-${admission.id}`}
          open={drawer.open}
          onClose={() => setDrawer({ open: false, date: selected, round: null })}
          admission={admission}
          dateKey={drawer.date}
          round={drawer.round}
          onSaved={(d) => setSelected(d)}
        />
      )}

      {/* ── Delete Confirmation Modal ── */}
      <ConfirmModal
        isOpen={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={handleRemoveRound}
        title="Delete this visit round?"
        description="The clinical notes, vitals, medications, and procedure charges recorded in this visit will be removed."
        confirmText="Delete Visit"
        variant="danger"
        isLoading={updateDayLog.isPending || deleteDayLog.isPending}
      />
    </div>
  );
}
