"use client";

import { useEffect } from "react";

export function ClipboardGuard() {
  useEffect(() => {
    const preventClipboardWrite = (event: ClipboardEvent) => event.preventDefault();

    document.addEventListener("copy", preventClipboardWrite, true);
    document.addEventListener("cut", preventClipboardWrite, true);

    return () => {
      document.removeEventListener("copy", preventClipboardWrite, true);
      document.removeEventListener("cut", preventClipboardWrite, true);
    };
  }, []);

  return null;
}
