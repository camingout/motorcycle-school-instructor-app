"use client";

import { useEffect, useMemo, useState } from "react";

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

export function SelectedDayAvailabilityPanel({
  date,
  instructorId,
  lessons,
}: {
  date: string;
  instructorId: string;
  lessons: DayLesson[];
}) {
  const [intervals, setIntervals] = useState<Interval[] | null>(null);
  const [breaks, setBreaks] = useState<Interval[]>([]);
  const [schoolLessons, setSchoolLessons] = useState<SchoolLesson[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!date || !instructorId) {
      setIntervals(null);
      setBreaks([]);
      setSchoolLessons([]);
      return;
    }
    let active = true;
    setLoading(true);
    setFailed(false);
    fetch(`/api/private/lessons/availability?date=${encodeURIComponent(date)}&instructorId=${encodeURIComponent(instructorId)}`, { cache: "no-store" })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("availability unavailable")))
      .then(data => {
        if (!active) return;
        setIntervals(Array.isArray(data.intervals) ? data.intervals : data.intervals === null ? null : []);
        setBreaks(Array.isArray(data.breaks) ? data.breaks : []);
        setSchoolLessons(Array.isArray(data.schoolLessons) ? data.schoolLessons : []);
      })
      .catch(() => {
        if (!active) return;
        setIntervals([]);
        setBreaks([]);
        setSchoolLessons([]);
        setFailed(true);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [date, instructorId]);

  const dayLessons = useMemo(() => lessons
    .filter(lesson => lesson.status !== "cancelled" && new Date(lesson.startsAt).getFullYear() === Number(date.slice(0, 4))
      && new Date(lesson.startsAt).getMonth() + 1 === Number(date.slice(5, 7))
      && new Date(lesson.startsAt).getDate() === Number(date.slice(8, 10)))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [lessons, date]);

  const slots = useMemo(() => {
    if (!intervals?.length) return [];
    const all = [...intervals, ...breaks];
    const start = Math.floor(Math.min(...all.map(item => minutes(item.startsAt))) / 60) * 60;
    const end = Math.ceil(Math.max(...all.map(item => minutes(item.endsAt))) / 60) * 60;
    const result: { start: number; end: number; kind: "free" | "break" | "busy"; title: string; schoolStudentCount: number }[] = [];
    for (let at = start; at < end; at += 60) {
      const finish = at + 60;
      const lesson = dayLessons.find(item => localMinutes(item.startsAt) < finish && localMinutes(item.endsAt) > at);
      const pause = breaks.find(item => minutes(item.startsAt) < finish && minutes(item.endsAt) > at);
      const working = intervals.some(item => minutes(item.startsAt) < finish && minutes(item.endsAt) > at);
      const hourStart = new Date(date + "T00:00:00");
      hourStart.setMinutes(at);
      const hourEnd = new Date(hourStart.getTime() + 60 * 60 * 1000);
      const occupyingStudents = new Set(schoolLessons
        .filter(item => new Date(item.startsAt) < hourEnd && new Date(item.endsAt) > hourStart)
        .map(item => item.studentId));
      const schoolStudentCount = occupyingStudents.size;
      if (lesson) result.push({ start: at, end: finish, kind: "busy", title: lesson.studentName, schoolStudentCount });
      else if (pause) result.push({ start: at, end: finish, kind: "break", title: "Перерва", schoolStudentCount });
      else if (working) result.push({ start: at, end: finish, kind: "free", title: "Вільно", schoolStudentCount });
    }
    return result;
  }, [intervals, breaks, dayLessons, schoolLessons, date]);

  const dateLabel = date ? new Intl.DateTimeFormat("uk-UA", { weekday: "long", day: "numeric", month: "long" }).format(new Date(date + "T12:00:00")) : "Оберіть дату";

  return <aside aria-label="Зайнятість вибраного дня" style={{ border: "1px solid var(--border, #ddd)", borderRadius: 12, padding: 14, minWidth: 0, alignSelf: "start", background: "var(--surface, transparent)", flex: "1 1 280px" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
      <h3 style={{ margin: 0, fontSize: 16 }}>Графік дня</h3>
      <span style={{ fontSize: 12, color: "var(--muted, #667085)" }}>{dateLabel}</span>
    </div>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, margin: "10px 0", fontSize: 11, color: "var(--muted, #667085)" }}>
      <span>🟢 Вільно</span><span>🔴 Зайнято</span><span>🟠 Перерва</span>
    </div>
    {loading ? <p className="schedule-help">Завантаження графіка…</p>
      : failed ? <p className="schedule-help">Не вдалося завантажити графік дня.</p>
      : intervals === null ? <div>
        <p className="schedule-help">Робочий графік для цього дня не налаштований. Зайняті заняття:</p>
        {dayLessons.length ? dayLessons.map(lesson => <div key={lesson.id} style={{ padding: "8px 0", borderTop: "1px solid var(--border, #eee)", fontSize: 12 }}>
          <strong>{new Date(lesson.startsAt).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })}–{new Date(lesson.endsAt).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })}</strong> · {lesson.studentName}
        </div>) : <p className="schedule-help">Занять поки немає.</p>}
      </div>
      : slots.length === 0 ? <div>
        <p className="schedule-help">{dayLessons.length
          ? "Робочих годин за графіком немає. Фактично проведені та заплановані заняття за цей день:" 
          : "На цю дату робочих годин немає."}</p>
        {dayLessons.map(lesson => <div key={lesson.id} style={{ padding: "8px 0", borderTop: "1px solid var(--border, #eee)", fontSize: 12 }}>
          <strong>{new Date(lesson.startsAt).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })}–{new Date(lesson.endsAt).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })}</strong> · {lesson.studentName}
        </div>)}
      </div>
      : <div style={{ display: "grid", gap: 5, maxHeight: 560, overflowY: "auto", paddingRight: 2 }}>
        {slots.map(slot => {
          const colors = slot.kind === "busy"
            ? { background: "rgba(217, 72, 72, .10)", border: "rgba(217, 72, 72, .35)", dot: "#D94848" }
            : slot.kind === "break"
              ? { background: "rgba(217, 154, 40, .12)", border: "rgba(217, 154, 40, .38)", dot: "#D99A28" }
              : { background: "rgba(22, 163, 106, .09)", border: "rgba(22, 163, 106, .28)", dot: "#16A36A" };
          return <div key={slot.start} style={{ display: "grid", gridTemplateColumns: "84px minmax(0,1fr)", alignItems: "center", gap: 8, padding: "7px 9px", border: `1px solid ${colors.border}`, borderRadius: 8, background: colors.background, fontSize: 12 }}>
            <strong style={{ fontVariantNumeric: "tabular-nums" }}>{clock(slot.start)}–{clock(slot.end)}</strong>
            <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
              <span aria-hidden="true" style={{ width: 7, height: 7, flex: "0 0 7px", borderRadius: 8, background: colors.dot }} />
              <span style={{ overflowWrap: "anywhere" }}>{slot.title}</span>
              <span style={{ marginLeft: "auto", color: "var(--muted, #667085)", whiteSpace: "nowrap" }}>У школі: {slot.schoolStudentCount}</span>
            </span>
          </div>;
        })}
      </div>}
    {intervals !== null && intervals.length > 0 && dayLessons.length > 0 && <p className="schedule-help" style={{ marginBottom: 0 }}>Зайнятість показана з урахуванням тривалості кожного заняття.</p>}
  </aside>;
}
