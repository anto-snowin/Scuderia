import { describe, expect, it } from "vitest";
import {
  cn,
  formatDuration,
  getAgentStatusTone,
  getTaskStatusTone,
  getWorkflowStatusTone,
} from "./utils";

describe("frontend utils", () => {
  it("merges Tailwind classes cleanly", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });

  it("formats durations cleanly", () => {
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(450)).toBe("450ms");
    expect(formatDuration(2400)).toBe("2.4s");
    expect(formatDuration(125000)).toBe("2m 5s");
  });

  it("maps workflow, task, and agent states to semantic tones", () => {
    expect(getWorkflowStatusTone("RUNNING")).toBe("active");
    expect(getWorkflowStatusTone("COMPLETED")).toBe("success");
    expect(getWorkflowStatusTone("WAITING_FOR_APPROVAL")).toBe("warning");
    expect(getTaskStatusTone("BLOCKED")).toBe("warning");
    expect(getTaskStatusTone("VERIFIED")).toBe("success");
    expect(getAgentStatusTone("available")).toBe("success");
    expect(getAgentStatusTone("failed")).toBe("danger");
  });
});
