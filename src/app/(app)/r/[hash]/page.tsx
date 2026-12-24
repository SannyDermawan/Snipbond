import type { Metadata } from "next";
import { Receipt } from "@/screens/receipt";

export const metadata: Metadata = { title: "Snipbond payment receipt" };
export default async function Page({ params }: { params: Promise<{ hash: string }> }) {
  return <Receipt hash={(await params).hash.toLowerCase()} />;
}
