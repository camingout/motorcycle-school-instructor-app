import { describe, expect, it } from "@jest/globals";
import { findOverlappingLessons } from "../schedulingConflicts";

describe("findOverlappingLessons", () => {
  const lessons = [
    { id: "private-1", time: "10:00", duration: 60 },
    { id: "school-1", time: "10:30", duration: 60, isServer: true, school: "Moto A" },
    { id: "school-2", time: "12:00", duration: 45, isServer: true, school: "Moto B" },
  ];

  it("separates local conflicts from remote school conflicts", () => {
    const result = findOverlappingLessons(lessons, "10:45", 30);
    expect(result.local.map((lesson) => lesson.id)).toEqual(["private-1"]);
    expect(result.remote.map((lesson) => lesson.id)).toEqual(["school-1"]);
  });

  it("allows adjacent intervals without treating them as overlaps", () => {
    const result = findOverlappingLessons(lessons, "11:00", 30);
    expect(result.local).toHaveLength(0);
    expect(result.remote).toHaveLength(0);
  });

  it("excludes the lesson currently being moved", () => {
    const result = findOverlappingLessons(lessons, "10:15", 30, "private-1");
    expect(result.local).toHaveLength(0);
    expect(result.remote.map((lesson) => lesson.id)).toEqual(["school-1"]);
  });
});
