import { describe, expect, it } from "vitest";
import { matchSubmissions, parseStatement } from "../src/payments/statement";

const SEPARATE = `Lakeview Residents Welfare Association
Account No: XXXXXX1234,,,,,
Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
05/10/26,"UPI-RAVI KUMAR-9876543210@ybl-428100000004-Maintenance",0000428100000004,05/10/26,,"4,125.00","1,20,000.00"
05/10/26,NEFT DR-ELECTRICITY BOARD,N123,05/10/26,"38,500.00",,"81,500.00"
06/10/26,"UPI/428100000025/Flat A-701, Oct dues",428100000025,06/10/26,,"4,125.00","85,625.00"
07/10/26,"IMPS-ASHA-999911112222-rent",999911112222,07/10/26,,"2,750.00","88,375.00"
`;

describe("parseStatement", () => {
  it("finds the header below the bank's address lines and keeps only credits", () => {
    const r = parseStatement(SEPARATE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.entries.map((e) => e.amountPaise)).toEqual([412500, 412500, 275000]);
    expect(r.entries[0]!.text).toContain("428100000004");
    expect(r.entries[0]!.date).toBe("05/10/26");
  });

  it("reads one Amount column with a Dr/Cr column, and a trailing Cr marker", () => {
    const a = parseStatement('Txn Date,Description,Amount,Dr/Cr\n01-10-2026,UPI 111122223333 A-101,"3,125.00",CR\n02-10-2026,Bill pay,"500.00",DR\n');
    expect(a.ok && a.entries.map((e) => e.amountPaise)).toEqual([312500]);
    const b = parseStatement("Date,Particulars,Amount\n01/10/26,UPI 111122223333,3125.00 Cr\n02/10/26,Fee,100.00 Dr\n");
    expect(b.ok && b.entries).toHaveLength(1);
  });

  it("says so when it can't recognise the layout", () => {
    expect(parseStatement("hello,world\n1,2\n")).toMatchObject({ ok: false });
  });
});

describe("matchSubmissions", () => {
  const entries = (() => {
    const r = parseStatement(SEPARATE);
    return r.ok ? r.entries : [];
  })();

  it("matches by UTR inside the narration or reference, including longer padded references", () => {
    const res = matchSubmissions(entries, [
      { id: "a", utr: "428100000004", amountPaise: 412500 },
      { id: "b", utr: "428100000025", amountPaise: 412500 },
    ]);
    expect(res.map((r) => r.status)).toEqual(["match", "match"]);
  });

  it("flags a different amount, and a UTR that isn't on the statement", () => {
    const res = matchSubmissions(entries, [
      { id: "c", utr: "999911112222", amountPaise: 300000 },
      { id: "d", utr: "555566667777", amountPaise: 100 },
    ]);
    expect(res[0]).toMatchObject({ status: "amount_differs", statementAmountPaise: 275000 });
    expect(res[1]).toMatchObject({ status: "not_found" });
  });

  it("uses each bank row only once", () => {
    const res = matchSubmissions(entries, [
      { id: "e", utr: "428100000004", amountPaise: 412500 },
      { id: "f", utr: "428100000004", amountPaise: 412500 },
    ]);
    expect(res.map((r) => r.status)).toEqual(["match", "not_found"]);
  });
});
