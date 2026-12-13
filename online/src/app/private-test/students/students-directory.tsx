"use client";

import { useEffect, useMemo, useState } from "react";
import { StudentContactFields } from "../schedule/student-contact-fields";
import { usePreferences } from "../../preferences-provider";

type Student = { id: string; fullName: string; phone: string | null; email: string | null; telegram: string | null; latestSchoolName: string | null; latestSchoolColor: string | null };
type ProgressCourse = { id: string; studentId: string; name: string; totalLessons: number; completedLessons: number; plannedLessons: number; paidLessons: number; status: string; isClosed: boolean };
type ProgressLesson = { id: string; studentId: string; studentCourseId: string | null; lessonTypeName: string; lessonNumber: number | null; durationMinutes: number; courseProgressEnd: number | null; courseTotal: number | null; status: string; startsAt: string };
type ProgressPayment = { lessonId: string | null; studentCourseId: string | null; status: string };
type CourseTemplate = { id: string; name: string; totalLessons: number; priceAmount: string | null; currency: string; isActive: boolean };
type InstructorOption = { id: string; name: string };

export function StudentsDirectory() {
  const { t, language } = usePreferences();
  const [students, setStudents] = useState<Student[]>([]);
  const [courses, setCourses] = useState<ProgressCourse[]>([]);
  const [progressLessons, setProgressLessons] = useState<ProgressLesson[]>([]);
  const [progressPayments, setProgressPayments] = useState<ProgressPayment[]>([]);
  const [courseTemplates, setCourseTemplates] = useState<CourseTemplate[]>([]);
  const [instructors, setInstructors] = useState<InstructorOption[]>([]);
  const [enrollingStudentId, setEnrollingStudentId] = useState("");
  const [enrollTemplateId, setEnrollTemplateId] = useState("");
  const [enrollInstructorId, setEnrollInstructorId] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingStudent, setAddingStudent] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [telegram, setTelegram] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadStudents() {
    setLoading(true); setError("");
    try {
      const [response, progressResponse, catalogResponse, membersResponse] = await Promise.all([
        fetch("/api/private/students", { cache: "no-store" }),
        fetch("/api/private/student-progress", { cache: "no-store" }),
        fetch("/api/private/learning-catalog", { cache: "no-store" }),
        fetch("/api/organizations/members", { cache: "no-store" }),
      ]);
      const [data, progressData, catalogData, membersData] = await Promise.all([
        response.json(), progressResponse.json(), catalogResponse.json(), membersResponse.json(),
      ]);
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося завантажити учнів."));
      if (!progressResponse.ok) throw new Error(progressData.error ?? t("Не вдалося завантажити прогрес учнів."));
      if (!catalogResponse.ok) throw new Error(catalogData.error ?? t("Не вдалося завантажити каталог курсів."));
      if (!membersResponse.ok) throw new Error(membersData.error ?? t("Не вдалося завантажити інструкторів."));
      setStudents(data.students ?? []);
      setCourses(progressData.courses ?? []);
      setProgressLessons(progressData.lessons ?? []);
      setProgressPayments(progressData.payments ?? []);
      setCourseTemplates((catalogData.courseTemplates ?? []).filter((item: CourseTemplate) => item.isActive));
      const activeInstructors = (membersData.members ?? [])
        .filter((member: { status?: string; instructorId?: string | null; instructorIsActive?: boolean }) => member.status === "active" && member.instructorId && member.instructorIsActive === true)
        .map((member: { instructorId: string; instructorName?: string | null; fullName?: string | null; email?: string }) => ({
          id: member.instructorId,
          name: member.instructorName?.trim() || member.fullName?.trim() || member.email || t("Інструктор"),
        }));
      setInstructors(activeInstructors);
      setEnrollInstructorId(current => activeInstructors.some((item: InstructorOption) => item.id === current) ? current : (activeInstructors[0]?.id ?? ""));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Помилка завантаження учнів."));
    } finally { setLoading(false); }
  }

  useEffect(() => { void loadStudents(); }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("uk");
    if (!needle) return students;
    return students.filter(student =>
      [student.fullName, student.phone ?? "", student.email ?? "", student.telegram ?? ""]
        .some(value => value.toLocaleLowerCase("uk").includes(needle))
    );
  }, [students, query]);

  async function assignCourse(studentId: string) {
    if (!enrollTemplateId || !enrollInstructorId) {
      setError(t("Оберіть курс та інструктора."));
      return;
    }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/private/student-courses", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, instructorId: enrollInstructorId, courseTemplateId: enrollTemplateId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося призначити курс."));
      setMessage(t("Курс призначено учню."));
      setEnrollingStudentId(""); setEnrollTemplateId("");
      await loadStudents();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Помилка призначення курсу."));
    } finally { setBusy(false); }
  }

  async function manageCourse(course: ProgressCourse, action: "extend" | "close", alsoPay = false) {
    if (action === "close" && !window.confirm(t("Закрити курс? Історія занять збережеться, але продовжити цей курс буде неможливо."))) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/private/student-courses", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: course.id, action, alsoPay }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося оновити курс."));
      setMessage(action === "close" ? t("Курс закрито.") : alsoPay ? t("Додано й оплачено одне заняття.") : t("До курсу додано одне заняття."));
      await loadStudents();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Помилка оновлення курсу."));
    } finally { setBusy(false); }
  }

  async function updatePaidLessons(course: ProgressCourse, paidLessons: number) {
    if (paidLessons < 0 || paidLessons > course.totalLessons || paidLessons === course.paidLessons) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/private/student-progress", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: course.id, paidLessons }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося оновити оплату курсу."));
      setCourses(current => current.map(item => item.id === course.id ? { ...item, paidLessons: data.course.paidLessons } : item));
      setMessage(t("Кількість оплачених занять оновлено."));
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка оновлення оплати.")); }
    finally { setBusy(false); }
  }

  function resetStudentForm() { setName(""); setPhone(""); setEmail(""); setTelegram(""); }

  function cancelAddStudent() { setAddingStudent(false); resetStudentForm(); }

  async function createStudent() {
    if (!name.trim()) { setError(t("Вкажіть ім’я учня.")); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/private/students", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: name, phone, email, telegram }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося додати учня."));
      setAddingStudent(false); resetStudentForm();
      setMessage(t("Учня додано."));
      await loadStudents();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Помилка додавання учня."));
    } finally { setBusy(false); }
  }

  function startEdit(student: Student) {
    setEditingId(student.id);
    setName(student.fullName);
    setPhone(student.phone ?? "");
    setEmail(student.email ?? "");
    setTelegram(student.telegram ?? "");
    setError(""); setMessage("");
  }

  function cancelEdit() { setEditingId(null); setName(""); setPhone(""); setEmail(""); setTelegram(""); }

  async function saveStudent() {
    if (!editingId || !name.trim()) { setError(t("Вкажіть ім’я учня.")); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/private/students", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingId, fullName: name, phone, email, telegram }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося зберегти зміни."));
      setStudents(current => current.map(student => student.id === editingId ? { ...data.student, latestSchoolName: student.latestSchoolName, latestSchoolColor: student.latestSchoolColor } : student)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, "uk")));
      cancelEdit(); setMessage(t("Дані учня оновлено."));
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка збереження.")); }
    finally { setBusy(false); }
  }

  return <div className="schedule-page students-page">
    <header className="workspace-screen-heading students-screen-heading">
      <div><span className="workspace-eyebrow">РОБОТА З УЧНЯМИ</span>
        <h1>{t("Учні")}</h1>
        <p>{t("Контакти, активні курси, оплата та історія занять кожного учня.")}</p></div>
      <div className="students-screen-count"><strong>{students.length}</strong><span>{t("учнів у базі")}</span></div>
    </header>

    <section className="schedule-card students-directory-card">
      <div className="schedule-card-title students-toolbar">
        <div><h2>{t("Список учнів")}</h2><p>{students.length ? `${t("Усього")}: ${students.length}` : t("Додайте першого учня")}</p></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="button" type="button" onClick={() => { setAddingStudent(current => !current); setEditingId(null); resetStudentForm(); setError(""); setMessage(""); }}>
            {addingStudent ? t("Скасувати додавання") : `＋ ${t("Додати учня")}`}
          </button>
          <button className="button secondary" type="button" onClick={() => void loadStudents()} disabled={loading}>{t("Оновити")}</button>
        </div>
      </div>
      <input aria-label={t("Пошук учнів")} type="search" value={query} onChange={event => setQuery(event.target.value)}
        placeholder={t("Пошук за ім’ям, телефоном, email або Telegram")} style={{ width: "100%", margin: "8px 0 16px" }} />
      {message && <p className="google-calendar-message" role="status">{message}</p>}
      {error && <p className="google-calendar-error" role="alert">{t(error)}</p>}
      {addingStudent && <div className="student-edit-form" style={{ display: "grid", gap: 12, padding: 14, marginBottom: 16, border: "1px solid var(--border, #dfe3eb)", borderRadius: 12 }}>
        <h3 style={{ margin: 0 }}>{t("Новий учень")}</h3>
        <label>{t("Ім’я та прізвище")}<input autoFocus value={name} maxLength={160} onChange={event => setName(event.target.value)} style={{ display: "block", width: "100%", marginTop: 6 }} /></label>
        <StudentContactFields phone={phone} onPhoneChange={setPhone} telegram={telegram} onTelegramChange={setTelegram} />
        <label>Email<input type="email" value={email} maxLength={254} onChange={event => setEmail(event.target.value)} style={{ display: "block", width: "100%", marginTop: 6 }} /></label>
        <div className="student-edit-actions">
          <button className="button" type="button" disabled={busy || !name.trim()} onClick={() => void createStudent()}>{busy ? t("Зберігаємо…") : t("Додати учня")}</button>
          <button className="button secondary" type="button" disabled={busy} onClick={cancelAddStudent}>{t("Скасувати")}</button>
        </div>
      </div>}
      {loading ? <p className="google-calendar-muted">{t("Завантажуємо список учнів…")}</p> :
        filtered.length === 0 ? <p className="google-calendar-muted">{students.length ? t("За вашим запитом нікого не знайдено.") : t("Учнів поки немає. Скористайтеся кнопкою «Додати учня».")}</p> :
        <div className="students-directory-list students-card-grid">
          {filtered.map(student => <article key={student.id} className="student-directory-entry student-profile-card">
            {editingId === student.id ? <>
              <div className="student-edit-form">
                <label>{t("Ім’я та прізвище")}<input value={name} maxLength={160} onChange={event => setName(event.target.value)} style={{ display: "block", width: "100%", marginTop: 6 }} /></label>
                <StudentContactFields phone={phone} onPhoneChange={setPhone} telegram={telegram} onTelegramChange={setTelegram} />
                <label>Email<input type="email" value={email} maxLength={254} onChange={event => setEmail(event.target.value)} style={{ display: "block", width: "100%", marginTop: 6 }} /></label>
                <div className="student-edit-actions">
                  <button className="button" type="button" disabled={busy || !name.trim()} onClick={() => void saveStudent()}>{busy ? t("Зберігаємо…") : t("Зберегти")}</button>
                  <button className="button secondary" type="button" disabled={busy} onClick={cancelEdit}>{t("Скасувати")}</button>
                </div>
              </div>
            </> : <>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong>{student.fullName}</strong>
                    {student.latestSchoolName && <span title={student.latestSchoolName} aria-label={`Остання мотошкола: ${student.latestSchoolName}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 999, padding: "3px 9px", background: student.latestSchoolColor ?? "#64748B", color: "#fff", fontSize: 12, lineHeight: 1.4 }}>
                      <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: "#fff", opacity: 0.9 }} />{student.latestSchoolName}
                    </span>}
                  </div>
                  <div style={{ display: "grid", gap: 4, marginTop: 8, color: "var(--muted, #667085)", fontSize: 14 }}>
                    {student.phone && <span>Телефон: {student.phone}</span>}
                    {student.email && <span>Email: {student.email}</span>}
                    {student.telegram && <span>Telegram: {student.telegram}</span>}
                    {!student.phone && !student.email && !student.telegram && <span>{t("Контактні дані не вказані")}</span>}
                  </div>
                  <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
                    {courses.filter(course => course.studentId === student.id && !course.isClosed && course.status !== "cancelled").map(course => {
                      const courseLessons = progressLessons.filter(lesson => lesson.studentCourseId === course.id);
                      return <div key={course.id} style={{ display: "grid", gap: 4 }}>
                        <span style={{ color: "var(--muted, #667085)", fontSize: 12 }}>{course.name} · {course.completedLessons}/{course.totalLessons} {t("навчальних одиниць")}</span>
                        <div aria-label={`Прогрес курсу ${course.name}`} style={{ display: "flex", gap: 5, width: "100%" }}>
                          {Array.from({ length: course.totalLessons }, (_, index) => {
                            const occupying = courseLessons
                              .map(lesson => {
                                const units = Math.round(lesson.durationMinutes / 60 * 10) / 10;
                                const end = lesson.courseProgressEnd ?? 0;
                                return { ...lesson, unitStart: Math.round((end - units) * 10) / 10, unitEnd: end };
                              })
                              .filter(lesson => lesson.courseProgressEnd !== null && lesson.unitEnd > index && lesson.unitStart < index + 1)
                              .sort((left, right) => left.unitEnd - right.unitEnd);
                            const lesson = occupying[occupying.length - 1];
                            const fill = lesson ? Math.max(0, Math.min(1, lesson.unitEnd - index)) : 0;
                            const paid = index < course.paidLessons;
                            const color = lesson?.status === "completed" ? (paid ? "#16A36A" : "#B42318")
                              : paid ? "#2563EB" : lesson ? "#D97706" : "var(--border, #dfe3eb)";
                            return <span key={index} title={`${t("Одиниця")} ${index + 1}/${course.totalLessons}${fill > 0 && fill < 1 ? ` · ${Math.round(fill * 100)}%` : ""}`} style={{ flex: 1, minWidth: 8, height: 13, borderRadius: 7, background: "var(--border, #dfe3eb)", overflow: "hidden", display: "inline-block" }}>
                              <span style={{ display: "block", width: `${fill * 100}%`, height: "100%", background: color, borderRadius: 7 }} />
                            </span>;
                          })}
                        </div>
                        <span style={{ color: "var(--muted, #667085)", fontSize: 11 }}>{t("Заплановано та проведено")}: {course.plannedLessons}/{course.totalLessons} {t("одиниць")}</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span style={{ color: "var(--muted, #667085)", fontSize: 11 }}>Оплачено: {course.paidLessons}/{course.totalLessons} · залишилось оплатити: {Math.max(0, course.totalLessons - course.paidLessons)}</span>
                          <button className="button secondary" type="button" disabled={busy || course.paidLessons <= 0} onClick={() => void updatePaidLessons(course, course.paidLessons - 1)} aria-label={t("Зменшити кількість оплачених занять")}>−</button>
                          <button className="button secondary" type="button" disabled={busy || course.paidLessons >= course.totalLessons} onClick={() => void updatePaidLessons(course, course.paidLessons + 1)} aria-label={t("Додати одне оплачене заняття")}>+ {t("Оплата")}</button>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <button className="button secondary" type="button" disabled={busy} onClick={() => void manageCourse(course, "extend")}>＋ {t("Додати 1 заняття")}</button>
                          <button className="button secondary" type="button" disabled={busy} onClick={() => void manageCourse(course, "extend", true)}>＋ {t("Додати й оплатити")}</button>
                          <button className="button secondary" type="button" disabled={busy} onClick={() => void manageCourse(course, "close")}>{t("Закрити курс")}</button>
                        </div>
                      </div>;
                    })}
                    {(() => {
                      const closedCourses = courses.filter(course => course.studentId === student.id && course.isClosed);
                      if (!closedCourses.length) return null;
                      return <div style={{ display: "grid", gap: 6, marginTop: 4, paddingTop: 8, borderTop: "1px solid var(--border, #dfe3eb)" }}>
                        <strong style={{ fontSize: 12, color: "var(--muted, #667085)" }}>{t("Історія курсів")}</strong>
                        {closedCourses.map(course => {
                          const courseLessons = progressLessons.filter(lesson => lesson.studentCourseId === course.id);
                          return <div key={course.id} style={{ display: "grid", gap: 3, padding: "7px 9px", borderRadius: 8, background: "var(--surface-muted, rgba(127,127,127,.07))" }}>
                            <span style={{ fontSize: 13 }}>{course.name} · {t("Закрито")}</span>
                            <span style={{ fontSize: 11, color: "var(--muted, #667085)" }}>
                              {t("Завершено")}: {course.completedLessons}/{course.totalLessons} · {t("Оплачено")}: {course.paidLessons}/{course.totalLessons}
                              {courseLessons.length ? ` · ${courseLessons.length} ${t("занять у журналі")}` : ""}
                            </span>
                          </div>;
                        })}
                      </div>;
                    })()}
                    {(() => {
                      const oneOff = progressLessons.filter(lesson => lesson.studentId === student.id && !lesson.studentCourseId && !["cancelled", "no_show"].includes(lesson.status));
                      if (!oneOff.length) return null;
                      return <div style={{ display: "grid", gap: 4 }}>
                        <span style={{ color: "var(--muted, #667085)", fontSize: 12 }}>Разові заняття · {oneOff.length}</span>
                        <div aria-label="Статуси разових занять" style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                          {oneOff.map(lesson => {
                            const paid = progressPayments.some(payment => payment.lessonId === lesson.id && payment.status === "paid");
                            const color = lesson.status === "completed" ? (paid ? "#16A36A" : "#B42318")
                              : paid ? "#2563EB" : "#D97706";
                            return <span key={lesson.id} title={`${lesson.lessonTypeName}: ${lesson.status}`} style={{ width: 13, height: 13, borderRadius: 7, background: color, display: "inline-block" }} />;
                          })}
                        </div>
                      </div>;
                    })()}
                    {(() => {
                      const recentLessons = progressLessons
                        .filter(lesson => lesson.studentId === student.id)
                        .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
                        .slice(0, 5);
                      if (!recentLessons.length) return null;
                      return <div style={{ display: "grid", gap: 5, marginTop: 4, paddingTop: 8, borderTop: "1px solid var(--border, #dfe3eb)" }}>
                        <strong style={{ fontSize: 12, color: "var(--muted, #667085)" }}>{t("Останні заняття")}</strong>
                        {recentLessons.map(lesson => {
                          const paid = progressPayments.some(payment => payment.lessonId === lesson.id && payment.status === "paid");
                          const statusText = lesson.status === "completed" ? t("Проведено")
                            : lesson.status === "scheduled" || lesson.status === "needs_confirmation" ? t("Заплановано")
                            : lesson.status === "no_show" ? t("Не прийшов") : t("Скасовано");
                          return <div key={lesson.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontSize: 12 }}>
                            <span>{new Intl.DateTimeFormat(language === "en" ? "en-GB" : "uk-UA", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(lesson.startsAt))} · {lesson.lessonTypeName} · {lesson.durationMinutes} {t("хв")}</span>
                            <span style={{ color: lesson.status === "completed" ? (paid ? "#16A36A" : "#B42318") : "var(--muted, #667085)" }}>{statusText}{paid ? ` · ${t("Оплачено")}` : ""}</span>
                          </div>;
                        })}
                      </div>;
                    })()}
                    {!courses.some(course => course.studentId === student.id && course.status !== "cancelled") &&
                      !progressLessons.some(lesson => lesson.studentId === student.id && !lesson.studentCourseId && !["cancelled", "no_show"].includes(lesson.status)) &&
                      <span style={{ color: "var(--muted, #667085)", fontSize: 12 }}>{t("Курсів і разових занять ще немає")}</span>}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button className="button secondary" type="button" onClick={() => startEdit(student)}>{t("Редагувати")}</button>
                  <button className="button secondary" type="button" disabled={!courseTemplates.length || !instructors.length || busy} onClick={() => { setEnrollingStudentId(current => current === student.id ? "" : student.id); setEnrollTemplateId(""); }}>{t("Призначити курс")}</button>
                </div>
                {enrollingStudentId === student.id && <div style={{ display: "grid", gap: 8, padding: 10, marginTop: 8, border: "1px solid var(--border, #dfe3eb)", borderRadius: 10 }}>
                  <label>{t("Курс")}<select value={enrollTemplateId} onChange={event => setEnrollTemplateId(event.target.value)}><option value="">{t("Оберіть курс")}</option>{courseTemplates.map(item => <option key={item.id} value={item.id}>{item.name} · {item.totalLessons} {t("одиниць")}{item.priceAmount ? ` · ${item.priceAmount} ${item.currency}` : ""}</option>)}</select></label>
                  <label>{t("Інструктор")}<select value={enrollInstructorId} onChange={event => setEnrollInstructorId(event.target.value)}><option value="">{t("Оберіть інструктора")}</option>{instructors.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button className="button" type="button" disabled={busy || !enrollTemplateId || !enrollInstructorId} onClick={() => void assignCourse(student.id)}>{t("Призначити")}</button>
                    <button className="button secondary" type="button" disabled={busy} onClick={() => setEnrollingStudentId("")}>{t("Скасувати")}</button>
                  </div>
                </div>}
              </div>
            </>}
          </article>)}
        </div>}
    </section>
  </div>;
}
