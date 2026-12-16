import { useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./Component.module.css";

type Status = "Paid" | "Pending" | "Overdue";
type Invoice = {
  id: string;
  vendor: string;
  issued: string;
  due: string;
  amount: number;
  status: Status;
};

const INVOICES: Invoice[] = [
  { id: "INV-2041", vendor: "Northwind Cloud", issued: "2026-10-02", due: "2026-11-01", amount: 12480.5, status: "Paid" },
  { id: "INV-2042", vendor: "Acme Logistics", issued: "2026-10-09", due: "2026-11-08", amount: 3920.0, status: "Overdue" },
  { id: "INV-2043", vendor: "Globex Legal", issued: "2026-10-15", due: "2026-11-14", amount: 8750.25, status: "Pending" },
  { id: "INV-2044", vendor: "Northwind Cloud", issued: "2026-11-02", due: "2026-12-02", amount: 13105.0, status: "Pending" },
  { id: "INV-2045", vendor: "Initech Software", issued: "2026-11-11", due: "2026-12-11", amount: 642.99, status: "Paid" },
  { id: "INV-2046", vendor: "Acme Logistics", issued: "2026-11-20", due: "2026-12-20", amount: 5210.75, status: "Overdue" },
];

const STATUSES = ["All", "Paid", "Pending", "Overdue"] as const;
const PAGE_SIZE = 4;
const VENDORS = Array.from(new Set(INVOICES.map((i) => i.vendor))).sort();

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function csvEscape(v: string | number) {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function Component() {
  const uid = useId();
  const [vendorText, setVendorText] = useState("");
  const [vendorOpen, setVendorOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("All");
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState("");
  const comboRef = useRef<HTMLDivElement>(null);

  const options = useMemo(() => {
    const q = vendorText.trim().toLowerCase();
    return VENDORS.filter((v) => v.toLowerCase().includes(q));
  }, [vendorText]);

  const filtered = useMemo(() => {
    const q = vendorText.trim().toLowerCase();
    return INVOICES.filter(
      (i) => (!q || i.vendor.toLowerCase().includes(q)) && (status === "All" || i.status === status)
    );
  }, [vendorText, status]);

  const total = filtered.reduce((s, i) => s + i.amount, 0);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (comboRef.current && !comboRef.current.contains(e.target as Node)) setVendorOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const pickVendor = (v: string) => {
    setVendorText(v);
    setVendorOpen(false);
    setActiveIdx(-1);
    setPage(1);
  };

  const onComboKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setVendorOpen(true);
      setActiveIdx((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && vendorOpen && activeIdx >= 0 && options[activeIdx]) {
      e.preventDefault();
      pickVendor(options[activeIdx]);
    } else if (e.key === "Escape") {
      setVendorOpen(false);
    }
  };

  const exportCsv = () => {
    const header = ["Invoice", "Vendor", "Issued", "Due", "Amount (USD)", "Status"];
    const lines = filtered.map((i) =>
      [i.id, i.vendor, i.issued, i.due, i.amount.toFixed(2), i.status].map(csvEscape).join(",")
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "invoices.csv";
    a.click();
    URL.revokeObjectURL(url);
    setToast(`Exported ${filtered.length} invoice${filtered.length === 1 ? "" : "s"} to CSV`);
  };

  const vId = `${uid}-vendor`;
  const sId = `${uid}-status`;
  const listId = `${uid}-list`;

  return (
    <section className={styles.panel} aria-labelledby={`${uid}-title`}>
      <header className={styles.header}>
        <h2 id={`${uid}-title`} className={styles.title}>Billing Invoice Ledger</h2>
        <button type="button" className={styles.secondary} onClick={exportCsv} disabled={filtered.length === 0}>
          <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 2v8M4.5 7 8 10.5 11.5 7M2.5 13.5h11" />
          </svg>
          Export CSV
        </button>
      </header>

      <div className={styles.filters}>
        <div className={styles.field} ref={comboRef}>
          <label htmlFor={vId} className={styles.label}>Vendor</label>
          <div className={styles.comboWrap}>
            <input
              id={vId}
              className={styles.input}
              role="combobox"
              aria-expanded={vendorOpen}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={activeIdx >= 0 ? `${uid}-opt-${activeIdx}` : undefined}
              autoComplete="off"
              placeholder="Search vendors"
              value={vendorText}
              onChange={(e) => {
                setVendorText(e.target.value);
                setVendorOpen(true);
                setActiveIdx(-1);
                setPage(1);
              }}
              onFocus={() => setVendorOpen(true)}
              onKeyDown={onComboKey}
            />
            {vendorText && (
              <button type="button" className={styles.clear} aria-label="Clear vendor filter" onClick={() => pickVendor("")}>
                <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <path d="m4 4 8 8M12 4l-8 8" />
                </svg>
              </button>
            )}
            {vendorOpen && (
              <ul id={listId} role="listbox" aria-label="Vendors" className={styles.listbox}>
                {options.length === 0 && <li className={styles.noOpt} role="presentation">No matching vendors</li>}
                {options.map((v, idx) => (
                  <li
                    key={v}
                    id={`${uid}-opt-${idx}`}
                    role="option"
                    aria-selected={idx === activeIdx}
                    className={`${styles.option} ${idx === activeIdx ? styles.optionActive : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pickVendor(v)}
                  >
                    {v}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor={sId} className={styles.label}>Status</label>
          <select
            id={sId}
            className={styles.input}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as (typeof STATUSES)[number]);
              setPage(1);
            }}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      <div className={styles.summary} role="status" aria-live="polite">
        <span>
          <span className={styles.num}>{filtered.length}</span> invoice{filtered.length === 1 ? "" : "s"}
        </span>
        <span>
          Filtered total <strong className={styles.num}>{usd.format(total)}</strong>
        </span>
      </div>

      <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Invoices table, scrollable">
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Invoice</th>
              <th scope="col">Vendor</th>
              <th scope="col">Due</th>
              <th scope="col" className={styles.right}>Amount</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className={styles.empty}>No invoices match these filters.</td>
              </tr>
            )}
            {rows.map((i) => (
              <tr key={i.id}>
                <td className={styles.num}>{i.id}</td>
                <td>{i.vendor}</td>
                <td className={styles.num}>{i.due}</td>
                <td className={`${styles.right} ${styles.num}`}>{usd.format(i.amount)}</td>
                <td>
                  <span className={`${styles.badge} ${styles[`badge${i.status}`]}`}>{i.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav className={styles.pager} aria-label="Pagination">
        <span className={styles.pageInfo}>
          Page <span className={styles.num}>{safePage}</span> of <span className={styles.num}>{pageCount}</span>
        </span>
        <div className={styles.pagerBtns}>
          <button type="button" className={styles.pageBtn} onClick={() => setPage(safePage - 1)} disabled={safePage <= 1} aria-label="Previous page">
            <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m10 3-5 5 5 5" />
            </svg>
          </button>
          <button type="button" className={styles.pageBtn} onClick={() => setPage(safePage + 1)} disabled={safePage >= pageCount} aria-label="Next page">
            <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 3 5 5-5 5" />
            </svg>
          </button>
        </div>
      </nav>

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && <div className={styles.toast}>{toast}</div>}
      </div>
    </section>
  );
}
