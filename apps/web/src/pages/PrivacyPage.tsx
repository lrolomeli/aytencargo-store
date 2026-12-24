import { Link } from 'react-router-dom';

export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-14">
      <Link to="/" className="eyebrow">← Aytencargo Store</Link>
      <h1 className="mt-3 font-display text-4xl">Aviso de privacidad</h1>
      <div className="card mt-6 space-y-4 p-7 text-sm leading-relaxed text-ayten-ink-soft">
        <p>
          Aytencargo Store permite a cada negocio recibir pedidos en línea de los productos de su
          catálogo.
        </p>
        <p>
          Tu cuenta de Aytencargo y los datos de facturación se administran en la plataforma
          central. Store conserva los datos de contacto y entrega necesarios para que el negocio
          pueda preparar y entregar tu pedido.
        </p>
        <p>
          El negocio al que realizas el pedido recibe tu nombre, teléfono, correo y dirección de
          entrega para coordinar la compra y la entrega.
        </p>
        <p>
          Para ejercer derechos de acceso, rectificación, cancelación u oposición, escríbenos desde
          el correo de contacto de la plataforma.
        </p>
      </div>
    </div>
  );
}
