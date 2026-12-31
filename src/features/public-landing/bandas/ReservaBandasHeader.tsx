import { currentSiteConfig } from '../../../config/siteConfig';

export interface ReservaBandasHeaderProps {
  nombreVisible: string;
  onVolver: () => void;
}

/** Cabecera de /reservar con plantilla «bandas»: banda de contraste con logo, nombre y «Volver a la web». */
export function ReservaBandasHeader({
  nombreVisible,
  onVolver,
}: ReservaBandasHeaderProps) {
  const logoUrl = currentSiteConfig.logoUrl?.trim() || null;

  return (
    <header className="ui-banda-contraste">
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={`Logo de ${nombreVisible}`}
              className="h-10 w-10 shrink-0 rounded-xl border p-0.5"
              style={{
                backgroundColor: 'var(--color-brand-surface)',
                borderColor: 'var(--banda-line)',
              }}
            />
          )}
          <div className="min-w-0">
            <span className="ui-banda-muted text-[11px] font-semibold uppercase tracking-wide">
              Reserva online
            </span>
            <h1 className="truncate text-base font-bold tracking-tight sm:text-lg">
              {nombreVisible}
            </h1>
          </div>
        </div>

        <button type="button" onClick={onVolver} className="ui-banda-btn py-1.5 text-xs sm:text-sm">
          ← Volver a la web
        </button>
      </div>
    </header>
  );
}
