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
              Términos de Uso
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
            Al acceder o utilizar APEX Pro aceptas estos Términos de Uso y nuestra Política de
            Privacidad. Si no estás de acuerdo con alguna disposición, te pedimos no utilizar
            la plataforma.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            2. Cuentas y autenticación
          </h2>
          <p>
            Puedes crear una cuenta mediante correo electrónico o mediante tu cuenta de Google.
            Eres responsable de resguardar el acceso a tu cuenta y de toda actividad realizada
            desde ella. Nos reservamos el derecho de suspender cuentas ante uso indebido o
            fraudulento.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            3. Modalidad de Pago Protegido y comisiones
          </h2>
          <p>
            APEX Pro opera con un mecanismo de Pago Protegido para respaldar las compras
            dentro de la plataforma. Por cada venta completada se aplica una comisión de
            servicio del 15%, y el 85% restante corresponde al vendedor una vez que el
            comprador confirma la recepción conforme del producto. APEX Pro no es una entidad
            bancaria ni presta servicios financieros regulados.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            4. Publicaciones y conducta de los usuarios
          </h2>
          <p>
            Cada vendedor es responsable de la veracidad, legalidad y calidad de los artículos,
            imágenes y videos que publica. Está prohibido ofrecer productos ilícitos,
            falsificados o infringir derechos de terceros. APEX Pro podrá moderar o retirar
            contenido que incumpla estas normas.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            5. Limitación de responsabilidad
          </h2>
          <p>
            APEX Pro actúa como plataforma tecnológica de intermediación entre compradores y
            vendedores. No garantizamos la disponibilidad continua del servicio ni nos hacemos
            responsables por daños indirectos derivados de acuerdos realizados fuera del flujo
            de Pago Protegido de la plataforma.
          </p>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-5 text-xs text-text-muted">
          <span>© 2026 APEX Pro</span>
          <Link to="/privacidad" className="font-medium text-apex-400 hover:underline">
            Ver Política de Privacidad
          </Link>
        </footer>
      </div>
    </article>
  );
}
