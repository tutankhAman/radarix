import type { Packet } from "../types";
import { infer } from "./infer";

export type Draft = Packet & {
  suggested?: boolean;
  student?: string;
  drive?: string;
};
export const newId = () =>
  `CW-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

export function suggest(draft: Draft): Draft {
  if (!draft.suggested) return draft;
  const { students, drives } = infer(draft.documents);
  const student =
    students.length === 1
      ? students[0]
      : students.find((name) => name === draft.student);
  const drive =
    drives.length === 1
      ? drives[0]
      : drives.find((name) => name === draft.drive);
  return {
    ...draft,
    student: student ?? "",
    drive: drive ?? "",
    question:
      student && drive ? `Does ${student} qualify for the ${drive} drive?` : "",
  };
}
export function prepare(packet: Packet): Draft {
  if (packet.question.trim()) return packet;
  return suggest({
    ...packet,
    case_id: packet.case_id === "CW-NEW" ? newId() : packet.case_id,
    suggested: true,
  });
}
