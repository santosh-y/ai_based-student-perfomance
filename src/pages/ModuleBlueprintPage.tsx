import { useEffect, useState } from 'react';
import { ArrowLeft, Layers, Server } from 'lucide-react';
import {
  fetchPredictionContract,
  type FastApiContractSpec,
} from '../services/predictionService';
import { NAVIGATION_ITEMS, type NavRouteId } from '../types/academic';

interface ModuleBlueprintPageProps {
  route: 'about';
  onNavigate: (route: NavRouteId) => void;
}

const MODULE_SPECS: Record<
  'about',
  {
    subtitle: string;
    phaseStatus: string;
    requirements: { label: string; detail: string }[];
  }
> = {
  about: {
    subtitle:
      'System architecture, academic scoring rules, and external Python FastAPI ML contract.',
    phaseStatus: 'System Architecture & FastAPI Contract Reference',
    requirements: [
      {
        label: 'Tech Stack',
        detail:
          'React + TypeScript frontend, Node.js + Express backend, Firebase Authentication, Cloud Firestore, Chart.js, and XLSX.',
      },
      {
        label: 'Semester 1 GPA Policy',
        detail:
          'For Semester 1 students, SGPA and CGPA inputs are hidden and stored as null rather than zero so missing prior GPAs never penalize academic scores.',
      },
      {
        label: 'Secure ML Proxy',
        detail:
          'All external FastAPI requests execute strictly from the Node.js backend using PYTHON_ML_API_URL and PYTHON_ML_API_KEY (never exposed to browser JavaScript).',
      },
      {
        label: 'No Silent Fallback',
        detail:
          'When PYTHON_ML_API_URL is configured, failed, unavailable, or invalid ML predictions return an explicit error status (ML_UNAVAILABLE / ML_ERROR) instead of silently substituting rule-based scoring. Demo Rule-Based Standby runs only when the ML URL is unset.',
      },
      {
        label: 'Transparency Note',
        detail:
          'No fabricated machine-learning accuracy, precision, recall, or F1 metrics are displayed anywhere in the application.',
      },
    ],
  },
};

export function ModuleBlueprintPage({
  route,
  onNavigate,
}: ModuleBlueprintPageProps) {
  const navItem = NAVIGATION_ITEMS.find((i) => i.id === route);
  const spec = MODULE_SPECS[route];
  const [contract, setContract] = useState<FastApiContractSpec | null>(null);

  useEffect(() => {
    let active = true;
    fetchPredictionContract()
      .then((data) => {
        if (active) setContract(data);
      })
      .catch(() => {
        // Non-blocking contract load
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-blue-400">
            {spec.phaseStatus}
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold text-white">
            {navItem?.label}
          </h2>
          <p className="text-sm text-slate-400">{spec.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>
      </div>

      <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 divide-y divide-slate-800/80">
        <div className="px-6 py-4 flex items-center gap-3">
          <Layers className="w-4 h-4 text-purple-400 shrink-0" />
          <h3 className="text-sm font-semibold text-white">
            Module Architecture &amp; Safeguards
          </h3>
        </div>

        {spec.requirements.map((req) => (
          <div
            key={req.label}
            className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6"
          >
            <div className="md:col-span-4 text-sm font-medium text-slate-200">
              {req.label}
            </div>
            <div className="md:col-span-8 text-sm text-slate-400 leading-relaxed">
              {req.detail}
            </div>
          </div>
        ))}
      </section>

      {contract && (
        <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 divide-y divide-slate-800/80">
          <div className="px-6 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Server className="w-4 h-4 text-blue-400 shrink-0" />
              <h3 className="text-sm font-semibold text-white">
                External Python FastAPI ML Contract
              </h3>
            </div>
            <span className="font-mono text-xs text-blue-300">
              v{contract.contractVersion}
            </span>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <div className="md:col-span-4 text-sm font-medium text-slate-200">
              Separate Endpoints
            </div>
            <div className="md:col-span-8 text-xs font-mono text-slate-300 space-y-1.5">
              <div>Health: GET {contract.endpoints.health}</div>
              <div>Semester 1: POST {contract.endpoints.semester1}</div>
              <div>Semester 2–8: POST {contract.endpoints.semester2to8}</div>
              <div>Sem 1 Batch: POST {contract.endpoints.semester1Batch}</div>
              <div>Sem 2–8 Batch: POST {contract.endpoints.semester2to8Batch}</div>
            </div>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <div className="md:col-span-4 text-sm font-medium text-slate-200">
              Semester 1 Payload
            </div>
            <div className="md:col-span-8 text-xs font-mono text-slate-300 leading-relaxed">
              {contract.semester1PayloadFields.join(', ')}
            </div>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <div className="md:col-span-4 text-sm font-medium text-slate-200">
              Semester 2–8 Payload
            </div>
            <div className="md:col-span-8 text-xs font-mono text-slate-300 leading-relaxed">
              {contract.semester2to8PayloadFields.join(', ')}
            </div>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <div className="md:col-span-4 text-sm font-medium text-slate-200">
              Required Response Fields
            </div>
            <div className="md:col-span-8 text-xs font-mono text-slate-300 leading-relaxed">
              {contract.responseFields.join(', ')}
            </div>
          </div>

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6">
            <div className="md:col-span-4 text-sm font-medium text-slate-200">
              Server Authentication
            </div>
            <div className="md:col-span-8 text-xs text-slate-300 space-y-1">
              <div>{contract.authentication.mechanism}</div>
              <div className="font-mono text-slate-400">
                Headers: {contract.authentication.headers.join(' · ')}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
