import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { InvoicePdfData, InvoicePdfParty } from "@/lib/domain/invoice-pdf";


const BORDER_COLOR = "#d4d4d8";
const MUTED_COLOR = "#52525b";
const TEXT_COLOR = "#18181b";

const BODY_FONT_SIZE = 9;
const BODY_LINE_HEIGHT = { fontSize: BODY_FONT_SIZE, lineHeight: 1.35 };

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 56,
    paddingHorizontal: 40,
    fontFamily: "Helvetica",
    fontSize: BODY_FONT_SIZE,
    color: TEXT_COLOR,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 24,
  },
  title: { fontSize: 20, fontFamily: "Helvetica-Bold" },
  number: { fontSize: 12, marginTop: 4 },
  meta: { alignItems: "flex-end" },
  metaRow: { flexDirection: "row", marginBottom: 2 },
  metaLabel: { color: MUTED_COLOR, marginRight: 6 },
  statusPaid: {
    marginTop: 4,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: TEXT_COLOR,
    fontFamily: "Helvetica-Bold",
  },
  parties: { flexDirection: "row", marginBottom: 24 },
  party: { flex: 1, paddingRight: 16 },
  bodyText: BODY_LINE_HEIGHT,
  partyHeading: {
    color: MUTED_COLOR,
    fontSize: 8,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  partyName: { fontFamily: "Helvetica-Bold", fontSize: 10, marginBottom: 2 },
  tableHeader: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: TEXT_COLOR,
    paddingBottom: 4,
    marginBottom: 2,
    fontFamily: "Helvetica-Bold",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: BORDER_COLOR,
    paddingVertical: 4,
  },
  colDescription: { flex: 1, paddingRight: 8, ...BODY_LINE_HEIGHT },
  colQuantity: { width: 60, textAlign: "right" },
  colUnitPrice: { width: 80, textAlign: "right" },
  colVat: { width: 44, textAlign: "right" },
  colBase: { width: 80, textAlign: "right" },
  totals: { marginTop: 16, marginLeft: "auto", width: 240 },
  totalsRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  totalsLabel: { color: MUTED_COLOR, paddingRight: 8 },
  grandTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: TEXT_COLOR,
    marginTop: 4,
    paddingTop: 6,
    fontSize: 12,
    fontFamily: "Helvetica-Bold",
  },
  notes: { marginTop: 24 },
  notesHeading: { color: MUTED_COLOR, fontSize: 8, textTransform: "uppercase", marginBottom: 4 },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    color: MUTED_COLOR,
    fontSize: 8,
  },
});

export function InvoicePdfDocument({ data }: { data: InvoicePdfData }) {
  return (
    <Document title={data.title} language="es" creator="facturacion-ia" producer="facturacion-ia">
      <Page size="A4" style={styles.page}>
        <View style={styles.footer} fixed>
          <Text>{data.title}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>

        <InvoiceHeader data={data} />

        <View style={styles.parties}>
          <PartyBlock heading="Emisor" party={data.issuer} />
          <PartyBlock heading="Cliente" party={data.client} />
        </View>

        <LinesTable lines={data.lines} />

        <TotalsBlock totals={data.totals} />

        {data.notes !== null && (
          <View style={styles.notes} wrap={false}>
            <Text style={styles.notesHeading}>Notas</Text>
            <Text style={styles.bodyText}>{data.notes}</Text>
          </View>
        )}
      </Page>
    </Document>
  );
}

function InvoiceHeader({ data }: { data: InvoicePdfData }) {
  return (
    <View style={styles.header}>
      <View>
        <Text style={styles.title}>Factura</Text>
        <Text style={styles.number}>Nº {data.number}</Text>
      </View>
      <View style={styles.meta}>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Fecha de emisión</Text>
          <Text>{data.issueDate}</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Vencimiento</Text>
          <Text>{data.dueDate}</Text>
        </View>
        {data.status === "paid" && <Text style={styles.statusPaid}>{data.statusLabel}</Text>}
      </View>
    </View>
  );
}

function PartyBlock({ heading, party }: { heading: string; party: InvoicePdfParty }) {
  return (
    <View style={styles.party}>
      <Text style={styles.partyHeading}>{heading}</Text>
      <Text style={styles.partyName}>{party.name}</Text>
      <Text style={styles.bodyText}>NIF/CIF: {party.taxId}</Text>
      <Text style={styles.bodyText}>{party.address}</Text>
      {party.email !== null && <Text style={styles.bodyText}>{party.email}</Text>}
      {party.phone !== null && <Text style={styles.bodyText}>Tel.: {party.phone}</Text>}
    </View>
  );
}

function LinesTable({ lines }: { lines: InvoicePdfData["lines"] }) {
  return (
    <View>
      {/* "fixed" repite la cabecera de la tabla en cada página cuando hay muchas líneas. */}
      <View style={styles.tableHeader} fixed>
        <Text style={styles.colDescription}>Descripción</Text>
        <Text style={styles.colQuantity}>Cantidad</Text>
        <Text style={styles.colUnitPrice}>Precio unitario</Text>
        <Text style={styles.colVat}>IVA</Text>
        <Text style={styles.colBase}>Base</Text>
      </View>
      {lines.map((line, index) => (
        <View key={index} style={styles.tableRow} wrap={false}>
          <Text style={styles.colDescription}>{line.description}</Text>
          <Text style={styles.colQuantity}>{line.quantity}</Text>
          <Text style={styles.colUnitPrice}>{line.unitPrice}</Text>
          <Text style={styles.colVat}>{line.vatRate}</Text>
          <Text style={styles.colBase}>{line.base}</Text>
        </View>
      ))}
    </View>
  );
}

function TotalsBlock({ totals }: { totals: InvoicePdfData["totals"] }) {
  return (
    <View style={styles.totals} wrap={false}>
      <TotalsRow label="Base imponible" value={totals.subtotal} />
      {totals.vatBreakdown === null ? (
        <TotalsRow label="IVA" value={totals.vatTotal} />
      ) : (
        totals.vatBreakdown.map((row) => (
          <TotalsRow key={row.vatRate} label={`IVA ${row.vatRate} (sobre ${row.base})`} value={row.vat} />
        ))
      )}
      {totals.irpf !== null && (
        <TotalsRow label={`IRPF ${totals.irpf.rate}`} value={totals.irpf.amount} />
      )}
      <View style={styles.grandTotalRow}>
        <Text>Total</Text>
        <Text>{totals.total}</Text>
      </View>
    </View>
  );
}

function TotalsRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.totalsRow}>
      <Text style={styles.totalsLabel}>{label}</Text>
      <Text>{value}</Text>
    </View>
  );
}

export function renderInvoicePdf(data: InvoicePdfData): Promise<Buffer> {
  return renderToBuffer(<InvoicePdfDocument data={data} />);
}
