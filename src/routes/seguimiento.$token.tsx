import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { trackOrder } from "@/lib/checkout.functions";
import { money } from "@/lib/checkout";
import { BrandLogo } from "@/components/checkout/Brand";

const labels: Record<string, string> = {
  placed: "Pedido realizado",
  preparing: "En preparación",
  shipped: "Enviado",
  in_transit: "En tránsito",
  out_for_delivery: "Salió para entrega",
  delivered: "Entregado",
};

const paymentLabels: Record<string, string> = {
  pending: "Pago pendiente de confirmación",
  processing: "Pago en proceso",
  approved: "Pago aprobado",
  rejected: "Pago rechazado o vencido",
  error: "Error en el pago",
};

const options = (token: string) =>
  queryOptions({
    queryKey: ["tracking", token],
    queryFn: () => trackOrder({ data: { token } }),
    refetchInterval: (query) => {
      const status = query.state.data?.payment_status;
      return status === "pending" || status === "processing" ? 8000 : false;
    },
  });

export const Route = createFileRoute("/seguimiento/$token")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(options(params.token)),
  head: () => ({
    meta: [
      { title: "Seguimiento del pedido | Frávega" },
      { name: "description", content: "Consultá el estado de tu pedido." },
      { property: "og:title", content: "Seguimiento del pedido | Frávega" },
      { property: "og:description", content: "Consultá el estado de tu pedido." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Tracking,
});

function Tracking() {
  const { token } = Route.useParams();
  const { data } = useSuspenseQuery(options(token));
  return (
    <main className="tracking-page">
      <BrandLogo />
      {!data ? (
        <p className="empty-message">No encontramos este pedido.</p>
      ) : (
        <>
          <h1>Pedido #{data.number}</h1>
          <p className="checkout-subtitle">
            Total: {money(data.total_minor)} ·{" "}
            <span className={`status-badge ${data.payment_status}`}>
              {paymentLabels[data.payment_status] ?? data.payment_status}
            </span>
          </p>
          <div className="timeline">
            {data.order_history.map((h, i) => (
              <div key={i}>
                <strong>{labels[h.status] ?? h.status}</strong>
                <small>{new Date(h.created_at).toLocaleString("es-AR")}</small>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
