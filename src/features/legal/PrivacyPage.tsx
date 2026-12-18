import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

export function PrivacyPage() {
  useEffect(() => {
    document.title = 'Política de Privacidad • APEX Pro';
  }, []);

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <header className="rounded-2xl border border-border-subtle bg-surface-elevated p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-apex-500/15 text-apex-400">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold text-text-primary sm:text-3xl">
              Privacy Policy
            </h1>
            <p className="text-xs text-text-muted">Última actualización: Diciembre 2026</p>
          </div>
        </div>
      </header>

      <div className="space-y-6 rounded-2xl border border-border-subtle bg-surface-elevated p-6 text-sm leading-relaxed text-text-secondary sm:p-8">
        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            1. Información que recopilamos
          </h2>
          <p>
            Recopilamos tu correo electrónico, nombre, información de perfil y datos de
            transacciones para operar la plataforma.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            2. Uso de la información
          </h2>
          <p>
            Usamos tus datos para autenticación, procesamiento de pedidos, comunicación entre
            compradores y vendedores, y mejora del servicio.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            3. Compartir información
          </h2>
          <p>
            No vendemos tu información personal. Solo la compartimos cuando es necesario para
            completar una transacción o por requerimiento legal.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            4. Seguridad
          </h2>
          <p>
            Utilizamos Supabase para almacenar datos de forma segura con cifrado y controles de
            acceso.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            5. Tus derechos
          </h2>
          <p>Puedes solicitar acceso, corrección o eliminación de tus datos contactándonos.</p>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-5 text-xs text-text-muted">
          <span>© 2026 APEX Marketplace</span>
          <Link to="/terminos" className="font-medium text-apex-400 hover:underline">
            Ver Términos de Uso
          </Link>
        </footer>
      </div>
    </article>
  );
}
