import { useEffect, useMemo, useRef, useState } from 'react';

const HORAS_BASE_06_A_23: readonly string[] = Array.from(
  { length: 18 },
  (_, idx) => String(idx + 6).padStart(2, '0'),
);

const MINUTOS_BASE_30: readonly string[] = ['00', '30'];

function descomponerHoraMinuto(valor: string): {
  textoVisible: string;
  hora: string;
  minuto: string;
} {
  const limpio = valor.trim().slice(0, 5);
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(limpio);
  if (!match) {
    return {
      textoVisible: limpio || '09:00',
      hora: '09',
      minuto: '00',
    };
  }

  return {
    textoVisible: `${match[1]}:${match[2]}`,
    hora: match[1]!,
    minuto: match[2]!,
  };
}

export interface TimePopover24hProps {
  id: string;
  value: string;
  disabled?: boolean;
  alignMobile?: 'left' | 'right';
  onChange: (nuevoValor: string) => void;
}

export function TimePopover24h({
  id,
  value,
  disabled = false,
  alignMobile = 'left',
  onChange,
}: TimePopover24hProps) {
  const [abierto, setAbierto] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const horaActivaRef = useRef<HTMLButtonElement | null>(null);

  const { textoVisible, hora, minuto } = useMemo(
    () => descomponerHoraMinuto(value),
    [value],
  );

  const opcionesHoras = useMemo(() => {
    if (HORAS_BASE_06_A_23.includes(hora)) {
      return HORAS_BASE_06_A_23;
    }
    return [...HORAS_BASE_06_A_23, hora].sort();
  }, [hora]);

  const opcionesMinutos = useMemo(() => {
    if (MINUTOS_BASE_30.includes(minuto)) {
      return MINUTOS_BASE_30;
    }
    return [...MINUTOS_BASE_30, minuto].sort();
  }, [minuto]);

  useEffect(() => {
    if (!abierto) {
      return;
    }

    horaActivaRef.current?.scrollIntoView({ block: 'nearest' });

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (target && rootRef.current && !rootRef.current.contains(target)) {
        setAbierto(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setAbierto(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [abierto]);

  useEffect(() => {
    if (disabled && abierto) {
      setAbierto(false);
    }
  }, [disabled, abierto]);

  function seleccionarHora(nuevaHora: string) {
    onChange(`${nuevaHora}:${minuto}`);
  }

  function seleccionarMinuto(nuevoMinuto: string) {
    onChange(`${hora}:${nuevoMinuto}`);
  }

  const clasePosicionPanel =
    alignMobile === 'right'
      ? 'right-0 sm:left-0 sm:right-auto'
      : 'left-0';

  return (
    <div ref={rootRef} className="relative mt-1">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        onClick={() => setAbierto((prev) => !prev)}
        className="ui-input flex cursor-pointer items-center justify-between gap-2 py-2 text-left font-medium"
        style={
          abierto
            ? { boxShadow: '0 0 0 2px var(--color-brand-accent)' }
            : undefined
        }
      >
        <span className="font-mono text-sm">{textoVisible}</span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="h-4 w-4 shrink-0"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15.5 14" />
        </svg>
      </button>

      {abierto && (
        <div
          role="dialog"
          aria-label="Selector de horario en formato 24 horas"
          className={`absolute top-full z-30 mt-1.5 w-44 rounded-xl border p-2.5 shadow-lg ${clasePosicionPanel}`}
          style={{
            backgroundColor: 'var(--color-brand-surface)',
            borderColor: 'var(--color-brand-border)',
            color: 'var(--color-brand-text)',
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <p
                className="pb-1.5 text-center text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                Hora
              </p>
              <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                {opcionesHoras.map((h) => {
                  const activa = h === hora;
                  return (
                    <button
                      key={h}
                      ref={activa ? horaActivaRef : undefined}
                      type="button"
                      aria-pressed={activa}
                      onClick={() => seleccionarHora(h)}
                      className="w-full cursor-pointer rounded-lg border px-2 py-1 text-center font-mono text-xs font-semibold transition hover:opacity-90"
                      style={
                        activa
                          ? {
                              backgroundColor: 'var(--color-brand-accent)',
                              borderColor: 'var(--color-brand-accent)',
                              color: 'var(--color-brand-accent-fg)',
                            }
                          : {
                              backgroundColor: 'var(--color-brand-bg)',
                              borderColor: 'var(--color-brand-border)',
                              color: 'var(--color-brand-text)',
                            }
                      }
                    >
                      {h}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className="border-l pl-2"
              style={{ borderColor: 'var(--color-brand-border)' }}
            >
              <p
                className="pb-1.5 text-center text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                Min
              </p>
              <div className="space-y-1">
                {opcionesMinutos.map((m) => {
                  const activo = m === minuto;
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={activo}
                      onClick={() => seleccionarMinuto(m)}
                      className="w-full cursor-pointer rounded-lg border px-2 py-1.5 text-center font-mono text-xs font-semibold transition hover:opacity-90"
                      style={
                        activo
                          ? {
                              backgroundColor: 'var(--color-brand-accent)',
                              borderColor: 'var(--color-brand-accent)',
                              color: 'var(--color-brand-accent-fg)',
                            }
                          : {
                              backgroundColor: 'var(--color-brand-bg)',
                              borderColor: 'var(--color-brand-border)',
                              color: 'var(--color-brand-text)',
                            }
                      }
                    >
                      :{m}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
