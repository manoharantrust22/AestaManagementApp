"use client";

import { Suspense } from "react";
import AttendanceV2Page from "@/v2/pages/attendance/AttendanceV2Page";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AttendanceV2Page />
    </Suspense>
  );
}
