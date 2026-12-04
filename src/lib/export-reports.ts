import { downloadCsv } from "./fishreo-types";

export function downloadExcelReport(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number>>,
): void {
  const xmlEscape = (val: string | number): string =>
    String(val ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  const safeSheet = xmlEscape(sheetName.slice(0, 31));
  const headerCells = headers
    .map((h) => `<Cell ss:StyleID="header"><Data ss:Type="String">${xmlEscape(h)}</Data></Cell>`)
    .join("");

  const bodyRows = rows
    .map((row) => {
      const cells = row
        .map((val) => {
          const isNum = typeof val === "number" && Number.isFinite(val);
          const type = isNum ? "Number" : "String";
          return `<Cell><Data ss:Type="${type}">${xmlEscape(val)}</Data></Cell>`;
        })
        .join("");
      return `<Row>${cells}</Row>`;
    })
    .join("");

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="header">
   <Font ss:Bold="1"/>
   <Interior ss:Color="#E6F2F8" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${safeSheet}">
  <Table>
   <Row>${headerCells}</Row>
   ${bodyRows}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename.endsWith(".xls") ? filename : `${filename}.xls`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function exportCsvReport(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>,
): void {
  downloadCsv(filename.endsWith(".csv") ? filename : `${filename}.csv`, headers, rows);
}

export function printPdfReport(): void {
  if (typeof window !== "undefined") {
    window.print();
  }
}
