declare module "pdf-parse/lib/pdf-parse.js" {
  interface PdfParseResult {
    numpages: number;
    text: string;
  }
  function pdfParse(dataBuffer: Buffer | Uint8Array): Promise<PdfParseResult>;
  export default pdfParse;
}
