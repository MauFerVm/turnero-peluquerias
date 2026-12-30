import type { AdvertenciaPasadaItem } from '../../../../shared/schemas/agenda';

export interface ClientePasadaAdvertenciaBoxProps {
  servicioNombre: string;
  advertencias: readonly AdvertenciaPasadaItem[];
  enviando: boolean;
  onCancelar: () => void;
  onConfirmar: () => void;
}

export function ClientePasadaAdvertenciaBox({
  servicioNombre,
  advertencias,
  enviando,
  onCancelar,
  onConfirmar,
}: ClientePasadaAdvertenciaBoxProps) {
  return (
    <div className="ui-alert-warning mt-4 space-y-3">
      <div className="space-y-1.5">
        <p className="text-xs font-bold uppercase tracking-wide">
          Confirmación requerida ({servicioNombre})
        </p>

        {advertencias.length <= 1 ? (
          <p className="text-sm font-semibold">
            {advertencias[0]?.mensaje} ¿Aceptar y cargar igual?
          </p>
        ) : (
          <div className="space-y-1.5">
            <ul className="list-disc space-y-1 pl-4 text-sm font-semibold">
              {advertencias.map((adv, idx) => (
                <li key={`${adv.tipo}-${idx}`}>{adv.mensaje}</li>
              ))}
            </ul>
            <p className="text-sm font-bold">¿Aceptar y cargar igual?</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          disabled={enviando}
          onClick={onCancelar}
          className="ui-btn-secondary px-3 py-1.5 text-xs"
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={enviando}
          onClick={onConfirmar}
          className="ui-btn-primary px-3.5 py-1.5 text-xs"
        >
          {enviando ? 'Registrando...' : 'Sí, cargar igual'}
        </button>
      </div>
    </div>
  );
}
