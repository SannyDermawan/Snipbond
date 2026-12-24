"use client";
import { useEffect } from "react";

/** The page is plain HTML from the server. This adds the movement once it is in the browser. */
export function LandingMotion() {
  useEffect(() => {
    void import("./landing").then((m) => m.startLanding());
  }, []);
  return null;
}
