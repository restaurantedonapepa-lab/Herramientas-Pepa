import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

export interface CatalogProductRow {
  id: string;
  title: string;
  description: string;
  availability: "in stock" | "out of stock";
  condition: "new";
  price: string;
  link: string;
  image_link: string;
  brand: string;
  product_type: string;
  google_product_category: string;
}

export interface CatalogQueryOptions {
  priceMode: "menu" | "delivery";
  excludeAlcohol: boolean;
  includeWithoutImage: boolean;
  baseUrl: string;
}

const ALCOHOL_PATTERN =
  /\b(cerveza|cervezas|club colombia|aguardiente|ron|whisky|whiskey|vino|vinos|licor|licores|poker|aguila|águila|costeña|corona|heineken|bbc|michelada|tequila|vodka|ginebra|brandy|smirnoff)\b/i;

const CSV_HEADERS: (keyof CatalogProductRow)[] = [
  "id",
  "title",
  "description",
  "availability",
  "condition",
  "price",
  "link",
  "image_link",
  "brand",
  "product_type",
  "google_product_category",
];

function getFirebaseConfig(): {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
} {
  const candidates = [
    path.join(process.cwd(), "firebase-applet-config.json"),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "firebase-applet-config.json"),
  ];

  for (const configPath of candidates) {
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      return {
        projectId: parsed.projectId,
        apiKey: parsed.apiKey,
        firestoreDatabaseId: parsed.firestoreDatabaseId || "(default)",
      };
    }
  }

  throw new Error("No se encontró firebase-applet-config.json en el servidor.");
}

function getFirestoreNumber(field: any): number {
  if (!field) return 0;
  if (field.integerValue !== undefined) return Number(field.integerValue) || 0;
  if (field.doubleValue !== undefined) return Number(field.doubleValue) || 0;
  return 0;
}

function buildProductSlug(name: string, existingSlug?: string): string {
  const base =
    existingSlug && existingSlug.trim()
      ? existingSlug.trim()
      : name
          .toLowerCase()
          .trim()
          .replace(/ /g, "-")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
  return encodeURIComponent(base);
}

function escapeCsv(value: string): string {
  const clean = value.replace(/\r?\n/g, " ").trim();
  if (/[",]/.test(clean)) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function resolveRequestBaseUrl(headers: Record<string, any>, fallbackHost?: string): string {
  const forwardedHostRaw = headers["x-forwarded-host"];
  const forwardedHost = Array.isArray(forwardedHostRaw)
    ? forwardedHostRaw[0]
    : typeof forwardedHostRaw === "string"
      ? forwardedHostRaw.split(",")[0]?.trim()
      : undefined;
  const hostHeader = headers["host"];
  const host = forwardedHost || hostHeader || fallbackHost || "localhost:3000";
  const isLocal = host.includes("localhost") || host.startsWith("127.0.0.1");
  const proto = isLocal ? "http" : "https";
  return `${proto}://${host}`;
}

export async function buildMetaCatalogRows(options: CatalogQueryOptions): Promise<CatalogProductRow[]> {
  const cfg = getFirebaseConfig();
  const queryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:runQuery?key=${encodeURIComponent(
    cfg.apiKey
  )}`;

  const response = await fetch(queryUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "products" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "active" },
            op: "EQUAL",
            value: { booleanValue: true },
          },
        },
        limit: 500,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Firestore query failed (${response.status}): ${errorText}`);
  }

  const resultRows: any[] = await response.json();
  const items: CatalogProductRow[] = [];

  for (const row of resultRows) {
    const doc = row?.document;
    if (!doc || !doc.fields) continue;

    const fields = doc.fields;
    const id = String(doc.name || "").split("/").pop() || "";
    const name = String(fields.name?.stringValue || "").trim();
    const category = String(fields.category?.stringValue || "Restaurante").trim();
    const rawDescription = String(fields.description?.stringValue || "").trim();
    const imageId = String(fields.imageId?.stringValue || "").trim();
    const slug = String(fields.slug?.stringValue || "").trim();
    const basePrice = getFirestoreNumber(fields.price);
    const packagingPrice = getFirestoreNumber(fields.packagingPrice);
    const finalPrice = Math.round(
      options.priceMode === "delivery" ? basePrice + packagingPrice : basePrice
    );

    if (!id || !name || finalPrice <= 0) continue;
    if (!options.includeWithoutImage && !imageId) continue;
    if (options.excludeAlcohol && (ALCOHOL_PATTERN.test(name) || ALCOHOL_PATTERN.test(category))) {
      continue;
    }

    const imageLink = imageId
      ? imageId.startsWith("http")
        ? imageId
        : `https://lh3.googleusercontent.com/d/${imageId}=w1000`
      : "";

    const description =
      rawDescription ||
      `${name} (${category}) preparado fresco en Restaurante Doña Pepa. Disponible para pedido.`;

    items.push({
      id,
      title: name.slice(0, 200),
      description: description.slice(0, 9999),
      availability: "in stock",
      condition: "new",
      price: `${finalPrice} COP`,
      link: `${options.baseUrl}/${buildProductSlug(name, slug)}`,
      image_link: imageLink,
      brand: "Restaurante Doña Pepa",
      product_type: category,
      google_product_category: "Food, Beverages & Tobacco > Food Items",
    });
  }

  return items.sort((a, b) => a.title.localeCompare(b.title, "es"));
}

export function serializeMetaCatalogCsv(items: CatalogProductRow[]): string {
  const lines = [
    CSV_HEADERS.join(","),
    ...items.map((item) => CSV_HEADERS.map((h) => escapeCsv(item[h])).join(",")),
  ];
  return "\uFEFF" + lines.join("\r\n");
}

export function serializeMetaCatalogXml(items: CatalogProductRow[], baseUrl: string): string {
  const xmlItems = items
    .map(
      (item) => `    <item>
      <g:id>${escapeXml(item.id)}</g:id>
      <g:title>${escapeXml(item.title)}</g:title>
      <g:description>${escapeXml(item.description)}</g:description>
      <g:availability>${escapeXml(item.availability)}</g:availability>
      <g:condition>${escapeXml(item.condition)}</g:condition>
      <g:price>${escapeXml(item.price)}</g:price>
      <g:link>${escapeXml(item.link)}</g:link>
      <g:image_link>${escapeXml(item.image_link)}</g:image_link>
      <g:brand>${escapeXml(item.brand)}</g:brand>
      <g:product_type>${escapeXml(item.product_type)}</g:product_type>
      <g:google_product_category>${escapeXml(item.google_product_category)}</g:google_product_category>
    </item>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>Catálogo Restaurante Doña Pepa</title>
    <link>${escapeXml(baseUrl)}</link>
    <description>Menú actualizado de Restaurante Doña Pepa para Meta Commerce Manager y WhatsApp Business</description>
${xmlItems}
  </channel>
</rss>`;
}

// Vercel Serverless Function handler
export default async function handler(req: any, res: any) {
  try {
    const reqUrl = new URL(req.url || "/api/meta-catalog", "https://localhost");
    const getParam = (key: string): string | undefined => {
      const fromQuery = req.query?.[key];
      if (typeof fromQuery === "string") return fromQuery;
      if (Array.isArray(fromQuery)) return fromQuery[0];
      return reqUrl.searchParams.get(key) || undefined;
    };

    const format = getParam("format") === "xml" ? "xml" : "csv";
    const priceMode = getParam("priceMode") === "delivery" ? "delivery" : "menu";
    const excludeAlcohol = getParam("excludeAlcohol") === "1" || getParam("excludeAlcohol") === "true";
    const includeWithoutImage =
      getParam("includeWithoutImage") === "1" || getParam("includeWithoutImage") === "true";

    const baseUrl = resolveRequestBaseUrl(req.headers || {});
    const items = await buildMetaCatalogRows({
      priceMode,
      excludeAlcohol,
      includeWithoutImage,
      baseUrl,
    });

    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");

    if (format === "xml") {
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Content-Disposition", 'inline; filename="meta-catalog-dona-pepa.xml"');
      res.status(200).send(serializeMetaCatalogXml(items, baseUrl));
      return;
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'inline; filename="meta-catalog-dona-pepa.csv"');
    res.status(200).send(serializeMetaCatalogCsv(items));
  } catch (error: any) {
    console.error("Meta catalog serverless error:", error);
    res.status(500).json({
      error: "No se pudo generar el feed de Meta",
      details: error?.message || "Error interno",
    });
  }
}
