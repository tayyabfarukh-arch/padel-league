"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export function NightMode() {
  const [light, setLight] = useState(false);
  useEffect(() => {
    try {
      const value = localStorage.getItem("ppc-theme") === "light";
      document.documentElement.classList.toggle("day",value);
      setLight(value);
    } catch {}
  }, []);
  return <button className="mode" aria-label={light ? "Use dark mode" : "Use light mode"} onClick={() => {
    document.documentElement.classList.toggle("day",!light);
    setLight(!light);
    try { localStorage.setItem("ppc-theme", light ? "dark" : "light"); } catch {}
  }}>{light ? <Moon size={18}/> : <Sun size={18}/>}</button>;
}
