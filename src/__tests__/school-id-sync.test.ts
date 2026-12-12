import { resolveLocalLessonSchoolId, type LocalSchoolForSync } from "../instructorApi";

const schools: LocalSchoolForSync[] = [
  { id: "directory-main", schoolId: "school-main", organizationId: "org-1", name: "Головна школа", active: true },
  { id: "directory-branch", schoolId: "school-branch", organizationId: "org-1", name: "Філія Поділ", active: true },
  { id: "directory-other-org", schoolId: "school-other", organizationId: "org-2", name: "Головна школа", active: true },
];

describe("resolveLocalLessonSchoolId", () => {
  it("keeps a valid school ID already stored on the lesson", () => {
    expect(resolveLocalLessonSchoolId(
      { school: "Стара назва", schoolId: "school-branch" },
      schools,
      "org-1",
    )).toBe("school-branch");
  });

  it("backfills a missing ID from one exact organization directory name", () => {
    expect(resolveLocalLessonSchoolId(
      { school: "Філія Поділ" },
      schools,
      "org-1",
    )).toBe("school-branch");
  });

  it("does not resolve a school from another organization", () => {
    expect(resolveLocalLessonSchoolId(
      { school: "Головна школа" },
      schools,
      "org-1",
    )).toBe("school-main");
  });

  it("does not guess when the local directory has ambiguous names", () => {
    const ambiguous = [
      ...schools,
      { id: "duplicate", schoolId: "school-duplicate", organizationId: "org-1", name: "Філія Поділ", active: true },
    ];
    expect(resolveLocalLessonSchoolId(
      { school: "Філія Поділ" },
      ambiguous,
      "org-1",
    )).toBeNull();
  });

  it("does not use inactive or manual schools without a canonical server ID", () => {
    expect(resolveLocalLessonSchoolId(
      { school: "Без ID" },
      [{ id: "manual", name: "Без ID", active: true }],
      "org-1",
    )).toBeNull();
    expect(resolveLocalLessonSchoolId(
      { school: "Вимкнена" },
      [{ id: "inactive", schoolId: "school-inactive", organizationId: "org-1", name: "Вимкнена", active: false }],
      "org-1",
    )).toBeNull();
  });
});
