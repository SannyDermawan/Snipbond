import type { Metadata } from "next";
import { Claim } from "@/screens/claim";

export const metadata: Metadata = { title: "Money waiting for you, on Snipbond" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Claim id={(await params).id.toLowerCase()} />;
}
