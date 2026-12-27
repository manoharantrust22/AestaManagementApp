import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { WorkUpdates } from "@/types/work-updates.types";

vi.mock("@/hooks/useIsMobile", () => ({ useIsMobile: () => true }));
vi.mock("./PhotoCaptureButton", () => ({ default: () => <div data-testid="photo-slot" /> }));

import FullDayUpdateForm from "./FullDayUpdateForm";

const photo = (id: string) => ({ id, url: `https://example.test/${id}.jpg`, uploadedAt: "2026-11-25T10:00:00.000Z" });

function mount(initialData: WorkUpdates | null) {
  const onChange = vi.fn();
  render(
    <FullDayUpdateForm
      supabase={{} as never}
      siteId="site-1"
      date="2026-11-25"
      initialData={initialData}
      photoCount={3}
      onPhotoCountChange={() => {}}
      onChange={onChange}
    />
  );
  const last = () => onChange.mock.calls[onChange.mock.calls.length - 1][0] as WorkUpdates | null;
  return { onChange, last };
}

describe("FullDayUpdateForm (the drawer's Edit mode)", () => {
  it("keeps the evening note when a closed day is opened for editing", async () => {
    const { onChange, last } = mount({
      photoCount: 3,
      morning: { description: "Brick work", photos: [], timestamp: "2026-11-25T03:00:00.000Z" },
      evening: { summary: "Brick work finished", completionPercent: 100, photos: [photo("1")], timestamp: "2026-11-25T12:00:00.000Z" },
    });
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(last()?.morning?.description).toBe("Brick work");
    expect(last()?.evening?.summary).toBe("Brick work finished");
    expect(last()?.evening?.photos).toHaveLength(1);
  });

  it("still keeps the evening note after the description is edited", async () => {
    const { last } = mount({
      photoCount: 3,
      morning: { description: "Brick work", photos: [], timestamp: "2026-11-25T03:00:00.000Z" },
      evening: { summary: "Brick work finished", completionPercent: 100, photos: [], timestamp: "2026-11-25T12:00:00.000Z" },
    });
    fireEvent.change(screen.getByLabelText("What work was done?"), { target: { value: "Brick work, 2nd floor" } });
    await waitFor(() => expect(last()?.morning?.description).toBe("Brick work, 2nd floor"));
    expect(last()?.evening?.summary).toBe("Brick work finished");
  });

  it("leaves evening-only photos in the evening instead of moving them to the morning", async () => {
    const { onChange, last } = mount({
      photoCount: 3,
      morning: null,
      evening: { summary: "", completionPercent: 0, photos: [photo("1"), photo("2")], timestamp: "2026-11-25T12:00:00.000Z" },
    });
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(last()?.evening?.photos).toHaveLength(2);
    expect(last()?.morning?.photos ?? []).toHaveLength(0);
  });

  it("reports nothing when the day has no note and no photos", async () => {
    const { onChange, last } = mount(null);
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(last()).toBeNull();
  });
});
