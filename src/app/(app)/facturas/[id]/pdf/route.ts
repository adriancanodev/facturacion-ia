import type { NextRequest } from "next/server";
import { z } from "zod";
import { renderInvoicePdf } from "@/components/invoices/invoice-pdf-document";
import { requireUser } from "@/lib/auth/session";
import { buildInvoicePdfData } from "@/lib/domain/invoice-pdf";

const invoiceIdSchema = z.uuid();

function textResponse(status: number, message: string): Response {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}

const notFoundResponse = () => textResponse(404, "No hemos encontrado esta factura.");

export async function GET(_request: NextRequest, ctx: RouteContext<"/facturas/[id]/pdf">) {
  const { id } = await ctx.params;
  const invoiceId = invoiceIdSchema.safeParse(id);
  if (!invoiceId.success) return notFoundResponse();

  const { supabase } = await requireUser();

  const [invoiceResult, linesResult] = await Promise.all([
    supabase
      .from("invoices")
      .select(
        "number, status, issue_date, due_date, irpf_rate, notes, subtotal, vat_total, irpf_total, total, client_snapshot, issuer_snapshot",
      )
      .eq("id", invoiceId.data)
      .maybeSingle(),
    supabase
      .from("invoice_lines")
      .select("description, quantity, unit_price, vat_rate, base")
      .eq("invoice_id", invoiceId.data)
      .order("position"),
  ]);

  if (invoiceResult.error || linesResult.error) {
    console.error("InvoicePdf: select falló", {
      code: invoiceResult.error?.code ?? linesResult.error?.code,
    });
    return textResponse(500, "No hemos podido generar el PDF. Inténtalo de nuevo en unos segundos.");
  }

  if (!invoiceResult.data) return notFoundResponse();

  const result = buildInvoicePdfData(invoiceResult.data, linesResult.data);
  if (!result.ok) return notFoundResponse();

  const pdf = await renderInvoicePdf(result.data);

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${result.data.fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
