"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { StudentContactFields } from "./student-contact-fields";
import { SlotDateTimeInput } from "./slot-date-time-input";
import { SelectedDayAvailabilityPanel } from "./selected-day-availability-panel";
import { usePreferences } from "../../preferences-provider";

type Student = { id: string; fullName: string; phone: string | null };
type LessonType = { id: string; name: string; defaultDurationMinutes: number | null; priceAmount: string | null; currency: string; courseLength: number | null; isActive: boolean };
type CourseTemplate = { id: string; name: string; totalLessons: number; priceAmount: string | null; currency: string; isActive: boolean };
type Instructor = { id: string; displayName: string };
type School = { id: string; name: string; color: string; isActive: boolean; kind: "main" | "branch" };
type Payment = { lessonId: string | null; studentCourseId: string | null; status: string };
type ProgressCourse = { id: string; studentId: string; instructorId: string; name: string; lessonTypeId: string | null; totalLessons: number; completedLessons: number; plannedLessons: number; paidLessons: number; status: string; isClosed: boolean };
type ProgressLesson = { id: string; studentId: string; studentCourseId: string | null; lessonTypeName: string; lessonNumber: number | null; durationMinutes: number; status: string; startsAt: string; courseProgressEnd: number | null; courseTotal: number | null; oneOffNumber: number | null };
type Lesson = {
  id: string; studentId: string; studentName: string; lessonTypeName: string;
  durationMinutes: number; startsAt: string; endsAt: string; status: string; notes: string | null;
  schoolId: string | null; schoolName: string | null; schoolColor: string | null;
};

function localInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function monthRange(date: Date) {
  const from = new Date(date.getFullYear(), date.getMonth(), 1);
  const to = new Date(date.getFullYear(), date.getMonth() + 1, 1);
  return { from: from.toISOString(), to: to.toISOString() };
}
function formatDate(value: string, language: "uk" | "en" = "uk") {
  return new Intl.DateTimeFormat(language === "en" ? "en-GB" : "uk-UA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}
const statusLabels: Record<string, string> = {
  scheduled: "Заплановано", completed: "Проведено", cancelled: "Скасовано",
  no_show: "Не відбулося", needs_confirmation: "Потребує підтвердження",
};
const statusBadgeColors = {
  paidCompleted: { color: "#16A36A", background: "#ECFDF3", border: "#ABEFC6" },
  unpaidCompleted: { color: "#B42318", background: "#FEF3F2", border: "#FECDCA" },
  paidScheduled: { color: "#2563EB", background: "#EFF6FF", border: "#BFDBFE" },
  unpaidScheduled: { color: "#D97706", background: "#FFFAEB", border: "#FEDF89" },
  cancelled: { color: "#98A2B3", background: "#F2F4F7", border: "#D0D5DD" },
  noShow: { color: "#B42318", background: "#FEF3F2", border: "#FECDCA" },
  needsConfirmation: { color: "#D97706", background: "#FFFAEB", border: "#FEDF89" },
};

export function LessonsCalendarPanel({ activeSchoolId }: { activeSchoolId: string }) {
  const { t, language } = usePreferences();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [availabilityRefreshKey, setAvailabilityRefreshKey] = useState(0);
  const [schools, setSchools] = useState<School[]>([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState("");
  const [calendarSchoolId, setCalendarSchoolId] = useState(activeSchoolId || "all");
  const [canManageSchools, setCanManageSchools] = useState(false);
  const [calendarView, setCalendarView] = useState<"list" | "load">("list");
  const [students, setStudents] = useState<Student[]>([]);
  const [instructorOptions, setInstructorOptions] = useState<Instructor[]>([]);
  const [instructorId, setInstructorId] = useState("");
  const [currentInstructorName, setCurrentInstructorName] = useState("");
  const [payments, setPayments] = useState<Payment[]>([]);
  const [progressCourses, setProgressCourses] = useState<ProgressCourse[]>([]);
  const [progressLessons, setProgressLessons] = useState<ProgressLesson[]>([]);
  const [studentCardId, setStudentCardId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [scheduleWarnings, setScheduleWarnings] = useState<string[]>([]);
  const [slotStepMinutes, setSlotStepMinutes] = useState(0);
  const [studentId, setStudentId] = useState("");
  const [studentCourseId, setStudentCourseId] = useState("");
  const [addingStudent, setAddingStudent] = useState(false);
  const [newStudentName, setNewStudentName] = useState("");
  const [newStudentPhone, setNewStudentPhone] = useState("");
  const [newStudentEmail, setNewStudentEmail] = useState("");
  const [newStudentTelegram, setNewStudentTelegram] = useState("");
  const [startsAt, setStartsAt] = useState(() => localInputValue(new Date(Date.now() + 60 * 60 * 1000)));
  const [duration, setDuration] = useState("60");
  const [lessonTypeName, setLessonTypeName] = useState("Практичне заняття");
  const [lessonTypeId, setLessonTypeId] = useState("");
  const [priceAmount, setPriceAmount] = useState("");
  const [lessonTypes, setLessonTypes] = useState<LessonType[]>([]);
  const [courseTemplates, setCourseTemplates] = useState<CourseTemplate[]>([]);
  const [courseTemplateId, setCourseTemplateId] = useState("");
  const [notes, setNotes] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editDuration, setEditDuration] = useState("60");
  const [editSchoolId, setEditSchoolId] = useState("");

  async function triggerCalendarSync() {
    try {
      await fetch("/api/private/google-calendar/sync", { method: "POST" });
    } catch {
      // Lesson persistence remains authoritative; queued sync can be retried later.
    }
  }

  const range = useMemo(() => monthRange(month), [month]);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [lessonResponse, studentResponse, progressResponse, slotSettingsResponse, membersResponse, catalogResponse, schoolsResponse] = await Promise.all([
        fetch(`/api/private/lessons?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}&instructorId=${encodeURIComponent(instructorId)}${calendarSchoolId !== "all" ? `&schoolId=${encodeURIComponent(calendarSchoolId)}` : ""}`, { cache: "no-store" }),
        fetch("/api/private/students", { cache: "no-store" }),
        fetch("/api/private/student-progress", { cache: "no-store" }),
        fetch(`/api/private/lessons/slot-settings${calendarSchoolId !== "all" ? `?schoolId=${encodeURIComponent(calendarSchoolId)}` : ""}`, { cache: "no-store" }),
        fetch("/api/organizations/members", { cache: "no-store" }),
        fetch("/api/private/learning-catalog", { cache: "no-store" }),
        fetch("/api/organizations/schools", { cache: "no-store" }),
      ]);
      if (!lessonResponse.ok || !studentResponse.ok) throw new Error(t("Не вдалося завантажити заняття або список учнів."));
      const [lessonData, studentData, progressData] = await Promise.all([
        lessonResponse.json(), studentResponse.json(),
        progressResponse.ok ? progressResponse.json() : Promise.resolve({ payments: [] }),
      ]);
      setLessons(lessonData.lessons ?? []);
      // Notify the changes panel only after the calendar has received the same fresh lesson data.
      window.dispatchEvent(new Event("schedule-live-refresh"));
      setStudents(studentData.students ?? []);
      if (schoolsResponse.ok) {
        const schoolData = await schoolsResponse.json();
        const activeSchools: School[] = (schoolData.schools ?? []).filter((item: School) => item.isActive);
        setSchools(activeSchools);
        setCanManageSchools(Boolean(schoolData.canManageSchools));
        setSelectedSchoolId(current => activeSchools.some(item => item.id === current)
          ? current : activeSchools.find(item => item.kind === "main")?.id ?? activeSchools[0]?.id ?? "");
        if (schoolData.canManageSchools) {
          setCalendarSchoolId(current => current === "all"
            ? activeSchools.find(item => item.kind === "main")?.id ?? "all"
            : activeSchools.some(item => item.id === current) ? current : activeSchools.find(item => item.kind === "main")?.id ?? "all");
        } else {
          setCalendarSchoolId(current => current === "all" || activeSchools.some(item => item.id === current) ? current : "all");
        }
      }
      if (catalogResponse.ok) {
        const catalogData = await catalogResponse.json();
        const activeTypes: LessonType[] = (catalogData.lessonTypes ?? []).filter((item: LessonType) => item.isActive);
        setLessonTypes(activeTypes);
        setCourseTemplates((catalogData.courseTemplates ?? []).filter((item: CourseTemplate) => item.isActive));
        setLessonTypeId(current => activeTypes.find(item => item.id === current)?.id ?? activeTypes.find(item => item.name === lessonTypeName)?.id ?? activeTypes[0]?.id ?? "");
        if (activeTypes.length) setLessonTypeName(current => activeTypes.some(item => item.name === current) ? current : activeTypes[0].name);
      }
      let hasInstructorOptions = false;
      if (membersResponse.ok) {
        const memberData = await membersResponse.json();
        const options: Instructor[] = (memberData.members ?? [])
          .filter((member: { status?: string; instructorId?: string | null; instructorIsActive?: boolean | null; fullName?: string | null }) => member.status === "active" && member.instructorId && member.instructorIsActive !== false)
          .map((member: { instructorId: string; fullName?: string | null; email?: string }) => ({ id: member.instructorId, displayName: member.fullName?.trim() || member.email || "Інструктор" }));
        setInstructorOptions(options);
        hasInstructorOptions = options.length > 0;
        if (options.length) {
          setInstructorId(current => options.some(option => option.id === current) ? current : options[0].id);
          setCurrentInstructorName("");
        }
      }
      if (!hasInstructorOptions) {
        const selfResponse = await fetch("/api/organizations/instructors/self", { cache: "no-store" });
        if (selfResponse.ok) {
          const selfData = await selfResponse.json();
          if (selfData.instructor?.id) {
            setInstructorId(selfData.instructor.id);
            setCurrentInstructorName(selfData.instructor.displayName || "Поточний інструктор");
          }
        }
      }
      setPayments(progressData.payments ?? []);
      setProgressCourses(progressData.courses ?? []);
      setProgressLessons(progressData.lessons ?? []);
      if (slotSettingsResponse.ok) {
        const slotSettings = await slotSettingsResponse.json();
        setSlotStepMinutes(Number(slotSettings.effectiveStepMinutes) || 0);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Помилка завантаження."));
    } finally {
      setLoading(false);
    }
  }, [range, instructorId, calendarSchoolId]);
  useEffect(() => { void load(); }, [load]);

  // Keep server-owned lesson status and day occupancy current while the calendar stays open.
  // Poll only the changing datasets; the slower-moving catalogs remain loaded by load().
  const refreshLiveSchedule = useCallback(async () => {
    try {
      const [lessonResponse, progressResponse] = await Promise.all([
        fetch(`/api/private/lessons?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}&instructorId=${encodeURIComponent(instructorId)}${calendarSchoolId !== "all" ? `&schoolId=${encodeURIComponent(calendarSchoolId)}` : ""}`, { cache: "no-store" }),
        fetch("/api/private/student-progress", { cache: "no-store" }),
      ]);
      if (!lessonResponse.ok) return;
      const [lessonData, progressData] = await Promise.all([
        lessonResponse.json(),
        progressResponse.ok ? progressResponse.json() : Promise.resolve(null),
      ]);
      setLessons(lessonData.lessons ?? []);
      if (progressData) {
        setPayments(progressData.payments ?? []);
        setProgressCourses(progressData.courses ?? []);
        setProgressLessons(progressData.lessons ?? []);
      }
      setAvailabilityRefreshKey(value => value + 1);
    } catch {
      // A transient polling failure must not replace the last successfully loaded schedule.
    }
  }, [range, instructorId, calendarSchoolId]);

  useEffect(() => {
    let inFlight = false;
    const refreshIfVisible = () => {
      if (document.visibilityState !== "visible" || inFlight) return;
      inFlight = true;
      void refreshLiveSchedule().finally(() => { inFlight = false; });
    };
    const interval = window.setInterval(refreshIfVisible, 30_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refreshLiveSchedule]);


  async function createStudent() {
    if (!newStudentName.trim()) { setError(t("Вкажіть ім’я учня.")); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/private/students", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: newStudentName, phone: newStudentPhone, email: newStudentEmail, telegram: newStudentTelegram }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося додати учня."));
      setStudents(current => [...current, data.student].sort((a, b) => a.fullName.localeCompare(b.fullName, "uk")));
      setStudentId(data.student.id);
      setNewStudentName(""); setNewStudentPhone(""); setNewStudentEmail(""); setNewStudentTelegram("");
      setAddingStudent(false); setMessage(t("Учня додано до списку."));
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка додавання учня.")); }
    finally { setBusy(false); }
  }


  async function createLesson(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!studentId || !startsAt) { setError(t("Оберіть учня та час заняття.")); return; }
    const lessonSchoolId = activeSchoolId || (calendarSchoolId !== "all" ? calendarSchoolId : selectedSchoolId);
    if (!lessonSchoolId) { setError(t("Оберіть конкретну школу або філію у фільтрі календаря.")); return; }
    setBusy(true); setError(""); setMessage(""); setScheduleWarnings([]);
    const start = new Date(startsAt);
    const end = new Date(start.getTime() + Number(duration) * 60_000);
    try {
      const response = await fetch("/api/private/lessons", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId, schoolId: lessonSchoolId, studentCourseId: studentCourseId || null, courseTemplateId: courseTemplateId || null, instructorId: instructorId || undefined, startsAt: start.toISOString(), endsAt: end.toISOString(),
          durationMinutes: Number(duration), lessonTypeId: courseTemplateId ? null : (lessonTypeId || null), lessonTypeName: courseTemplateId ? (courseTemplates.find(item => item.id === courseTemplateId)?.name ?? lessonTypeName) : lessonTypeName,
          priceAmount: studentCourseId || courseTemplateId || !priceAmount || !Number.isFinite(Number(priceAmount)) ? null : Math.round(Number(priceAmount) * Number(duration) / 60 * 100) / 100,
          notes: notes || null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося створити заняття."));
      setScheduleWarnings(Array.isArray(data.warnings) ? data.warnings.filter((item: unknown): item is string => typeof item === "string") : []);
      setNotes(""); setCourseTemplateId(""); setStudentCourseId("");
      setMessage(t("Заняття додано."));
      await triggerCalendarSync();
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка збереження.")); }
    finally { setBusy(false); }
  }

  function beginEdit(lesson: Lesson) {
    setEditingId(lesson.id);
    setEditStart(localInputValue(new Date(lesson.startsAt)));
    setEditDuration(String(lesson.durationMinutes));
    setEditSchoolId(lesson.schoolId || "");
  }
  async function saveEdit(lesson: Lesson) {
    const start = new Date(editStart);
    if (!Number.isFinite(start.getTime())) { setError(t("Перевірте дату й час.")); return; }
    if (!editSchoolId) { setError(t("Оберіть школу або філію для заняття.")); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/private/lessons/${lesson.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instructorId,
          startsAt: start.toISOString(),
          endsAt: new Date(start.getTime() + Number(editDuration) * 60_000).toISOString(),
          durationMinutes: Number(editDuration),
          schoolId: editSchoolId,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося оновити заняття."));
      setScheduleWarnings(Array.isArray(data.warnings) ? data.warnings.filter((item: unknown): item is string => typeof item === "string") : []);
      setEditingId(""); setMessage(t("Час заняття оновлено.")); await triggerCalendarSync(); await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка оновлення.")); }
    finally { setBusy(false); }
  }
  async function changeStatus(lesson: Lesson, status: string) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/private/lessons/${lesson.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося змінити статус."));
      await triggerCalendarSync();
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка зміни статусу.")); }
    finally { setBusy(false); }
  }
  async function changePayment(lesson: Lesson, paid: boolean) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/private/lessons/${lesson.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentReceived: paid }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося змінити оплату."));
      setMessage(paid ? t("Заняття позначено як оплачене.") : t("Оплату заняття скасовано."));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка зміни оплати.")); }
    finally { setBusy(false); }
  }
  async function deleteLesson(lesson: Lesson) {
    if (!window.confirm(`${t("Скасувати заняття")} з учнем «${lesson.studentName}»?`)) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/private/lessons/${lesson.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося скасувати заняття."));
      await triggerCalendarSync();
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка скасування.")); }
    finally { setBusy(false); }
  }

  const monthLabel = new Intl.DateTimeFormat(language === "en" ? "en-GB" : "uk-UA", { month: "long", year: "numeric" }).format(month);
  const monthDays = useMemo(() => {
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const offset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
    const days = Array.from({ length: count }, (_, index) => {
      const date = new Date(month.getFullYear(), month.getMonth(), index + 1);
      const dayLessons = lessons.filter(lesson => {
        const starts = new Date(lesson.startsAt);
        return starts.getFullYear() === date.getFullYear() && starts.getMonth() === date.getMonth() && starts.getDate() === date.getDate();
      }).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
      const totalMinutes = dayLessons.reduce((sum, lesson) => sum + (lesson.status === "cancelled" ? 0 : lesson.durationMinutes), 0);
      return { date, lessons: dayLessons, totalMinutes };
    });
    return { offset, days };
  }, [month, lessons]);
  const weekdayLabels = language === "en" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"];
  const statusBarColors: Record<string, string> = { scheduled: "#2563EB", completed: "#16A36A", cancelled: "#98A2B3", no_show: "#B42318", needs_confirmation: "#D97706" };

  return <section className="schedule-card lessons-calendar-panel" aria-labelledby="lessons-calendar-title">
    <div className="schedule-card-title" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
      <div><h2 id="lessons-calendar-title">{t("Календар занять")}</h2><p>{t("Заняття зберігаються на сервері та доступні після входу з іншого пристрою")}</p></div>
      {activeSchoolId ? <span className="calendar-school-filter"><span>{t("АКТИВНА ФІЛІЯ")}</span><strong>{schools.find(school => school.id === activeSchoolId)?.name ?? ""}</strong></span> : null}
    </div>
    <div className="lessons-workspace-grid">
    <form className="lessons-create-form" onSubmit={createLesson}>
      <div className="lessons-create-heading">
        <div><h3>{t("Додати заняття")}</h3><p className="schedule-help">{t("Заповніть основні параметри та збережіть у календарі.")}</p></div>
      </div>

      <section className="lesson-form-section lesson-participants-section">
        <div className="lesson-section-heading"><span className="lesson-section-number">1</span><strong>{t("Учасники та програма")}</strong></div>
        <div className="lesson-participants-grid">
          <label>{t("Інструктор")}
            {instructorOptions.length > 0 ? <select required value={instructorId} onChange={e => { setInstructorId(e.target.value); setStudentCourseId(""); setCourseTemplateId(""); }} style={{ display: "block", width: "100%", marginTop: 5 }}>
              {instructorOptions.map(instructor => <option key={instructor.id} value={instructor.id}>{instructor.displayName}</option>)}
            </select> : <div style={{ marginTop: 5, padding: "8px 10px", border: "1px solid var(--border, #ddd)", borderRadius: 8 }}>{currentInstructorName || t("Поточний інструктор")}</div>}
          </label>
          <div>
            <label>Учень</label>
            <div style={{ display: "flex", gap: 7, marginTop: 5 }}>
              <select className="lesson-student-select" required value={studentId} onChange={e => { setStudentId(e.target.value); setStudentCourseId(""); setCourseTemplateId(""); }}>
                <option value="">{t("Оберіть учня")}</option>
                {students.map(student => <option key={student.id} value={student.id}>{student.fullName}{student.phone ? ` · ${student.phone}` : ""}</option>)}
              </select>
              <button type="button" className="button secondary" onClick={() => setAddingStudent(value => !value)} style={{ whiteSpace: "nowrap", paddingInline: 11 }}>{addingStudent ? t("Скасувати") : "+ Учень"}</button>
            </div>
          </div>
        </div>
        {!canManageSchools && calendarSchoolId === "all" && <label>{t("Школа заняття")}
          <select required value={selectedSchoolId} onChange={event => setSelectedSchoolId(event.target.value)} style={{ display: "block", width: "100%", marginTop: 5 }}>
            <option value="">{t("Оберіть школу або філію")}</option>
            {schools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}
          </select>
          <span className="schedule-help">{t("Коли календар показує всі призначені філії, виберіть філію для нового заняття.")}</span>
        </label>}
        <label>{t("Навчальна програма")}
          <select value={courseTemplateId ? `course:${courseTemplateId}` : lessonTypeId ? `oneoff:${lessonTypeId}` : ""} onChange={e => {
            const value = e.target.value;
            if (value.startsWith("course:")) {
              setCourseTemplateId(value.slice(7)); setStudentCourseId(""); setLessonTypeId(""); setPriceAmount("");
              const template = courseTemplates.find(item => item.id === value.slice(7));
              if (template) setLessonTypeName(template.name);
            } else if (value.startsWith("oneoff:")) {
              const id = value.slice(7); const selected = lessonTypes.find(item => item.id === id);
              setCourseTemplateId(""); setStudentCourseId(""); setLessonTypeId(id);
              if (selected) { setLessonTypeName(selected.name); if (selected.defaultDurationMinutes) setDuration(String(selected.defaultDurationMinutes)); setPriceAmount(selected.priceAmount ?? ""); }
            } else { setCourseTemplateId(""); setStudentCourseId(""); setLessonTypeId(""); }
          }} required style={{ display: "block", width: "100%", marginTop: 5 }}>
            <option value="">{t("Оберіть тип заняття")}</option>
            {lessonTypes.map(item => <option key={`oneoff:${item.id}`} value={`oneoff:${item.id}`}>{item.name} · {t("Разове")}</option>)}
            {courseTemplates.map(item => <option key={`course:${item.id}`} value={`course:${item.id}`}>{item.name} · {item.totalLessons} {t("занять у курсі")}</option>)}
          </select>
        </label>
        {courseTemplateId && <p className="schedule-help" style={{ margin: 0 }}>{t("Курс буде автоматично призначено учню та додано до його картки разом із заняттям.")}</p>}
        {addingStudent && <div className="lesson-new-student-form">
          <strong>{t("Новий учень")}</strong>
          <label>{t("Ім’я та прізвище")}<input required value={newStudentName} maxLength={160} onChange={e => setNewStudentName(e.target.value)} style={{ display: "block", width: "100%", marginTop: 5 }} /></label>
          <StudentContactFields phone={newStudentPhone} onPhoneChange={setNewStudentPhone} telegram={newStudentTelegram} onTelegramChange={setNewStudentTelegram} />
          <label>Email<input type="email" value={newStudentEmail} maxLength={254} onChange={e => setNewStudentEmail(e.target.value)} style={{ display: "block", width: "100%", marginTop: 5 }} /></label>
          <div><button type="button" className="button" disabled={busy || !newStudentName.trim()} onClick={() => void createStudent()}>{t("Зберегти учня")}</button></div>
        </div>}
      </section>

      <section className="lesson-form-section lesson-time-section">
        <div className="lesson-section-heading"><span className="lesson-section-number">2</span><strong>{t("Час і тривалість")}</strong></div>
        <div className="lesson-time-fields">
          <SlotDateTimeInput label={t("Дата й час")} value={startsAt} onChange={setStartsAt} stepMinutes={slotStepMinutes} durationMinutes={Number(duration)} instructorId={instructorId} schoolId={activeSchoolId} />
          <fieldset className="lesson-value-fieldset">
            <legend>{t("Тривалість, хв")}</legend>
            <input type="number" min="15" max="1440" step="15" value={duration} onChange={e => setDuration(e.target.value)} required />
          </fieldset>
          <fieldset className="lesson-value-fieldset lesson-units-field" aria-live="polite">
            <legend>{t("Навч. одиниці")}</legend>
            <output>{(Math.round((Number(duration || 0) / 60) * 10) / 10).toLocaleString(language === "en" ? "en-US" : "uk-UA", { maximumFractionDigits: 1 })}</output>
          </fieldset>
        </div>
        <p className="schedule-help" style={{ margin: 0 }}>{t("1 одиниця = 60 хв")} · {t("Заняття буде закріплене за вибраним інструктором.")}</p>
      </section>

      <section className="lesson-form-section lesson-cost-section">
        <div className="lesson-section-heading"><span className="lesson-section-number">3</span><strong>{t("Вартість і примітка")}</strong></div>
        {studentCourseId || courseTemplateId ? <p className="schedule-help" style={{ margin: 0 }}>{t("Оплата цього заняття входить у вартість призначеного курсу.")}</p> : <div className="lesson-price-grid">
          <label>{t("Вартість за 60 хв, грн")}<input type="number" min="0" step="0.01" value={priceAmount} onChange={e => setPriceAmount(e.target.value)} style={{ display: "block", width: "100%", marginTop: 5 }} /></label>
          {priceAmount !== "" && Number.isFinite(Number(priceAmount)) && Number(priceAmount) >= 0 && <p className="schedule-help" style={{ margin: "0 0 8px" }}>{t("Вартість заняття")}: <strong>{(Math.round(Number(priceAmount) * Number(duration || 0) / 60 * 100) / 100).toLocaleString(language === "en" ? "en-US" : "uk-UA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} грн</strong></p>}
        </div>}
        <label>{t("Примітка")}<textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} maxLength={4000} placeholder={t("Необов’язкова інформація про заняття")} style={{ display: "block", width: "100%", marginTop: 5, resize: "vertical" }} /></label>
      </section>

      <div className="lesson-submit-row">
        {students.length === 0 && !loading && <p className="schedule-help" style={{ margin: 0 }}>{t("Додайте першого учня кнопкою «Новий учень» вище.")}</p>}
        <button className="button" type="submit" disabled={busy || students.length === 0 || !instructorId} style={{ minWidth: 170, marginLeft: "auto" }}>{busy ? t("Збереження…") : t("Додати заняття")}</button>
      </div>
    </form>
    <div className="lessons-calendar-side">
    <SelectedDayAvailabilityPanel
      date={startsAt.slice(0, 10)}
      instructorId={instructorId}
      schoolId={activeSchoolId}
      lessons={lessons}
      refreshKey={availabilityRefreshKey}
      durationMinutes={Number(duration)}
      stepMinutes={slotStepMinutes}
      selectedStartAt={startsAt}
      onSelectTime={setStartsAt}
      onToday={() => {
        const today = new Date();
        const pad = (value: number) => String(value).padStart(2, "0");
        setStartsAt(`${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}T${startsAt.slice(11, 16)}`);
      }}
    />
    {scheduleWarnings.length > 0 && <div role="status" aria-live="polite" style={{ padding: 12, marginBottom: 16, border: "1px solid #D97706", borderRadius: 10, background: "var(--surface-muted, #FFFAEB)", color: "var(--foreground, #7A2E0E)" }}>
      <strong>{t("Заняття збережено, але зверніть увагу:")}</strong>
      <ul style={{ margin: "8px 0 0", paddingLeft: 20 }}>{scheduleWarnings.map((warning, index) => <li key={index}>{t(warning)}</li>)}</ul>
    </div>}
    </div>
    </div>

    <div className="lessons-month-section">
    <div className="month-toolbar lessons-month-toolbar">
      <button type="button" className="month-nav" aria-label={t("Попередній місяць")} onClick={() => setMonth(current => new Date(current.getFullYear(), current.getMonth() - 1, 1))}>‹</button>
      <strong>{monthLabel}</strong>
      <button type="button" className="month-nav" aria-label={t("Наступний місяць")} onClick={() => setMonth(current => new Date(current.getFullYear(), current.getMonth() + 1, 1))}>›</button>
    </div>
    {error && <p role="alert" className="google-calendar-error">{t(error)}</p>}
    {message && <p role="status" className="google-calendar-message">{message}</p>}

    <div className="lessons-view-tabs" role="tablist" aria-label={t("Вигляд календаря")}>
      <button type="button" role="tab" aria-selected={calendarView === "list"} className={calendarView === "list" ? "button" : "button secondary"} onClick={() => setCalendarView("list")}>{t("Список занять")}</button>
      <button type="button" role="tab" aria-selected={calendarView === "load"} className={calendarView === "load" ? "button" : "button secondary"} onClick={() => setCalendarView("load")}>{t("Завантаження місяця")}</button>
    </div>
    {loading ? <p>{t("Завантаження занять…")}</p> : calendarView === "load" ? <div style={{ display: "grid", gap: 10 }}>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 12 }}>
        {Object.entries({ scheduled: t("Заплановано"), completed: t("Проведено"), no_show: t("Не прийшов"), needs_confirmation: t("Потребує підтвердження") }).map(([status, label]) => <span key={status} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: statusBarColors[status] }} />{label}</span>)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 5 }}>
        {weekdayLabels.map(label => <div key={label} style={{ textAlign: "center", fontSize: 12, fontWeight: 700, color: "var(--muted, #667085)", padding: "4px 0" }}>{label}</div>)}
        {Array.from({ length: monthDays.offset }, (_, index) => <div key={"empty-" + index} aria-hidden="true" />)}
        {monthDays.days.map(day => {
          const activeLessons = day.lessons.filter(lesson => lesson.status !== "cancelled");
          const hours = day.totalMinutes / 60;
          const fill = Math.min(100, hours / 8 * 100);
          return <div key={day.date.toISOString()} style={{ minWidth: 0, minHeight: 94, padding: 7, border: "1px solid var(--border, #ddd)", borderRadius: 9, background: "var(--surface, transparent)", display: "flex", flexDirection: "column", gap: 5 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 3 }}>
              <strong style={{ fontSize: 13 }}>{day.date.getDate()}</strong>
              {hours > 0 && <span style={{ fontSize: 10, color: "var(--muted, #667085)", whiteSpace: "nowrap" }}>{Number(hours.toFixed(1))} г</span>}
            </div>
            <div title={t("Завантаження відносно 8 робочих годин")} style={{ height: 5, borderRadius: 4, background: "var(--surface-muted, #EAECF0)", overflow: "hidden" }}>
              <div style={{ height: "100%", width: fill + "%", background: "#667085", borderRadius: 4 }} />
            </div>
            {activeLessons.length > 0 && <div title={activeLessons.map(lesson => lesson.studentName + ": " + lesson.durationMinutes + " хв — " + t(statusLabels[lesson.status] ?? lesson.status)).join("; ")} style={{ display: "flex", height: 8, gap: 1, overflow: "hidden", borderRadius: 3 }}>
              {activeLessons.map(lesson => <span key={lesson.id} style={{ display: "block", minWidth: 2, flex: lesson.durationMinutes + " 1 0", background: statusBarColors[lesson.status] ?? "#667085" }} />)}
            </div>}
            <span style={{ fontSize: 10, color: "var(--muted, #667085)", lineHeight: 1.2 }}>{day.lessons.length ? day.lessons.length + " " + t("зан.") : "—"}</span>
          </div>;
        })}
      </div>
      <p className="schedule-help" style={{ margin: 0 }}>{t("Сіра шкала показує зайнятість відносно 8 годин на день. Кольорова смужка поділена між заняттями пропорційно їх тривалості; скасовані заняття не враховуються в годинах.")}</p>
    </div> : lessons.length === 0 ? <p className="schedule-help">{t("На цей місяць занять немає.")}</p> : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 10, alignItems: "start" }}>
      {lessons.map(lesson => <article className="lesson-entry-card" key={lesson.id} style={{ padding: 14, border: "1px solid var(--border, #ddd)", borderRadius: 12, display: "grid", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <strong>{lesson.studentName}</strong>
          {(() => {
            const paid = payments.some(payment => payment.lessonId === lesson.id && payment.status === "paid");
            const statusKey = lesson.status === "cancelled" ? "cancelled"
              : lesson.status === "no_show" ? "noShow"
              : lesson.status === "needs_confirmation" ? "needsConfirmation"
              : lesson.status === "completed" ? (paid ? "paidCompleted" : "unpaidCompleted")
              : paid ? "paidScheduled" : "unpaidScheduled";
            const labels: Record<string, string> = {
              paidCompleted: "Проведено й оплачено",
              unpaidCompleted: "Проведено, але не оплачено",
              paidScheduled: "Заплановано й оплачено",
              unpaidScheduled: "Заплановано, але не оплачено",
              cancelled: "Скасовано",
              noShow: "Не відбулося",
              needsConfirmation: "Потребує підтвердження",
            };
            const colors = statusBadgeColors[statusKey as keyof typeof statusBadgeColors];
            return <span style={{ color: colors.color, background: colors.background, border: `1px solid ${colors.border}`, display: "inline-flex", alignItems: "center", borderRadius: 999, padding: "4px 10px", fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" }}>{t(labels[statusKey])}</span>;
          })()}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          {lesson.schoolName && <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--muted, #667085)", fontSize: 12 }}>
            <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 99, background: lesson.schoolColor || "#64748B", flex: "0 0 auto" }} />
            {lesson.schoolName}
          </span>}
          <span>{formatDate(lesson.startsAt, language)} · {lesson.durationMinutes} хв</span>
        </div>
        <div className="schedule-help">{(() => {
          const progress = progressLessons.find(item => item.id === lesson.id);
          const number = progress?.studentCourseId
            ? progress.lessonNumber && progress.courseTotal ? `${progress.lessonNumber}/${progress.courseTotal}` : ""
            : progress?.oneOffNumber !== null && progress?.oneOffNumber !== undefined ? `+${progress.oneOffNumber}` : "";
          return `${number ? number + " · " : ""}${lesson.lessonTypeName}${lesson.notes ? ` · ${lesson.notes}` : ""}`;
        })()}</div>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
          <button className="button" type="button" onClick={() => setStudentCardId(lesson.studentId)} style={{ background: "#2563EB", borderColor: "#1D4ED8", color: "#FFFFFF", fontWeight: 700, boxShadow: "0 2px 6px rgba(37,99,235,.28)" }}>{t("Картка учня")}</button>
        </div>
        {editingId === lesson.id ? <div style={{ display: "grid", gap: 8 }}>
          <label>{t("Початок")}<input type="datetime-local" value={editStart} onChange={event => setEditStart(event.target.value)} required /></label>
          <label>{t("Тривалість, хв")}<input type="number" min="15" max="1440" step="15" value={editDuration} onChange={e => setEditDuration(e.target.value)} required /></label>
          <label>{t("Школа / філія")}
            <select required value={editSchoolId} onChange={event => setEditSchoolId(event.target.value)}>
              <option value="">{t("Оберіть школу або філію")}</option>
              {schools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}
            </select>
          </label>
          <p className="schedule-help" aria-live="polite">{t("Навчальні одиниці")}: <strong>{(Math.round((Number(editDuration || 0) / 60) * 10) / 10).toLocaleString(language === "en" ? "en-US" : "uk-UA", { maximumFractionDigits: 1 })}</strong> ({t("1 одиниця = 60 хв")}).</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="button" type="button" disabled={busy} onClick={() => void saveEdit(lesson)}>{t("Зберегти")}</button>
            <button className="button secondary" type="button" onClick={() => setEditingId("")}>{t("Скасувати")}</button>
          </div>
        </div> : <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {["scheduled", "completed"].includes(lesson.status) && (() => {
            const paid = payments.some(payment => payment.lessonId === lesson.id && payment.status === "paid");
            return <button className="button secondary" type="button" disabled={busy}
              onClick={() => void changePayment(lesson, !paid)}>
              {paid ? t("Позначити як не сплачено") : t("Сплачено")}
            </button>;
          })()}
          <button className="button secondary" type="button" disabled={busy || lesson.status === "cancelled"} onClick={() => beginEdit(lesson)}>{t("Перенести")}</button>
          {lesson.status === "scheduled" && <button className="button secondary" type="button" disabled={busy} onClick={() => void changeStatus(lesson, "completed")}>{t("Проведено")}</button>}
          {lesson.status === "scheduled" && <button className="button secondary" type="button" disabled={busy} onClick={() => void changeStatus(lesson, "no_show")}>{t("Не прийшов")}</button>}
          {lesson.status === "scheduled" && <button className="button secondary" type="button" disabled={busy} onClick={() => void deleteLesson(lesson)}>{t("Скасувати заняття")}</button>}
        </div>}
      </article>)}
    </div>}
    </div>

    {studentCardId && (() => {
      const student = students.find(item => item.id === studentCardId);
      const studentCourses = progressCourses.filter(course => course.studentId === studentCardId && course.status !== "cancelled");
      const studentLessons = progressLessons.filter(item => item.studentId === studentCardId).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
      const recent = studentLessons.slice(0, 5);
      const oneOff = studentLessons.filter(item => !item.studentCourseId && !["cancelled", "no_show"].includes(item.status));
      return <div className="student-progress-modal-backdrop" role="presentation" onClick={() => setStudentCardId("")} style={{ position: "fixed", inset: 0, zIndex: 99999, display: "grid", placeItems: "center", padding: 16, backdropFilter: "blur(2px)" }}>
        <section className="student-progress-modal" role="dialog" aria-modal="true" aria-label={t("Картка учня")} onClick={event => event.stopPropagation()} style={{ width: "min(760px, 100%)", maxHeight: "calc(100dvh - 32px)", overflowY: "auto", borderRadius: 16, padding: 20, display: "grid", gap: 14, boxShadow: "0 28px 90px rgba(0,0,0,.48)", isolation: "isolate" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div><h2 style={{ margin: 0 }}>{student?.fullName ?? t("Учень")}</h2><p className="schedule-help" style={{ margin: "4px 0 0" }}>{student?.phone ? `Телефон: ${student.phone}` : t("Контактні дані не вказані")}</p></div>
            <button className="button secondary" type="button" onClick={() => setStudentCardId("")}>{t("Закрити")}</button>
          </div>
          {studentCourses.map(course => {
            const courseLessons = studentLessons.filter(item => item.studentCourseId === course.id);
            return <div key={course.id} style={{ display: "grid", gap: 6, padding: 10, border: "1px solid var(--border, #ddd)", borderRadius: 10 }}>
              <strong>{course.name} · {course.completedLessons}/{course.totalLessons} {t("навчальних одиниць")}</strong>
              <div aria-label={`Прогрес курсу ${course.name}`} style={{ display: "flex", gap: 4 }}>
                {Array.from({length: course.totalLessons}, (_, index) => {
                  const occupying = courseLessons.map(item => {
                    const units = Math.round(item.durationMinutes / 60 * 10) / 10;
                    const end = item.courseProgressEnd ?? 0;
                    return {...item, unitStart: Math.round((end-units)*10)/10, unitEnd:end};
                  }).filter(item => item.courseProgressEnd !== null && item.unitEnd > index && item.unitStart < index+1).sort((a,b)=>a.unitEnd-b.unitEnd);
                  const item = occupying[occupying.length-1];
                  const fill = item ? Math.max(0,Math.min(1,item.unitEnd-index)) : 0;
                  const paid = index < course.paidLessons;
                  const color = item?.status === "completed" ? (paid ? "#16A36A" : "#B42318") : paid ? "#2563EB" : item ? "#D97706" : "var(--border, #dfe3eb)";
                  return <span key={index} title={`${t("Одиниця")} ${index+1}/${course.totalLessons}`} style={{flex:1,minWidth:6,height:13,borderRadius:7,background:"var(--border, #dfe3eb)",overflow:"hidden"}}><span style={{display:"block",width:`${fill*100}%`,height:"100%",background:color}} /></span>;
                })}
              </div>
              <span className="schedule-help">{t("Заплановано та проведено")}: {course.plannedLessons}/{course.totalLessons} · {t("Оплачено")}: {course.paidLessons}/{course.totalLessons}</span>
            </div>;
          })}
          {oneOff.length > 0 && <div style={{display:"grid",gap:6}}><strong>{t("Разові заняття")} · {oneOff.length}</strong><div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{oneOff.map(item => {const paid=payments.some(payment=>payment.lessonId===item.id&&payment.status==="paid");const color=item.status==="completed"?(paid?"#16A36A":"#B42318"):paid?"#2563EB":"#D97706";return <span key={item.id} title={`${item.lessonTypeName}${item.oneOffNumber ? ` · +${item.oneOffNumber}` : ""}: ${statusLabels[item.status]??item.status}`} style={{width:13,height:13,borderRadius:9,background:color}}/>;})}</div></div>}
          <div style={{display:"grid",gap:6}}><strong>{t("Останні заняття")}</strong>{recent.length ? recent.map(item=><div key={item.id} style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap",fontSize:13,borderTop:"1px solid var(--border, #ddd)",paddingTop:6}}><span>{formatDate(item.startsAt,language)} · {item.lessonTypeName} · {item.durationMinutes} хв</span><span className="schedule-help">{t(statusLabels[item.status]??item.status)}</span></div>) : <span className="schedule-help">{t("Занять ще немає")}</span>}</div>
        </section>
      </div>;
    })()}
  </section>;
}