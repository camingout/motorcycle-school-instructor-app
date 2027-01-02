"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePreferences } from "../../preferences-provider";

type Interval = { startsAt: string; endsAt: string };
type SchoolLesson = { studentId: string; startsAt: string; endsAt: string };
type DayLesson = {
  id: string;
  studentName: string;
  startsAt: string;
  endsAt: string;
  status: string;
  lessonTypeName: string;
};
type OccupiedLesson = { startsAt: string; endsAt: string; status: string };

function minutes(value: string) {
  const [hours, mins] = value.split(":").map(Number);
  return hours * 60 + mins;
}
function clock(value: number) {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}
function localMinutes(value: string) {
  const date = new Date(value);
  return date.getHours() * 60 + date.getMinutes();
}
function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function SelectedDayAvailabilityPanel({
  date,
  instructorId,
  schoolId,
  lessons,
  refreshKey,
  durationMinutes,
  stepMinutes,
  selectedStartAt,
  onSelectTime,
  onToday,
}: {
  date: string;
  instructorId: string;
  schoolId?: string;
  lessons: DayLesson[];
  refreshKey: number;
  durationMinutes: number;
  stepMinutes: number;
  selectedStartAt: string;
  onSelectTime: (value: string) => void;
  onToday: () => void;
}) {
  const { language } = usePreferences();
  const en = language === "en";
  const [intervals, setIntervals] = useState<Interval[] | null>(null);
  const [schoolWorkingIntervals, setSchoolWorkingIntervals] = useState<Interval[] | null>(null);
  const [breaks, setBreaks] = useState<Interval[]>([]);
  const [schoolLessons, setSchoolLessons] = useState<SchoolLesson[]>([]);
  const [instructorLessons, setInstructorLessons] = useState<OccupiedLesson[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const loadedRequestKey = useRef("");

  useEffect(() => {
    if (!date || !instructorId) {
      setIntervals(null);
      setSchoolWorkingIntervals(null);
      setBreaks([]);
      setSchoolLessons([]);
      setInstructorLessons([]);
      loadedRequestKey.current = "";
      setLoading(false);
      setFailed(false);
      return;
    }
    let active = true;
    const requestKey = `${date}|${instructorId}|${schoolId ?? ""}`;
    const isFirstLoadForSelection = loadedRequestKey.current !== requestKey;
    setLoading(isFirstLoadForSelection);
    if (isFirstLoadForSelection) setFailed(false);
    const params = new URLSearchParams({ date, instructorId });
    if (schoolId) params.set("schoolId", schoolId);
    fetch(`/api/private/lessons/availability?${params.toString()}`, { cache: "no-store" })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("availability unavailable")))
      .then(data => {
        if (!active) return;
        loadedRequestKey.current = requestKey;
        setFailed(false);
        setIntervals(Array.isArray(data.intervals) ? data.intervals : data.intervals === null ? null : []);
        setSchoolWorkingIntervals(Array.isArray(data.schoolWorkingIntervals) ? data.schoolWorkingIntervals : data.schoolWorkingIntervals === null ? null : []);
        setBreaks(Array.isArray(data.breaks) ? data.breaks : []);
        setSchoolLessons(Array.isArray(data.schoolLessons) ? data.schoolLessons : []);
        setInstructorLessons(Array.isArray(data.instructorLessons) ? data.instructorLessons : []);
      })
      .catch(() => {
        if (!active) return;
        // Keep the last successful schedule visible during transient background failures.
        if (loadedRequestKey.current !== requestKey) setFailed(true);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [date, instructorId, schoolId, refreshKey]);

  const dayLessons = useMemo(() => lessons
    .filter(lesson => lesson.status !== "cancelled" && new Date(lesson.startsAt).getFullYear() === Number(date.slice(0, 4))
      && new Date(lesson.startsAt).getMonth() + 1 === Number(date.slice(5, 7))
      && new Date(lesson.startsAt).getDate() === Number(date.slice(8, 10)))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [lessons, date]);

  // Keep the recommendation in lockstep with SlotDateTimeInput: same working
  // intervals, slot step, lesson duration, current-time cutoff and occupied lessons.
  const availableStarts = useMemo(() => {
    if (!date || !Number.isFinite(durationMinutes) || durationMinutes <= 0 || date < localDateKey(new Date())) return [];
    const step = [15, 30, 60].includes(stepMinutes) ? stepMinutes : 1;
    const occupied = instructorLessons
      .filter(lesson => localDateKey(new Date(lesson.startsAt)) === date)
      .map(lesson => ({ start: localMinutes(lesson.startsAt), end: localMinutes(lesson.endsAt) }));
    const now = new Date();
    const earliest = date === localDateKey(now) ? now.getHours() * 60 + now.getMinutes() : 0;
    const result: number[] = [];
    for (const interval of intervals ?? []) {
      const start = minutes(interval.startsAt);
      const end = interval.endsAt === "24:00" ? 1440 : minutes(interval.endsAt);
      for (let minute = Math.max(Math.ceil(start / step) * step, Math.ceil(earliest / step) * step);
        minute + durationMinutes <= end;
        minute += step) {
        const finish = minute + durationMinutes;
        if (!occupied.some(item => item.start < finish && item.end > minute)) result.push(minute);
      }
    }
    return Array.from(new Set(result)).sort((a, b) => a - b);
  }, [date, durationMinutes, stepMinutes, intervals, instructorLessons]);

  const recommendedStart = availableStarts[0] ?? null;
  const selectedMinutes = selectedStartAt.startsWith(date + "T") ? minutes(selectedStartAt.slice(11, 16)) : null;

  const slots = useMemo(() => {
    const displayWorkingIntervals = schoolWorkingIntervals ?? intervals ?? [];
    const scheduleRanges = displayWorkingIntervals.map(item => ({
      start: minutes(item.startsAt),
      end: minutes(item.endsAt),
    }));
    const lessonRanges = dayLessons.map(lesson => ({
      start: localMinutes(lesson.startsAt),
      end: localMinutes(lesson.endsAt),
    }));
    // Show the full span covered by either the effective working schedule or
    // actual lessons. A lesson may intentionally be scheduled outside working
    // hours, and must remain visible as busy rather than being clipped away.
    // With no working intervals, actual lessons still define the visible range.
    const bounds = [...scheduleRanges, ...lessonRanges];
    if (!bounds.length) return [];
    const start = Math.floor(Math.min(...bounds.map(item => item.start)) / 60) * 60;
    const end = Math.max(start + 60, Math.ceil(Math.max(...bounds.map(item => item.end)) / 60) * 60);
    const result: { start: number; end: number; kind: "free" | "break" | "busy" | "outside"; title: string; schoolStudentCount: number }[] = [];
    for (let at = start; at < end; at += 60) {
      const finish = at + 60;
      const lesson = dayLessons.find(item => localMinutes(item.startsAt) < finish && localMinutes(item.endsAt) > at);
      const pause = breaks.find(item => minutes(item.startsAt) < finish && minutes(item.endsAt) > at);
      const working = (intervals ?? []).some(item => minutes(item.startsAt) < finish && minutes(item.endsAt) > at);
      const hourStart = new Date(date + "T00:00:00");
      hourStart.setMinutes(at);
      const hourEnd = new Date(hourStart.getTime() + 60 * 60 * 1000);
      const occupyingStudents = new Set(schoolLessons
        .filter(item => new Date(item.startsAt) < hourEnd && new Date(item.endsAt) > hourStart)
        .map(item => item.studentId));
      const schoolStudentCount = occupyingStudents.size;
      const lessonTime = lesson
        ? `${new Date(lesson.startsAt).toLocaleTimeString(en ? "en-GB" : "uk-UA", { hour: "2-digit", minute: "2-digit" })}–${new Date(lesson.endsAt).toLocaleTimeString(en ? "en-GB" : "uk-UA", { hour: "2-digit", minute: "2-digit" })}`
        : "";
      if (lesson) result.push({ start: at, end: finish, kind: "busy", title: `${lessonTime} · ${lesson.studentName}`, schoolStudentCount });
      else if (pause) result.push({ start: at, end: finish, kind: "break", title: en ? "Break" : "Перерва", schoolStudentCount });
      else if (working) result.push({ start: at, end: finish, kind: "free", title: en ? "Available" : "Вільно", schoolStudentCount });
      else result.push({ start: at, end: finish, kind: "outside", title: en ? "Outside working hours" : "Поза робочим графіком", schoolStudentCount });
    }
    return result;
  }, [intervals, schoolWorkingIntervals, breaks, dayLessons, schoolLessons, date, en]);

  const dateLabel = date ? new Intl.DateTimeFormat(en ? "en-GB" : "uk-UA", { weekday: "long", day: "numeric", month: "long" }).format(new Date(date + "T12:00:00")) : en ? "Select a date" : "Оберіть дату";

  return <aside aria-label={en ? "Selected day availability" : "Зайнятість вибраного дня"} style={{ border: "1px solid var(--border, #ddd)", borderRadius: 12, padding: 14, minWidth: 0, alignSelf: "start", background: "var(--surface, transparent)", flex: "1 1 280px" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <h3 style={{ margin: 0, fontSize: 16 }}>{en ? "Day Schedule" : "Графік дня"}</h3>
      <button type="button" className="button secondary" onClick={onToday} style={{ padding: "5px 10px", minHeight: 32, fontSize: 12 }}>{en ? "Today" : "Сьогодні"}</button>
      <span style={{ fontSize: 12, color: "var(--muted, #667085)" }}>{dateLabel}</span>
    </div>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, margin: "10px 0", fontSize: 11, color: "var(--muted, #667085)" }}>
      <span>🟢 {en ? "Available" : "Вільно"}</span><span>🔴 {en ? "Busy" : "Зайнято"}</span><span>🟠 {en ? "Break" : "Перерва"}</span><span>⚪ {en ? "Outside hours" : "Поза графіком"}</span>
    </div>
    {loading ? <p className="schedule-help">{en ? "Loading schedule…" : "Завантаження графіка…"}</p>
      : failed ? <p className="schedule-help">{en ? "Could not load the day schedule." : "Не вдалося завантажити графік дня."}</p>
      : slots.length === 0 ? <p className="schedule-help">{intervals === null
        ? (en ? "No working schedule is configured for this day. There are no lessons yet." : "Робочий графік для цього дня не налаштований. Занять поки немає.")
        : (en ? "There are no working hours or lessons on this date." : "На цю дату робочих годин і занять немає.")}</p>
      : <div style={{ display: "grid", gap: 5, maxHeight: 560, overflowY: "auto", paddingRight: 2 }}>
        {slots.map(slot => {
          const colors = slot.kind === "busy"
            ? { background: "rgba(217, 72, 72, .10)", border: "rgba(217, 72, 72, .35)", dot: "#D94848" }
            : slot.kind === "break"
              ? { background: "rgba(217, 154, 40, .12)", border: "rgba(217, 154, 40, .38)", dot: "#D99A28" }
              : slot.kind === "free"
                ? { background: "rgba(22, 163, 106, .09)", border: "rgba(22, 163, 106, .28)", dot: "#16A36A" }
                : { background: "var(--surface-muted, rgba(128, 128, 128, .06))", border: "var(--border, rgba(128, 128, 128, .2))", dot: "var(--muted, #89909b)" };
          const isSelected = selectedMinutes !== null && selectedMinutes >= slot.start && selectedMinutes < slot.end;
          const isRecommended = recommendedStart !== null && recommendedStart >= slot.start && recommendedStart < slot.end;
          const selectableStart = availableStarts.find(start => start >= slot.start && start < slot.end);
          const canSelect = slot.kind === "free" && selectableStart !== undefined;
          const style = isSelected
            ? { background: "rgba(22, 163, 106, .11)", border: "1px solid rgba(22, 163, 106, .32)" }
            : isRecommended
              ? { background: "rgba(22, 163, 106, .11)", border: "1px solid rgba(22, 163, 106, .32)" }
              : { background: colors.background, border: `1px solid ${colors.border}` };
          const content = <>
            <strong style={{ fontVariantNumeric: "tabular-nums" }}>{clock(slot.start)}–{clock(slot.end)}</strong>
            <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
              <span aria-hidden="true" style={{ width: 7, height: 7, flex: "0 0 7px", borderRadius: 8, background: colors.dot }} />
              <span style={{ overflowWrap: "anywhere" }}>{slot.title}</span>
              <span style={{ marginLeft: "auto", color: "var(--muted, #667085)", whiteSpace: "nowrap" }}>{en ? "School:" : "У школі:"} {slot.schoolStudentCount}</span>
            </span>
          </>;
          return canSelect
            ? <button key={slot.start} type="button" onClick={() => onSelectTime(`${date}T${clock(selectableStart!)}`)} aria-pressed={isSelected} aria-label={en ? `Select ${clock(selectableStart!)}` : `Обрати ${clock(selectableStart!)}` } style={{ display: "grid", gridTemplateColumns: "84px minmax(0,1fr)", alignItems: "center", gap: 8, padding: "10px 9px", borderRadius: 8, fontSize: 12, textAlign: "left", width: "100%", color: "inherit", cursor: "pointer", ...style }}>
              {content}
            </button>
            : <div key={slot.start} style={{ display: "grid", gridTemplateColumns: "84px minmax(0,1fr)", alignItems: "center", gap: 8, padding: "7px 9px", borderRadius: 8, fontSize: 12, ...style }}>
              {content}
            </div>;
        })}
      </div>}
    {recommendedStart === null && !loading && !failed && date >= localDateKey(new Date()) && <p className="schedule-help" style={{ marginBottom: 0 }}>{en ? "No available time for the selected lesson duration on this date." : "На цю дату немає доступного часу для вибраної тривалості заняття."}</p>}
    {slots.length > 0 && dayLessons.length > 0 && <p className="schedule-help" style={{ marginBottom: 0 }}>{en ? "Busy periods are shown in the corresponding hours based on each lesson’s actual time." : "Зайнятість показана у відповідних годинах з урахуванням фактичного часу кожного заняття."}</p>}
  </aside>;
}
