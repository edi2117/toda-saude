import type { Campanha } from "@todasaude/api-client";
import { dataBr } from "@/lib/campanhas";

export function CampanhaWeb({ campanha, imagemUrl }: { campanha: Campanha; imagemUrl: string | null }) {
  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      {imagemUrl ? (
        <img
          src={imagemUrl}
          alt={`Folder da campanha ${campanha.titulo}`}
          className="aspect-video w-full object-cover"
        />
      ) : (
        <div className="flex aspect-video w-full items-center justify-center bg-secondary text-sm text-muted-foreground">
          Sem folder
        </div>
      )}
      <div className="flex flex-col gap-2 p-5">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">{campanha.titulo}</h2>
        {campanha.subtitulo ? <p className="text-lg text-muted-foreground">{campanha.subtitulo}</p> : null}
        <p className="text-sm font-medium text-foreground">
          De {dataBr(campanha.inicio)} a {dataBr(campanha.fim)}
        </p>
        <p className="whitespace-pre-line text-base text-foreground">{campanha.descricao}</p>
      </div>
    </article>
  );
}
