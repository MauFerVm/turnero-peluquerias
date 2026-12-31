import { currentSiteConfig } from '../../../config/siteConfig';
import { BandasMarcaBadge } from './BandaHero';

export interface ReservaBandasHeaderProps {
  nombreVisible: string;
  onVolver: () => void;
}

/**
 * Cabecera simplificada de `/reservar` para la plantilla «bandas»:
 * monograma/logo con borde de acento (sin caja blanca), nombre en serif y botón píldora Volver.
 */
export function ReservaBandasHeader({
  nombreVisible,
  onVolver,
}: ReservaBandasHeaderProps) {
  const logoUrl = currentSiteConfig.logoUrl?.trim() || null;

  return (
    <header
      className="ui-banda-contraste border-b"
      style={{
        borderColor: 'light-dark(transparent, var(--color-brand-border))',
      }}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <BandasMarcaBadge
            nombre={nombreVisible}
            logoUrl={logoUrl}
            size="sm"
          />
          <h1 className="truncate text-base font-bold tracking-tight sm:text-lg">
            {nombreVisible}
          </h1>
        </div>

        <button
          type="button"
          onClick={onVolver}
          className="ui-banda-btn py-1.5 text-xs"
        >
          ← Volver
        </button>
      </div>
    </header>
  );
}
