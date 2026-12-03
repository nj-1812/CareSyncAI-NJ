import React, { useMemo, useState } from "react";
import { Database, Download, Search, Syringe, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { CLINICAL_PROFILES, generateCareSyncCohort, downloadCSV, type CareSyncRow } from "../utils/caresync_generator";
import { classifyHeartRate, classifyRespiratoryRate, classifySpO2, classifySystolic, classifyTemperature, type VitalStatus } from "../shared/clinical";

interface Bed {
  id: string;
  name: string;
  ward: string;
}

interface CohortExplorerProps {
  beds: Bed[];
  /** Streams the selected synthetic record into a live bedside monitor. */
  onInject: (row: CareSyncRow, bedId: string, seed: number) => void;
}

const PAGE_SIZE = 12;
const SIZES = [1000, 5000, 15000];

const statusClass: Record<VitalStatus, string> = {
  normal: "text-emerald-700",
  warning: "text-amber-600 font-semibold",
  critical: "text-red-600 font-bold"
};

export function CohortExplorer({ beds, onInject }: CohortExplorerProps) {
  const [size, setSize] = useState(15000);
  const [seed, setSeed] = useState(42);
  const [seedInput, setSeedInput] = useState("42");
  const [search, setSearch] = useState("");
  const [profile, setProfile] = useState("All");
  const [artifact, setArtifact] = useState<"All" | "Yes" | "No">("All");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bedId, setBedId] = useState(beds[0]?.id || "");
  const [injected, setInjected] = useState<string | null>(null);

  // Generated on demand (only when this view is opened) and cached per size/seed.
  const cohort = useMemo(() => generateCareSyncCohort(size, seed), [size, seed]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cohort.filter(r => {
      if (profile !== "All" && r.Clinical_Condition_Profile !== profile) return false;
      if (artifact === "Yes" && r.Sensor_Artifact_Flag !== 1) return false;
      if (artifact === "No" && r.Sensor_Artifact_Flag !== 0) return false;
      if (q && !r.Patient_ID.toLowerCase().includes(q) && !r.Reported_Symptoms.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [cohort, search, profile, artifact]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selected = cohort.find(r => r.Patient_ID === selectedId) || null;

  const applySeed = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number.parseInt(seedInput, 10);
    if (Number.isFinite(n) && n > 0) {
      setSeed(n);
      setPage(1);
      setSelectedId(null);
    } else {
      setSeedInput(String(seed));
    }
  };

  return (
    <div className="bg-white border border-[#EEF4FB] rounded-2xl p-5 shadow-sm text-med-text-prim flex flex-col gap-4">
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-med-bg-sec pb-2">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-med-primary" />
          <h3 className="text-xs uppercase font-bold text-med-primary tracking-wide">
            Synthetic Patient Cohort ({cohort.length.toLocaleString()} records, seed {seed})
          </h3>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <label className="text-[10px] uppercase font-bold text-[#475569]" htmlFor="cohort-size">Size</label>
          <select
            id="cohort-size"
            value={size}
            onChange={e => {
              setSize(Number(e.target.value));
              setPage(1);
              setSelectedId(null);
            }}
            className="bg-white border border-med-primary/15 rounded p-1 text-[11px]"
          >
            {SIZES.map(s => (
              <option key={s} value={s}>{s.toLocaleString()}</option>
            ))}
          </select>
          <form onSubmit={applySeed} className="flex items-center gap-1">
            <label className="text-[10px] uppercase font-bold text-[#475569]" htmlFor="cohort-seed">Seed</label>
            <input
              id="cohort-seed"
              inputMode="numeric"
              value={seedInput}
              onChange={e => setSeedInput(e.target.value.replace(/[^0-9]/g, ""))}
              className="w-16 bg-white border border-med-primary/15 rounded p-1 text-[11px] select-text"
            />
            <button type="submit" className="p-1 rounded border border-med-primary/15 hover:bg-med-bg-sec cursor-pointer" aria-label="Regenerate cohort with this seed" title="Regenerate">
              <RefreshCw className="h-3.5 w-3.5 text-med-primary" />
            </button>
          </form>
          <button
            type="button"
            onClick={() => downloadCSV(filtered, `caresync_cohort_seed${seed}_${filtered.length}.csv`)}
            disabled={filtered.length === 0}
            className="flex items-center gap-1 px-2.5 py-1 rounded border border-med-primary/20 text-[11px] font-semibold text-med-primary hover:bg-med-bg-sec disabled:opacity-40 cursor-pointer"
            title="Download the filtered records as CSV"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV ({filtered.length.toLocaleString()})
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <label htmlFor="cohort-search" className="sr-only">Search by patient ID or symptom</label>
          <input
            id="cohort-search"
            value={search}
            onChange={e => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search ID or symptom…"
            className="w-full pl-7 pr-2 py-1.5 border border-med-primary/15 rounded text-xs select-text"
          />
        </div>
        <select
          aria-label="Filter by clinical profile"
          value={profile}
          onChange={e => {
            setProfile(e.target.value);
            setPage(1);
          }}
          className="border border-med-primary/15 rounded p-1.5 text-xs bg-white"
        >
          <option value="All">All profiles</option>
          {Object.keys(CLINICAL_PROFILES).map(p => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <select
          aria-label="Filter by sensor artifact flag"
          value={artifact}
          onChange={e => {
            setArtifact(e.target.value as "All" | "Yes" | "No");
            setPage(1);
          }}
          className="border border-med-primary/15 rounded p-1.5 text-xs bg-white"
        >
          <option value="All">Artifact: any</option>
          <option value="Yes">Artifact: flagged</option>
          <option value="No">Artifact: clean</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto border border-slate-100 rounded-lg">
        <table className="min-w-full text-[11px]">
          <thead className="bg-[#EEF4FB] text-med-primary uppercase text-[10px]">
            <tr>
              <th className="px-2 py-2 text-left">ID</th>
              <th className="px-2 py-2 text-left">Profile</th>
              <th className="px-2 py-2 text-right">HR</th>
              <th className="px-2 py-2 text-right">SpO₂</th>
              <th className="px-2 py-2 text-right">RR</th>
              <th className="px-2 py-2 text-right">SBP</th>
              <th className="px-2 py-2 text-right">Temp</th>
              <th className="px-2 py-2 text-center">Artifact</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-2 py-6 text-center text-slate-500">No records match these filters.</td>
              </tr>
            ) : (
              rows.map(r => (
                <tr
                  key={r.Patient_ID}
                  onClick={() => setSelectedId(r.Patient_ID)}
                  onKeyDown={e => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(r.Patient_ID);
                    }
                  }}
                  tabIndex={0}
                  aria-selected={selectedId === r.Patient_ID}
                  className={`border-t border-slate-100 cursor-pointer hover:bg-slate-50 focus:outline-none focus-visible:bg-[#EEF4FB] ${
                    selectedId === r.Patient_ID ? "bg-[#EEF4FB]" : ""
                  }`}
                >
                  <td className="px-2 py-1.5 font-mono">{r.Patient_ID}</td>
                  <td className="px-2 py-1.5">{r.Clinical_Condition_Profile}</td>
                  <td className={`px-2 py-1.5 text-right font-mono ${statusClass[classifyHeartRate(r.Heart_Rate_BPM)]}`}>{r.Heart_Rate_BPM}</td>
                  <td className={`px-2 py-1.5 text-right font-mono ${statusClass[classifySpO2(r.SpO2_Percentage)]}`}>{r.SpO2_Percentage}</td>
                  <td className={`px-2 py-1.5 text-right font-mono ${statusClass[classifyRespiratoryRate(r.Respiratory_Rate_BPM)]}`}>{r.Respiratory_Rate_BPM}</td>
                  <td className={`px-2 py-1.5 text-right font-mono ${statusClass[classifySystolic(r.Systolic_BP_mmHg)]}`}>{r.Systolic_BP_mmHg}</td>
                  <td className={`px-2 py-1.5 text-right font-mono ${statusClass[classifyTemperature(r.Body_Temperature_C)]}`}>{r.Body_Temperature_C.toFixed(1)}</td>
                  <td className="px-2 py-1.5 text-center">{r.Sensor_Artifact_Flag === 1 ? "⚠︎" : "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-[11px] text-slate-600">
        <span>
          {filtered.length === 0
            ? "0 records"
            : `${((currentPage - 1) * PAGE_SIZE + 1).toLocaleString()}–${Math.min(currentPage * PAGE_SIZE, filtered.length).toLocaleString()} of ${filtered.length.toLocaleString()}`}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            aria-label="Previous page"
            className="p-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="px-2">
            Page {currentPage} / {pageCount}
          </span>
          <button
            type="button"
            onClick={() => setPage(Math.min(pageCount, currentPage + 1))}
            disabled={currentPage >= pageCount}
            aria-label="Next page"
            className="p-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Inject selected record */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 bg-med-bg-sec border border-slate-100 rounded-lg p-3">
        <div className="flex-1 text-[11px] text-slate-700">
          {selected ? (
            <>
              <strong className="font-mono">{selected.Patient_ID}</strong> — {selected.Clinical_Condition_Profile}. Symptoms: {selected.Reported_Symptoms}.
            </>
          ) : (
            "Select a record above to stream it into a bedside monitor."
          )}
        </div>
        <label className="sr-only" htmlFor="cohort-target-bed">Target bed</label>
        <select
          id="cohort-target-bed"
          value={bedId}
          onChange={e => setBedId(e.target.value)}
          className="border border-med-primary/15 rounded p-1.5 text-xs bg-white"
        >
          {beds.map(b => (
            <option key={b.id} value={b.id}>
              {b.id} · {b.name.split(" (Sim:")[0]} ({b.ward})
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!selected || !bedId}
          onClick={() => {
            if (!selected) return;
            onInject(selected, bedId, seed);
            setInjected(`${selected.Patient_ID} → ${bedId}`);
            setTimeout(() => setInjected(null), 4000);
          }}
          className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-med-primary text-white text-xs font-semibold hover:bg-med-secondary disabled:opacity-40 cursor-pointer"
        >
          <Syringe className="h-3.5 w-3.5" /> Inject into bed
        </button>
      </div>
      {injected && (
        <p role="status" className="text-[11px] text-emerald-700">
          Streaming {injected}. The monitor grid and alarms now use this record's vitals.
        </p>
      )}
    </div>
  );
}
