"use client";

import { useEffect, useMemo, useRef, useState, type Dispatch } from "react";
import { demoCourses, demoInstructors, demoLessons, type DemoLesson, type DemoLessonStatus, type DemoStudent } from "@/demo/demo-data";
import { getDemoCalendarData, getDemoCourseProgress, getDemoDaySlots, isDemoTimeAvailable, type DemoCalendarLesson } from "@/demo/demo-data-adapter";
import type { DemoCalendarAction } from "@/demo/demo-calendar-reducer";
import styles from "./demo.module.css";

type View = "list" | "load";

const statusLabelsUk: Record<DemoCalendarLesson["status"], string> = {
  scheduled: "Заплановано",
  completed: "Проведено",
  cancelled: "Скасовано",
  no_show: "Не відбулося",
};

const statusColors: Record<DemoCalendarLesson["status"], string> = {
  scheduled: "#2563EB",
  completed: "#16A36A",
  cancelled: "#98A2B3",
  no_show: "#B42318",
};

function formatLessonDate(value: string, locale: "uk" | "en") {
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "uk-UA", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatCalendarDate(value: string, locale: "uk" | "en") {
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "uk-UA", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00`));
}

function getTodayDate() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

export function DemoCalendar({ lessons: sourceLessons, students, nextStudentId, dispatch, locale = "uk" }: { lessons: readonly DemoLesson[]; students: readonly DemoStudent[]; nextStudentId: number; dispatch: Dispatch<DemoCalendarAction>; locale?: "uk" | "en" }) {
  const statusLabels = locale === "en" ? { scheduled: "Scheduled", completed: "Completed", cancelled: "Cancelled", no_show: "No-show" } : statusLabelsUk;
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [view, setView] = useState<View>("list");
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [isEditingLesson, setIsEditingLesson] = useState(false);
  const [editDraft, setEditDraft] = useState<DemoLesson | null>(null);
  const [editError, setEditError] = useState("");
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [moveDate, setMoveDate] = useState("");
  const [moveStartTime, setMoveStartTime] = useState("");
  const [moveError, setMoveError] = useState("");
  const [instructorId, setInstructorId] = useState(demoInstructors[0]?.id ?? "");
  const [studentId, setStudentId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [date, setDate] = useState(getTodayDate);
  const [startTime, setStartTime] = useState("09:00");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [trainingUnits, setTrainingUnits] = useState("1");
  const [hourlyRate, setHourlyRate] = useState("500");
  const [lessonTypeName, setLessonTypeName] = useState(demoLessons[0]?.lessonTypeName ?? "Практичне заняття");
  const [notes, setNotes] = useState("");
  const [createError, setCreateError] = useState("");
  const [isAddingStudent, setIsAddingStudent] = useState(false);
  const [newStudentName, setNewStudentName] = useState("");
  const [newStudentPhone, setNewStudentPhone] = useState("");
  const [newStudentError, setNewStudentError] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const moveDialogRef = useRef<HTMLDialogElement>(null);
  const { lessons, courses } = useMemo(() => getDemoCalendarData(month, sourceLessons, students), [month, sourceLessons, students]);
  const monthLabel = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "uk-UA", { month: "long", year: "numeric" }).format(month);
  const coursesById = useMemo(() => new Map(courses.map(course => [course.id, course])), [courses]);
  const offset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const lessonsByDay = useMemo(() => {
    const grouped = new Map<number, DemoCalendarLesson[]>();
    for (const lesson of lessons) {
      const day = Number(lesson.date.slice(-2));
      grouped.set(day, [...(grouped.get(day) ?? []), lesson]);
    }
    return grouped;
  }, [lessons]);
  const selectedLesson = useMemo(() => {
    const current = sourceLessons.find(lesson => lesson.id === selectedLessonId);
    if (!current) return null;
    const selectedMonth = new Date(`${current.date}T12:00:00`);
    return getDemoCalendarData(selectedMonth, sourceLessons, students).lessons.find(lesson => lesson.id === current.id) ?? null;
  }, [selectedLessonId, sourceLessons, students]);
  const selectedCourse = selectedLesson?.courseId ? coursesById.get(selectedLesson.courseId) ?? null : null;

  useEffect(() => {
    if (selectedLesson && !dialogRef.current?.open) dialogRef.current?.showModal();
  }, [selectedLesson]);

  useEffect(() => {
    if (moveDialogOpen && !moveDialogRef.current?.open) moveDialogRef.current?.showModal();
  }, [moveDialogOpen]);

  const availableCourses = demoCourses.filter(course => course.studentId === studentId);
  const formCourse = availableCourses.find(course => course.id === courseId) ?? null;
  const selectedCourseProgress = formCourse ? getDemoCourseProgress(formCourse, sourceLessons) : null;
  const editCourses = editDraft ? demoCourses.filter(course => course.studentId === editDraft.studentId) : [];
  const editCourse = editCourses.find(course => course.id === editDraft?.courseId) ?? null;
  const editCourseProgress = editCourse ? getDemoCourseProgress(editCourse, sourceLessons) : null;
  const canChangeEnrollment = selectedLesson?.status === "scheduled";
  const canChangeDateTime = selectedLesson?.status === "scheduled" || selectedLesson?.status === "completed";
  const editChangesEnrollment = !!selectedLesson && !!editDraft && (editDraft.studentId !== selectedLesson.studentId || editDraft.courseId !== selectedLesson.courseId);
  const editCourseIsFull = !!editCourseProgress && editCourseProgress.remainingLessons === 0 && editChangesEnrollment;
  const selectedDuration = Number(durationMinutes);
  const daySlots = useMemo(() => getDemoDaySlots(date, instructorId, selectedDuration, sourceLessons), [date, instructorId, selectedDuration, sourceLessons]);
  const createTimeAvailable = !!instructorId && isDemoTimeAvailable(date, instructorId, startTime, selectedDuration, sourceLessons);

  function shiftMonth(amount: number) {
    setSelectedLessonId(null);
    setMonth(current => new Date(current.getFullYear(), current.getMonth() + amount, 1));
  }

  function openLesson(lessonId: string) {
    setSelectedLessonId(lessonId);
  }

  function closeLessonDialog() {
    if (dialogRef.current?.open) dialogRef.current.close();
    setSelectedLessonId(null);
    setIsEditingLesson(false);
    setEditDraft(null);
    setEditError("");
  }

  function beginEditingLesson() {
    if (!selectedLesson) return;
    setEditDraft({
      id: selectedLesson.id,
      studentId: selectedLesson.studentId,
      courseId: selectedLesson.courseId,
      date: selectedLesson.date,
      startTime: selectedLesson.startTime,
      durationMinutes: selectedLesson.durationMinutes,
      lessonTypeName: selectedLesson.lessonTypeName,
      status: selectedLesson.status,
      notes: selectedLesson.notes,
      courseLessonNumber: selectedLesson.courseLessonNumber,
    });
    setEditError("");
    setIsEditingLesson(true);
  }

  function cancelEditingLesson() {
    setIsEditingLesson(false);
    setEditDraft(null);
    setEditError("");
  }

  function saveLessonEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedLesson || !editDraft) return;
    if (canChangeEnrollment && (editCourses.length > 0 && !editCourse)) {
      setEditError("Виберіть курс, який належить цьому учню.");
      return;
    }
    if (editCourseIsFull) {
      setEditError(`У курсі «${editCourse?.name}» немає вільних номерів (${editCourseProgress?.occupiedLessons}/${editCourse?.totalLessons}).`);
      return;
    }
    if (selectedLesson.instructorId && !isDemoTimeAvailable(editDraft.date, selectedLesson.instructorId, editDraft.startTime, editDraft.durationMinutes, sourceLessons, selectedLesson.id)) {
      setEditError("Цей інтервал зайнятий, є перерва або він виходить за межі робочого дня.");
      return;
    }

    dispatch({
      type: "UPDATE_LESSON",
      lessonId: selectedLesson.id,
      changes: {
        studentId: editDraft.studentId,
        courseId: editDraft.courseId,
        date: editDraft.date,
        startTime: editDraft.startTime,
        durationMinutes: editDraft.durationMinutes,
        lessonTypeName: editDraft.lessonTypeName,
        notes: editDraft.notes?.trim() || null,
      },
    });
    const [year, monthNumber] = editDraft.date.split("-").map(Number);
    setMonth(new Date(year, monthNumber - 1, 1));
    cancelEditingLesson();
  }

  function changeLessonStatus(status: Exclude<DemoLessonStatus, "scheduled">) {
    if (!selectedLesson || selectedLesson.status !== "scheduled") return;
    if (status === "cancelled" && !window.confirm("Скасувати це заняття? Вільний номер курсу буде звільнено.")) return;
    if (status === "no_show" && !window.confirm("Підтвердити, що учень не з’явився? Номер заняття залишиться зайнятим.")) return;
    dispatch({ type: "SET_LESSON_STATUS", lessonId: selectedLesson.id, status });
  }

  function openMoveDialog() {
    if (!selectedLesson || selectedLesson.status !== "scheduled") return;
    setMoveDate(selectedLesson.date);
    setMoveStartTime(selectedLesson.startTime);
    setMoveError("");
    setMoveDialogOpen(true);
  }

  function closeMoveDialog() {
    if (moveDialogRef.current?.open) moveDialogRef.current.close();
    setMoveDialogOpen(false);
  }

  function moveLesson(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedLesson || selectedLesson.status !== "scheduled" || !moveDate || !moveStartTime) return;
    if (selectedLesson.instructorId && !isDemoTimeAvailable(moveDate, selectedLesson.instructorId, moveStartTime, selectedLesson.durationMinutes, sourceLessons, selectedLesson.id)) {
      setMoveError("Вибраний інтервал зайнятий або недоступний для цієї тривалості.");
      return;
    }
    dispatch({ type: "MOVE_LESSON", lessonId: selectedLesson.id, date: moveDate, startTime: moveStartTime });
    const [year, monthNumber] = moveDate.split("-").map(Number);
    setMonth(new Date(year, monthNumber - 1, 1));
    closeMoveDialog();
  }

  function createLesson(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!studentId) {
      setCreateError("Виберіть учня.");
      return;
    }
    if (!instructorId) {
      setCreateError("Виберіть інструктора.");
      return;
    }
    if (selectedCourseProgress && selectedCourseProgress.remainingLessons === 0) {
      setCreateError(`У курсі «${formCourse?.name}» вільних номерів не залишилося (${selectedCourseProgress.occupiedLessons}/${formCourse?.totalLessons}).`);
      return;
    }
    if (!createTimeAvailable) {
      setCreateError("Цей час зайнятий, перерва або заняття не поміщається до кінця робочого дня.");
      return;
    }

    dispatch({
      type: "CREATE_LESSON",
      lesson: {
        instructorId,
        studentId,
        courseId: formCourse?.id ?? null,
        date,
        startTime,
        durationMinutes: selectedDuration,
        trainingUnits: Number(trainingUnits),
        hourlyRate: Number(hourlyRate),
        lessonTypeName,
        status: "scheduled",
        notes: notes.trim() || null,
      },
    });
    const [year, monthNumber] = date.split("-").map(Number);
    setMonth(new Date(year, monthNumber - 1, 1));
    setStudentId("");
    setCourseId("");
    setStartTime("09:00");
    setDurationMinutes("60");
    setTrainingUnits("1");
    setHourlyRate("500");
    setLessonTypeName(demoLessons[0]?.lessonTypeName ?? "Практичне заняття");
    setNotes("");
    setCreateError("");
    setIsAddingStudent(false);
    setNewStudentName("");
    setNewStudentPhone("");
    setNewStudentError("");
  }

  function addStudent() {
    if (!newStudentName.trim() || !newStudentPhone.trim()) {
      setNewStudentError("Вкажіть ім’я та телефон учня.");
      return;
    }
    const id = `demo-student-added-${String(nextStudentId).padStart(2, "0")}`;
    dispatch({ type: "CREATE_STUDENT", student: { fullName: newStudentName, phone: newStudentPhone } });
    setStudentId(id);
    setCourseId("");
    setNewStudentName("");
    setNewStudentPhone("");
    setNewStudentError("");
    setIsAddingStudent(false);
    setCreateError("");
  }

  function selectDate(value: string) {
    if (!value) return;
    setDate(value);
    const [year, monthNumber] = value.split("-").map(Number);
    setMonth(new Date(year, monthNumber - 1, 1));
  }

  function selectToday() {
    selectDate(getTodayDate());
  }

  return (
    <main className={styles.calendarPage}>
      <section className={styles.calendarContent}>
        <header className="workspace-screen-heading">
          <div><span className="workspace-eyebrow">{locale === "en" ? "DEMO MODE" : "ДЕМО РЕЖИМ"}</span><h1>{locale === "en" ? "Lesson calendar" : "Календар занять"}</h1><p>{locale === "en" ? "Sample motorcycle school schedule using fictional data." : "Приклад розкладу мотошколи на вигаданих тестових даних."}</p></div>
          <span className="workspace-role-pill">{locale === "en" ? "Read-only demo" : "Лише перегляд"}</span>
        </header>

        <div className={styles.lessonsWorkspaceGrid}>
          <section className={styles.lessonCreateCard} aria-labelledby="demo-create-lesson-title">
            <header className={styles.lessonCreateHeading}><span className={styles.dialogEyebrow}>{locale === "en" ? "LOCAL DEMO VERSION" : "ЛОКАЛЬНА ДЕМОВЕРСІЯ"}</span><h2 id="demo-create-lesson-title">{locale === "en" ? "Add lesson" : "Додати заняття"}</h2></header>
            <form className={styles.lessonCreateForm} onSubmit={createLesson}>
              <label className={styles.formWide}><span>{locale === "en" ? "Instructor" : "Інструктор"}</span><select required value={instructorId} onChange={event => { setInstructorId(event.target.value); setCreateError(""); }}>
                {demoInstructors.map(instructor => <option value={instructor.id} key={instructor.id}>{instructor.fullName}</option>)}
              </select></label>
              <div className={`${styles.formWide} ${styles.studentSelectField}`}>
                <label><span>{locale === "en" ? "Student" : "Учень"}</span><select required value={studentId} onChange={event => {
                  const nextStudentId = event.target.value;
                  const nextCourses = demoCourses.filter(course => course.studentId === nextStudentId);
                  setStudentId(nextStudentId);
                  setCourseId(nextCourses.length === 1 ? nextCourses[0].id : "");
                  setCreateError("");
                }}>
                  <option value="">{locale === "en" ? "Select a student" : "Виберіть учня"}</option>
                  {students.map(student => <option value={student.id} key={student.id}>{student.fullName}</option>)}
                </select></label>
                <button type="button" className="button secondary" onClick={() => { setIsAddingStudent(open => !open); setNewStudentError(""); }}>{locale === "en" ? "+ Student" : "+ Учень"}</button>
              </div>
              {isAddingStudent && <div className={`${styles.inlineStudentForm} ${styles.formWide}`}>
                <label><span>{locale === "en" ? "Full name" : "Ім’я та прізвище"}</span><input required value={newStudentName} onChange={event => setNewStudentName(event.target.value)} /></label>
                <label><span>{locale === "en" ? "Phone" : "Телефон"}</span><input required type="tel" value={newStudentPhone} onChange={event => setNewStudentPhone(event.target.value)} /></label>
                {newStudentError && <p className={styles.formError} role="alert">{newStudentError}</p>}
                <div><button type="button" className="button secondary" onClick={() => setIsAddingStudent(false)}>{locale === "en" ? "Cancel" : "Скасувати"}</button><button type="button" className="button" onClick={addStudent}>{locale === "en" ? "Add student" : "Додати учня"}</button></div>
              </div>}
              <label className={styles.formWide}><span>{locale === "en" ? "Training course" : "Навчальна програма"}</span><select disabled={!studentId} value={courseId} onChange={event => { setCourseId(event.target.value); setCreateError(""); }}>
                <option value="">{studentId ? "Разове заняття · без курсу" : "Спочатку виберіть учня"}</option>
                {availableCourses.map(course => <option value={course.id} key={course.id}>{course.name}</option>)}
              </select>
                {selectedCourseProgress && <small className={selectedCourseProgress.remainingLessons === 0 ? styles.formError : ""}>{selectedCourseProgress.remainingLessons === 0 ? `У курсі немає вільних номерів (${selectedCourseProgress.occupiedLessons}/${formCourse?.totalLessons}).` : `Вільно номерів: ${selectedCourseProgress.remainingLessons} з ${formCourse?.totalLessons}.`}</small>}
              </label>
              <label><span>{locale === "en" ? "Date" : "Дата"}</span><input required type="date" value={date} onChange={event => { selectDate(event.target.value); setCreateError(""); }} /></label>
              <div className={styles.timeFields}>
                <label><span>{locale === "en" ? "Hour" : "Година"}</span><select value={startTime.slice(0, 2)} onChange={event => { setStartTime(`${event.target.value}:${startTime.slice(3)}`); setCreateError(""); }}>{Array.from({ length: 10 }, (_, index) => String(index + 9).padStart(2, "0")).map(hour => <option key={hour} value={hour}>{hour}</option>)}</select></label>
                <label><span>{locale === "en" ? "Minutes" : "Хвилини"}</span><select value={startTime.slice(3)} onChange={event => { setStartTime(`${startTime.slice(0, 2)}:${event.target.value}`); setCreateError(""); }}>{["00", "15", "30", "45"].map(minute => <option key={minute}>{minute}</option>)}</select></label>
              </div>
              <label><span>{locale === "en" ? "Duration" : "Тривалість"}</span><select required value={durationMinutes} onChange={event => { setDurationMinutes(event.target.value); setCreateError(""); }}>{[30, 60, 90, 120, 150, 180].map(minutes => <option key={minutes} value={minutes}>{minutes} хв</option>)}</select></label>
              <label><span>{locale === "en" ? "Training units" : "Навчальні одиниці"}</span><input required type="number" min="0.5" step="0.5" value={trainingUnits} onChange={event => setTrainingUnits(event.target.value)} /></label>
              <label><span>{locale === "en" ? "Rate per 60 min" : "Вартість за 60 хв"}</span><input required type="number" min="0" step="50" value={hourlyRate} onChange={event => setHourlyRate(event.target.value)} /></label>
              <label className={styles.formWide}><span>{locale === "en" ? "Lesson type" : "Тип заняття"}</span><select required value={lessonTypeName} onChange={event => setLessonTypeName(event.target.value)}>{Array.from(new Set(demoLessons.map(lesson => lesson.lessonTypeName))).map(type => <option key={type}>{type}</option>)}</select></label>
              <label className={styles.formWide}><span>{locale === "en" ? "Note" : "Примітка"}</span><textarea rows={2} value={notes} onChange={event => setNotes(event.target.value)} /></label>
              {!createTimeAvailable && <p className={`${styles.formError} ${styles.formWide}`} role="status">{locale === "en" ? "Time unavailable: check the daily schedule and lesson duration." : "Час недоступний: перевірте графік дня та тривалість."}</p>}
              {createError && <p className={`${styles.formError} ${styles.formWide}`} role="alert">{createError}</p>}
              <button type="submit" className={`button ${styles.formWide}`} disabled={!studentId || !createTimeAvailable || (!!selectedCourseProgress && selectedCourseProgress.remainingLessons === 0)}>{locale === "en" ? "Add lesson" : "Додати заняття"}</button>
            </form>
          </section>

          <section className={styles.dayScheduleCard} aria-labelledby="demo-day-schedule-title">
            <header className={styles.dayScheduleHeader}><div><span className={styles.dialogEyebrow}>{locale === "en" ? "DAILY SCHEDULE" : "ДЕННИЙ ГРАФІК"}</span><h2 id="demo-day-schedule-title">{locale === "en" ? "Daily schedule" : "Графік дня"}</h2><p>{formatCalendarDate(date, locale)}</p></div><button type="button" className="button secondary" onClick={selectToday}>{locale === "en" ? "Today" : "Сьогодні"}</button></header>
            <p className={styles.dayScheduleInstructor}>{demoInstructors.find(instructor => instructor.id === instructorId)?.fullName}</p>
            <ol className={styles.daySlots} aria-label="Погодинні слоти з 09:00 до 19:00">
              {daySlots.map(slot => <li key={slot.startTime}>
                <time>{slot.startTime}–{slot.endTime}</time>
                <button type="button" disabled={!slot.selectable} className={`${styles.daySlot} ${styles[`slot_${slot.status}`]}`} onClick={() => { setStartTime(slot.startTime); setCreateError(""); }} aria-label={`${slot.startTime}, ${slot.status === "free" ? "вільно" : slot.status === "busy" ? "зайнято" : "перерва"}${slot.selectable ? ", вибрати час" : ", не підходить для вибраної тривалості"}`}>
                  <span>{slot.status === "free" ? "Вільно" : slot.status === "busy" ? "Зайнято" : "Перерва"}</span>{!slot.selectable && slot.status === "free" && <small>{locale === "en" ? "Does not fit" : "Не вміщується"}</small>}
                </button>
              </li>)}
            </ol>
            <p className={styles.outsideSchedule}><span aria-hidden="true" />{locale === "en" ? "Outside working hours: before 9:00 and after 19:00" : "Поза графіком: до 09:00 та після 19:00"}</p>
            <div className={styles.dayScheduleLegend} aria-label="Умовні позначення">
              <span className={styles.slot_free}>{locale === "en" ? "Available" : "Вільно"}</span><span className={styles.slot_busy}>{locale === "en" ? "Booked" : "Зайнято"}</span><span className={styles.slot_break}>{locale === "en" ? "Break" : "Перерва"}</span><span className={styles.slot_off}>{locale === "en" ? "Outside working hours" : "Поза графіком"}</span>
            </div>
          </section>
        </div>

        <section className={styles.calendarPanel} aria-label="Календар занять">
          <div className="month-toolbar lessons-month-toolbar">
            <button type="button" className="month-nav" aria-label="Попередній місяць" onClick={() => shiftMonth(-1)}>‹</button>
            <strong aria-live="polite">{monthLabel}</strong>
            <button type="button" className="month-nav" aria-label="Наступний місяць" onClick={() => shiftMonth(1)}>›</button>
          </div>
          <div className="lessons-view-tabs" role="tablist" aria-label="Вигляд календаря">
            <button type="button" role="tab" aria-selected={view === "list"} className={view === "list" ? "button" : "button secondary"} onClick={() => setView("list")}>{locale === "en" ? "Lesson list" : "Список занять"}</button>
            <button type="button" role="tab" aria-selected={view === "load"} className={view === "load" ? "button" : "button secondary"} onClick={() => setView("load")}>{locale === "en" ? "Monthly workload" : "Завантаження місяця"}</button>
          </div>
          {view === "list" ? lessons.length ? <div className={styles.lessonList}>
            {lessons.map(lesson => <article role="button" tabIndex={0} className={`${styles.lessonCard} ${styles.dataCard}`} key={lesson.id} onClick={() => openLesson(lesson.id)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openLesson(lesson.id); } }} aria-label={`${lesson.studentName}, ${formatLessonDate(lesson.startsAt, locale)}, ${statusLabels[lesson.status]}`}>
              <div className={styles.lessonCardHeading}><strong>{lesson.studentName}</strong><span style={{ color: statusColors[lesson.status] }}>{statusLabels[lesson.status]}</span></div>
              <span>{formatLessonDate(lesson.startsAt, locale)} · {lesson.durationMinutes} хв</span>
              <span>{lesson.courseName ? `${lesson.courseName} · ${lesson.courseProgress?.completedLessons}/${coursesById.get(lesson.courseId ?? "")?.totalLessons} проведено${lesson.courseLessonNumber ? ` · заняття №${lesson.courseLessonNumber}` : ""} · ` : ""}{lesson.lessonTypeName}{lesson.notes ? ` · ${lesson.notes}` : ""}</span>
            </article>)}
          </div> : <p className="schedule-help">{locale === "en" ? "No lessons scheduled for this month." : "На цей місяць занять немає."}</p> : <div className={styles.monthLoad}>
            <div className={styles.monthGrid}>
              {(locale === "en" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"]).map(day => <strong key={day}>{day}</strong>)}
              {Array.from({ length: offset }, (_, index) => <span key={`empty-${index}`} aria-hidden="true" />)}
              {Array.from({ length: daysInMonth }, (_, index) => {
                const day = index + 1;
                const dayLessons = lessonsByDay.get(day) ?? [];
                const activeMinutes = dayLessons.filter(lesson => lesson.status !== "cancelled").reduce((sum, lesson) => sum + lesson.durationMinutes, 0);
                return <div key={day} className={styles.monthDay}><strong>{day}</strong>{dayLessons.length > 0 && <div aria-label={`${dayLessons.length} занять`} className={styles.monthMarkers}>{dayLessons.map(lesson => <button type="button" key={lesson.id} className={styles.lessonMarker} aria-label={`${lesson.studentName}, ${lesson.startTime}, ${statusLabels[lesson.status]}`} title={`${lesson.studentName}: ${statusLabels[lesson.status]}`} onClick={() => openLesson(lesson.id)} style={{ flex: 1, minWidth: 8, background: statusColors[lesson.status] }} />)}</div>}{dayLessons.length > 0 && <span>{dayLessons.length} зан. · {Math.round(activeMinutes / 60 * 10) / 10} год</span>}</div>;
              })}
            </div>
            <div className={styles.courseSummary} aria-label="Курси у демонстраційних даних">{courses.map(course => <span key={course.id}>{course.name}: {course.completedLessons}/{course.totalLessons}</span>)}</div>
            <div className={styles.statusLegend}>{(["scheduled", "completed", "cancelled", "no_show"] as const).map(status => <span key={status}><i style={{ background: statusColors[status] }} />{statusLabels[status]}</span>)}</div>
          </div>}
          <p className={styles.localDataNote}>{locale === "en" ? "This demo uses local sample data. Changes are not saved." : "Демо працює на локальних тестових даних. Зміни не зберігаються."}</p>
        </section>
      </section>
      {selectedLesson && <dialog
        ref={dialogRef}
        className={styles.lessonDialog}
        aria-labelledby="demo-lesson-dialog-title"
        onClick={event => { if (event.target === event.currentTarget) closeLessonDialog(); }}
        onClose={() => { setSelectedLessonId(null); setIsEditingLesson(false); setEditDraft(null); setEditError(""); }}
      >
        <header className={styles.lessonDialogHeader}>
          <div><span className={styles.dialogEyebrow}>{locale === "en" ? "DEMO MODE · LESSON DETAILS" : "ДЕМО РЕЖИМ · ДЕТАЛІ ЗАНЯТТЯ"}</span><h2 id="demo-lesson-dialog-title">{isEditingLesson ? "Редагувати заняття" : "Заняття"}</h2></div>
          <button type="button" className={styles.dialogIconButton} aria-label="Закрити діалог" onClick={closeLessonDialog}>×</button>
        </header>
        {isEditingLesson && editDraft ? <form className={styles.createForm} onSubmit={saveLessonEdit}>
          <label><span>{locale === "en" ? "Student" : "Учень"}</span>{canChangeEnrollment ? <select required value={editDraft.studentId} onChange={event => {
            const nextStudentId = event.target.value;
            const nextCourses = demoCourses.filter(course => course.studentId === nextStudentId);
            setEditDraft(current => current ? { ...current, studentId: nextStudentId, courseId: nextCourses.length === 1 ? nextCourses[0].id : null } : current);
            setEditError("");
          }}>
            {students.map(student => <option value={student.id} key={student.id}>{student.fullName}</option>)}
          </select> : <output className={styles.readOnlyField}>{selectedLesson.studentName}</output>}</label>
          <label><span>Курс</span>{canChangeEnrollment ? <select required={editCourses.length > 0} disabled={editCourses.length <= 1} value={editDraft.courseId ?? ""} onChange={event => {
            setEditDraft(current => current ? { ...current, courseId: event.target.value || null } : current);
            setEditError("");
          }}>
            {editCourses.length === 0 ? <option value="">{locale === "en" ? "Standalone lesson · no course" : "Окреме заняття без курсу"}</option> : editCourses.length > 1 ? <option value="">{locale === "en" ? "Select a course" : "Виберіть курс"}</option> : null}
            {editCourses.map(course => <option value={course.id} key={course.id}>{course.name}</option>)}
          </select> : <output className={styles.readOnlyField}>{selectedCourse?.name ?? "Без курсу"}</output>}
            {editCourseProgress && <small className={editCourseIsFull ? styles.formError : ""}>
              {editCourseIsFull
                ? `У курсі немає вільних номерів (${editCourseProgress.occupiedLessons}/${editCourse?.totalLessons}).`
                : `Вільно номерів: ${editCourseProgress.remainingLessons} з ${editCourse?.totalLessons}.`}
            </small>}
          </label>
          <label><span>{locale === "en" ? "Date" : "Дата"}</span><input required type="date" disabled={!canChangeDateTime} value={editDraft.date} onChange={event => setEditDraft(current => current ? { ...current, date: event.target.value } : current)} /></label>
          <label><span>{locale === "en" ? "Time" : "Час"}</span><input required type="time" disabled={!canChangeDateTime} value={editDraft.startTime} onChange={event => setEditDraft(current => current ? { ...current, startTime: event.target.value } : current)} /></label>
          <label><span>{locale === "en" ? "Duration" : "Тривалість"}</span><select required value={String(editDraft.durationMinutes)} onChange={event => setEditDraft(current => current ? { ...current, durationMinutes: Number(event.target.value) } : current)}>
            {[30, 60, 90, 120, 150, 180].map(minutes => <option key={minutes} value={minutes}>{minutes} хв</option>)}
          </select></label>
          <label><span>{locale === "en" ? "Lesson type" : "Тип заняття"}</span><select required value={editDraft.lessonTypeName} onChange={event => setEditDraft(current => current ? { ...current, lessonTypeName: event.target.value } : current)}>
            {Array.from(new Set(demoLessons.map(lesson => lesson.lessonTypeName))).map(type => <option key={type}>{type}</option>)}
          </select></label>
          <label className={styles.formWide}><span>{locale === "en" ? "Note" : "Примітка"}</span><textarea rows={3} value={editDraft.notes ?? ""} onChange={event => setEditDraft(current => current ? { ...current, notes: event.target.value || null } : current)} /></label>
          <div className={`${styles.dataMeta} ${styles.formWide}`}><strong>{locale === "en" ? "Lesson number" : "Номер заняття"}</strong><span>{selectedCourse ? (selectedLesson.courseLessonNumber ? `${selectedLesson.courseLessonNumber}/${selectedCourse.totalLessons}` : "Не нумерується") : "—"}</span></div>
          {editError && <p className={`${styles.formError} ${styles.formWide}`} role="alert">{editError}</p>}
          <footer className={`${styles.lessonDialogFooter} ${styles.formWide}`}>
            <button type="button" className="button secondary" onClick={cancelEditingLesson}>{locale === "en" ? "Cancel" : "Скасувати"}</button>
            <button type="submit" className="button" disabled={editCourseIsFull}>{locale === "en" ? "Save changes" : "Зберегти зміни"}</button>
          </footer>
        </form> : <>
          <dl className={styles.lessonDetails}>
            <div><dt>{locale === "en" ? "Student" : "Учень"}</dt><dd>{selectedLesson.studentName}</dd></div>
            <div><dt>{locale === "en" ? "Instructor" : "Інструктор"}</dt><dd>{selectedLesson.instructorName ?? "Не призначено"}</dd></div>
            <div><dt>{locale === "en" ? "Date" : "Дата"}</dt><dd>{formatCalendarDate(selectedLesson.date, locale)}</dd></div>
            <div><dt>{locale === "en" ? "Time" : "Час"}</dt><dd>{selectedLesson.startTime}</dd></div>
            <div><dt>{locale === "en" ? "Duration" : "Тривалість"}</dt><dd>{selectedLesson.durationMinutes} хв</dd></div>
            <div><dt>{locale === "en" ? "Training units" : "Навчальні одиниці"}</dt><dd>{selectedLesson.trainingUnits ?? "Не вказано"}</dd></div>
            <div><dt>{locale === "en" ? "Rate per 60 min" : "Вартість за 60 хв"}</dt><dd>{selectedLesson.hourlyRate === null || selectedLesson.hourlyRate === undefined ? "Не вказано" : `${selectedLesson.hourlyRate} грн`}</dd></div>
            <div><dt>Курс</dt><dd>{selectedCourse?.name ?? "Без курсу"}</dd></div>
            <div><dt>{locale === "en" ? "Lesson number" : "Номер заняття"}</dt><dd>{selectedCourse ? (selectedLesson.courseLessonNumber ? `${selectedLesson.courseLessonNumber}/${selectedCourse.totalLessons}` : "Не нумерується") : "—"}</dd></div>
            <div><dt>{locale === "en" ? "Type" : "Тип"}</dt><dd>{selectedLesson.lessonTypeName}</dd></div>
            <div><dt>{locale === "en" ? "Status" : "Статус"}</dt><dd><span className={styles.dialogStatus} style={{ color: statusColors[selectedLesson.status] }}>{statusLabels[selectedLesson.status]}</span></dd></div>
            {selectedLesson.notes && <div className={styles.dialogNote}><dt>{locale === "en" ? "Note" : "Примітка"}</dt><dd>{selectedLesson.notes}</dd></div>}
          </dl>
          {selectedLesson.status === "scheduled" && <div className={styles.lessonStatusActions}>
            <button type="button" className="button secondary" onClick={openMoveDialog}>{locale === "en" ? "Reschedule" : "Перенести"}</button>
            <button type="button" className="button" onClick={() => changeLessonStatus("completed")}>{locale === "en" ? "Mark as completed" : "Позначити проведеним"}</button>
            <button type="button" className="button secondary" onClick={() => changeLessonStatus("cancelled")}>{locale === "en" ? "Cancel lesson" : "Скасувати заняття"}</button>
            <button type="button" className="button secondary" onClick={() => changeLessonStatus("no_show")}>{locale === "en" ? "Student did not attend" : "Учень не з’явився"}</button>
          </div>}
          <footer className={styles.lessonDialogFooter}>
            <button type="button" className="button secondary" onClick={closeLessonDialog}>{locale === "en" ? "Close" : "Закрити"}</button>
            <button type="button" className="button" onClick={beginEditingLesson}>{locale === "en" ? "Edit" : "Редагувати"}</button>
          </footer>
        </>}
      </dialog>}
      {moveDialogOpen && selectedLesson && <dialog
        ref={moveDialogRef}
        className={`${styles.lessonDialog} ${styles.moveDialog}`}
        aria-labelledby="demo-move-dialog-title"
        onClick={event => { if (event.target === event.currentTarget) closeMoveDialog(); }}
        onClose={() => setMoveDialogOpen(false)}
      >
        <header className={styles.lessonDialogHeader}>
          <div><span className={styles.dialogEyebrow}>{locale === "en" ? "DEMO MODE · LOCAL DATA" : "ДЕМО РЕЖИМ · ЛОКАЛЬНІ ДАНІ"}</span><h2 id="demo-move-dialog-title">{locale === "en" ? "Reschedule lesson" : "Перенести заняття"}</h2></div>
          <button type="button" className={styles.dialogIconButton} aria-label="Закрити діалог перенесення" onClick={closeMoveDialog}>×</button>
        </header>
        <form className={styles.moveForm} onSubmit={moveLesson}>
          <label><span>{locale === "en" ? "New date" : "Нова дата"}</span><input required type="date" value={moveDate} onChange={event => setMoveDate(event.target.value)} /></label>
          <label><span>{locale === "en" ? "New time" : "Новий час"}</span><input required type="time" value={moveStartTime} onChange={event => setMoveStartTime(event.target.value)} /></label>
          {moveError && <p className={styles.formError} role="alert">{moveError}</p>}
          <footer className={styles.lessonDialogFooter}>
            <button type="button" className="button secondary" onClick={closeMoveDialog}>{locale === "en" ? "Cancel" : "Скасувати"}</button>
            <button type="submit" className="button">{locale === "en" ? "Confirm" : "Підтвердити"}</button>
          </footer>
        </form>
      </dialog>}
    </main>
  );
}
