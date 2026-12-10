export type StudentPermissionActor = {
  role: "owner" | "admin" | "instructor";
  userId: string;
  instructorId: string | null;
};

export type StudentCreatorMetadata = {
  createdByRole: "admin" | "instructor" | null;
  createdByUserId: string | null;
  createdByInstructorId: string | null;
};

/** Admin-created and legacy cards are editable only by organization admins. */
export function canEditStudent(
  actor: StudentPermissionActor,
  student: StudentCreatorMetadata,
): boolean {
  if (actor.role === "owner" || actor.role === "admin") return true;
  return actor.role === "instructor" &&
    student.createdByRole === "instructor" &&
    Boolean(actor.instructorId) &&
    student.createdByUserId === actor.userId &&
    student.createdByInstructorId === actor.instructorId;
}
