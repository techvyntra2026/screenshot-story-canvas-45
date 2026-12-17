import { z } from "zod";
export const provinces = [
  "Buenos Aires",
  "Ciudad Autónoma de Buenos Aires",
  "Catamarca",
  "Chaco",
  "Chubut",
  "Córdoba",
  "Corrientes",
  "Entre Ríos",
  "Formosa",
  "Jujuy",
  "La Pampa",
  "La Rioja",
  "Mendoza",
  "Misiones",
  "Neuquén",
  "Río Negro",
  "Salta",
  "San Juan",
  "San Luis",
  "Santa Cruz",
  "Santa Fe",
  "Santiago del Estero",
  "Tierra del Fuego",
  "Tucumán",
];
export const contactSchema = z.object({
  email: z.email("Ingresá un correo electrónico válido."),
  country: z.literal("Argentina", { error: "Por el momento, solo realizamos envíos a Argentina." }),
  firstName: z.string().trim().min(1, "Ingresá tu nombre."),
  lastName: z.string().trim().min(1, "Ingresá tu apellido."),
  document: z
    .string()
    .trim()
    .refine((v) => {
      const digits = v.replace(/\D/g, "");
      return digits.length >= 7 && digits.length <= 13;
    }, "Ingresá un DNI o CUIT válido."),
  street: z.string().trim().min(3, "Ingresá tu dirección."),
  unit: z.string().max(100),
  postalCode: z
    .string()
    .trim()
    .regex(/^(\d{4}|[A-Za-z]\d{4}[A-Za-z]{3})$/, "Ingresá un código postal argentino válido."),
  city: z.string().trim().min(2, "Ingresá tu ciudad."),
  province: z.enum(provinces as [string, ...string[]], { error: "Seleccioná una provincia." }),
  phone: z
    .string()
    .refine(
      (v) => !v || /^(?:\+?54)?[\d\s()-]{8,20}$/.test(v),
      "Ingresá un teléfono argentino válido.",
    ),
});
export type Contact = z.infer<typeof contactSchema>;
export const emptyContact: Contact = {
  email: "",
  country: "Argentina",
  firstName: "",
  lastName: "",
  document: "",
  street: "",
  unit: "",
  postalCode: "",
  city: "",
  province: "",
  phone: "",
};
export const cartSchema = z
  .array(z.object({ id: z.uuid(), quantity: z.number().int().min(1).max(99) }))
  .max(50);
export function parseCart(value: string) {
  const rows = value
    .split(",")
    .filter(Boolean)
    .map((entry) => {
      const [id, qty] = entry.split(":");
      return { id, quantity: Number(qty ?? 1) };
    });
  const result = cartSchema.safeParse(rows);
  return result.success ? result.data : [];
}
export function money(value: number) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  }).format(value / 100);
}
export function totalMinor(subtotal: number, shipping: number, discount = 0) {
  const values = [subtotal, shipping, discount];
  if (values.some((v) => !Number.isSafeInteger(v) || v < 0) || discount > subtotal + shipping)
    throw new Error("Importe inválido");
  const total = subtotal + shipping - discount;
  if (!Number.isSafeInteger(total)) throw new Error("Importe inválido");
  return total;
}
export function decimalToMinor(value: string) {
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value))
    throw new Error("Informe um valor com até duas casas decimais.");
  const [whole, fraction = ""] = value.replace(",", ".").split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) throw new Error("Valor inválido.");
  return cents;
}
export function normalizeStoreDomain(value: string) {
  if (!value.trim()) return "";
  const url = new URL(value.includes("://") ? value.trim() : `https://${value.trim()}`);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !url.hostname.includes(".") ||
    url.hostname === "localhost" ||
    /^(\d+\.){3}\d+$/.test(url.hostname) ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("Informe somente um domínio público HTTPS, sem caminho.");
  return url.origin;
}
export const shippingSchema = z
  .object({
    id: z.enum(["standard", "express"]),
    name: z.string().min(1),
    active: z.boolean(),
    price_minor: z.number().int().nonnegative().nullable(),
    min_days: z.number().int().min(1).max(90),
    max_days: z.number().int().min(1).max(90),
  })
  .refine((v) => v.max_days >= v.min_days, "O prazo máximo deve ser maior ou igual ao mínimo.")
  .refine((v) => !v.active || v.price_minor !== null, "Defina um preço antes de ativar.");
export const bannerSizes = { small: 96, medium: 160, large: 240 } as const;
export const adminSections = [
  "overview",
  "orders",
  "payments",
  "integrations",
  "shipping",
  "customization",
  "settings",
] as const;
export type AdminSection = (typeof adminSections)[number];
export const sectionNames: Record<AdminSection, string> = {
  overview: "Visão geral",
  orders: "Pedidos",
  payments: "Pagamentos",
  integrations: "Integrações",
  shipping: "Configurações de frete",
  customization: "Personalização do checkout",
  settings: "Configurações gerais",
};
