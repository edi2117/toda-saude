"use client";

import { sair } from "@todasaude/api-client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function Sair() {
  const router = useRouter();
  const [aviso, setAviso] = useState<string | null>(null);

  return (
    <>
      <button
        type="button"
        className="btn-ghost"
        onClick={async () => {
          const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";
          try {
            await sair(base);
            router.push("/login");
          } catch {
            setAviso("A API ainda não respondeu.");
          }
        }}
      >
        Sair
      </button>
      {aviso ? <p className="aviso" role="alert">{aviso}</p> : null}
    </>
  );
}
