/**
 * Central business rule for instructor-to-school authorization.
 *
 * Existing instructor profiles that predate assignments may bootstrap to the
 * active main school only. Once any explicit assignment exists, only explicitly
 * assigned schools are permitted.
 */
export type InstructorSchoolAccessDecision = "assigned" | "legacy-main-bootstrap" | "denied";

export function resolveInstructorSchoolAccess(input: {
  assignedSchoolIds: readonly string[];
  selectedSchoolId: string;
  mainSchoolId: string | null;
}): InstructorSchoolAccessDecision {
  if (input.assignedSchoolIds.length > 0) {
    return input.assignedSchoolIds.includes(input.selectedSchoolId) ? "assigned" : "denied";
  }
  return input.mainSchoolId === input.selectedSchoolId ? "legacy-main-bootstrap" : "denied";
}
