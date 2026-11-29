import { redirect } from "next/navigation";

/** /v2 has no dashboard yet — land on the first rebuilt page. */
export default function V2Index() {
  redirect("/v2/site/attendance");
}
