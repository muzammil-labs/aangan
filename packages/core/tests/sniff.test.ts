import { describe, expect, it } from "vitest";
import { sniffDocument } from "../src/documents/sniff";

const b = (...n: number[]) => new Uint8Array(n);

describe("sniffDocument", () => {
  it("recognises PDF, PNG and JPEG by content", () => {
    expect(sniffDocument(b(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31))).toBe("application/pdf");
    expect(sniffDocument(b(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe("image/png");
    expect(sniffDocument(b(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
  });
  it("rejects everything else, including executables and scripts renamed to .pdf", () => {
    expect(sniffDocument(b(0x4d, 0x5a, 0x90, 0x00))).toBeNull(); // Windows executable
    expect(sniffDocument(new TextEncoder().encode("<script>alert(1)</script>"))).toBeNull();
    expect(sniffDocument(new TextEncoder().encode("PK\u0003\u0004"))).toBeNull(); // zip / docx
    expect(sniffDocument(b())).toBeNull();
    expect(sniffDocument(b(0x25, 0x50))).toBeNull(); // truncated
  });
});
