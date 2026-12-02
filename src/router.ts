import { useEffect, useState } from "react";

export interface Route {
  path: string; // e.g. "/", "/day/2026-08-02"
  query: URLSearchParams;
}

const parse = (): Route => {
  const h = location.hash.replace(/^#/, "") || "/";
  const [path, q = ""] = h.split("?");
  return { path, query: new URLSearchParams(q) };
};

export function useRoute(): Route {
  const [r, setR] = useState(parse);
  useEffect(() => {
    const f = () => setR(parse());
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return r;
}

export const href = (path: string, q?: Record<string, string>) =>
  "#" + path + (q && Object.keys(q).length ? "?" + new URLSearchParams(q) : "");
