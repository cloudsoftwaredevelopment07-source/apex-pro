import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';

export function TermsPage() {
  useEffect(() => {
    document.title = 'Términos de Uso • APEX Pro';
  }, []);

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <header className="rounded-2xl border border-border-subtle bg-surface-elevated p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-apex-500/15 text-apex-400">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold text-text-primary sm:text-3xl">
              Terms of Use
            </h1>
            <p className="text-xs text-text-muted">Última actualización: Diciembre 2026</p>
          </div>
        </div>
      </header>

      <div className="space-y-6 rounded-2xl border border-border-subtle bg-surface-elevated p-6 text-sm leading-relaxed text-text-secondary sm:p-8">
        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            1. Aceptación de los términos
          </h2>
          <p>
            Al usar APEX Marketplace aceptas estos términos. Si no estás de acuerdo, no uses la
            plataforma.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            2. Cuentas
          </h2>
          <p>
            Eres responsable de mantener la seguridad de tu cuenta y de toda la actividad que
            ocurra bajo ella.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            3. Comisiones
          </h2>
          <p>
            APEX cobra el 15% de comisión sobre cada venta completada. El pago se retiene hasta
            que el comprador confirme la entrega.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            4. Productos y contenido
          </h2>
          <p>
            Los vendedores son responsables del contenido que publican. APEX se reserva el
            derecho de eliminar productos que violen estas normas.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            5. Limitación de responsabilidad
          </h2>
          <p>
            APEX actúa como intermediario. No se hace responsable de la calidad de los productos
            ni de disputas entre usuarios más allá del sistema de escrow.
          </p>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-5 text-xs text-text-muted">
          <span>© 2026 APEX Marketplace</span>
          <Link to="/privacidad" className="font-medium text-apex-400 hover:underline">
            Ver Política de Privacidad
          </Link>
        </footer>
      </div>
    </article>
  );
}
