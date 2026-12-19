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
              Política de Privacidad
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
            Al registrarte o iniciar sesión en APEX Pro (incluido el acceso mediante Google
            OAuth), recopilamos únicamente los datos necesarios para operar tu cuenta: correo
            electrónico, nombre completo, imagen de perfil pública (si la autorizas), nombre de
            usuario, biografía, ciudad y los registros asociados a tus operaciones de Pago
            Protegido.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            2. Cómo utilizamos tus datos
          </h2>
          <p>
            Empleamos esta información exclusivamente para autenticar tu sesión, mostrar tu
            perfil público (sin exponer tu correo electrónico a otros usuarios), facilitar la
            comunicación entre compradores y vendedores, gestionar órdenes bajo Pago Protegido
            y prevenir fraude o abuso.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            3. Compartición de información
          </h2>
          <p>
            No vendemos ni alquilamos tus datos personales. Solo compartimos la información
            estrictamente necesaria con proveedores de infraestructura tecnológica (como
            Supabase y servicios de alojamiento), para completar una transacción acordada o
            cuando exista requerimiento legal aplicable.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            4. Seguridad y control de acceso
          </h2>
          <p>
            Protegemos tus datos mediante cifrado en tránsito (HTTPS), autenticación con flujo
            PKCE, aislamiento de roles en servidor y políticas de seguridad a nivel de fila y
            columna (RLS y CLS) en PostgreSQL.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            5. Tus derechos
          </h2>
          <p>
            Puedes consultar y actualizar tus datos públicos en cualquier momento desde la
            sección Mi Perfil. También puedes solicitar la rectificación o eliminación de tu
            cuenta y datos personales a través de los canales oficiales de soporte de APEX Pro.
          </p>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-5 text-xs text-text-muted">
          <span>© 2026 APEX Pro</span>
          <Link to="/terminos" className="font-medium text-apex-400 hover:underline">
            Ver Términos de Uso
          </Link>
        </footer>
      </div>
    </article>
  );
}
