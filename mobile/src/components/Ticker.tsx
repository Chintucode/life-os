/**
 * Ticker — CRED-style count-up number. Animates to `value` on change.
 */
import React, { useEffect, useRef, useState } from "react";
import { Text, TextStyle, StyleProp } from "react-native";

function easeOutQuart(t: number) { return 1 - Math.pow(1 - t, 4); }

export function Ticker({ value, style, prefix = "", format }: {
  value: number;
  style?: StyleProp<TextStyle>;
  prefix?: string;
  format?: (v: number) => string;
}) {
  const [display, setDisplay] = useState(0);
  const raf = useRef<number | null>(null);
  const fromRef = useRef(0);

  useEffect(() => {
    const from = fromRef.current;
    const start = Date.now();
    const dur = 900;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / dur);
      const v = from + (value - from) * easeOutQuart(t);
      setDisplay(v);
      if (t < 1) raf.current = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [value]);

  const fmt = format || ((v: number) => Math.round(v).toLocaleString("en-IN"));
  return <Text style={style}>{prefix}{fmt(display)}</Text>;
}
