import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
  type ChartOptions,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import type {
  CohortSummary,
  OverallSectionReport,
  SemesterStats,
} from '../../lib/analyticsHelpers';

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend
);

const TICK_COLOR = '#94A3B8';
const GRID_COLOR = 'rgba(148, 163, 184, 0.12)';

export function RiskDistributionChart({ summary }: { summary: CohortSummary }) {
  if (summary.totalStudents === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-400">
        No saved predictions yet to plot risk distribution.
      </div>
    );
  }

  const data = {
    labels: ['At Risk', 'Not At Risk'],
    datasets: [
      {
        data: [summary.atRiskCount, summary.notAtRiskCount],
        backgroundColor: ['rgba(244, 63, 94, 0.85)', 'rgba(16, 185, 129, 0.85)'],
        borderColor: ['#0F172A', '#0F172A'],
        borderWidth: 2,
      },
    ],
  };

  const options: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '64%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          color: '#CBD5E1',
          padding: 16,
          usePointStyle: true,
          font: { family: 'DM Sans, sans-serif', size: 12 },
        },
      },
    },
  };

  return (
    <div className="h-64">
      <Doughnut data={data} options={options} />
    </div>
  );
}

export function PerformanceDistributionChart({
  summary,
}: {
  summary: CohortSummary;
}) {
  if (summary.totalStudents === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-400">
        No saved predictions yet to plot performance tiers.
      </div>
    );
  }

  const data = {
    labels: ['Excellent', 'Good', 'Average', 'Poor'],
    datasets: [
      {
        label: 'Students',
        data: [
          summary.performanceCounts.Excellent,
          summary.performanceCounts.Good,
          summary.performanceCounts.Average,
          summary.performanceCounts.Poor,
        ],
        backgroundColor: [
          'rgba(59, 130, 246, 0.85)',
          'rgba(139, 92, 246, 0.85)',
          'rgba(245, 158, 11, 0.85)',
          'rgba(244, 63, 94, 0.85)',
        ],
        borderRadius: 6,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
    },
    scales: {
      x: {
        ticks: { color: TICK_COLOR, font: { family: 'DM Sans, sans-serif' } },
        grid: { display: false },
      },
      y: {
        beginAtZero: true,
        ticks: {
          stepSize: 1,
          precision: 0,
          color: TICK_COLOR,
          font: { family: 'JetBrains Mono, monospace' },
        },
        grid: { color: GRID_COLOR },
      },
    },
  };

  return (
    <div className="h-64">
      <Bar data={data} options={options} />
    </div>
  );
}

export function SemesterWiseAnalysisChart({
  semesters,
}: {
  semesters: SemesterStats[];
}) {
  const hasAny = semesters.some((s) => s.total > 0);
  if (!hasAny) {
    return (
      <div className="h-72 flex items-center justify-center text-sm text-slate-400">
        No saved predictions yet to plot semester-wise breakdown.
      </div>
    );
  }

  const data = {
    labels: semesters.map((s) => `Sem ${s.semester}`),
    datasets: [
      {
        label: 'Not At Risk',
        data: semesters.map((s) => s.notAtRisk),
        backgroundColor: 'rgba(59, 130, 246, 0.85)',
        borderRadius: 4,
      },
      {
        label: 'At Risk',
        data: semesters.map((s) => s.atRisk),
        backgroundColor: 'rgba(244, 63, 94, 0.85)',
        borderRadius: 4,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: {
          color: '#CBD5E1',
          usePointStyle: true,
          font: { family: 'DM Sans, sans-serif', size: 12 },
        },
      },
    },
    scales: {
      x: {
        stacked: true,
        ticks: { color: TICK_COLOR, font: { family: 'DM Sans, sans-serif' } },
        grid: { display: false },
      },
      y: {
        stacked: true,
        beginAtZero: true,
        ticks: {
          stepSize: 1,
          precision: 0,
          color: TICK_COLOR,
          font: { family: 'JetBrains Mono, monospace' },
        },
        grid: { color: GRID_COLOR },
      },
    },
  };

  return (
    <div className="h-72">
      <Bar data={data} options={options} />
    </div>
  );
}

export function SectionPerformanceComparisonChart({
  report,
}: {
  report: OverallSectionReport;
}) {
  if (report.totalStudents === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-400">
        No CSE section records yet to compare Sections A, B, and C.
      </div>
    );
  }

  const data = {
    labels: report.sections.map((s) => `Section ${s.section}`),
    datasets: [
      {
        label: 'Mean Score',
        data: report.sections.map((s) => s.avgAcademicScore ?? 0),
        backgroundColor: 'rgba(59, 130, 246, 0.85)',
        borderRadius: 6,
      },
      {
        label: 'Best Score',
        data: report.sections.map((s) => s.bestPerformer?.academicScore ?? 0),
        backgroundColor: 'rgba(16, 185, 129, 0.85)',
        borderRadius: 6,
      },
      {
        label: 'Worst Score',
        data: report.sections.map((s) => s.worstPerformer?.academicScore ?? 0),
        backgroundColor: 'rgba(244, 63, 94, 0.85)',
        borderRadius: 6,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: {
          color: '#CBD5E1',
          usePointStyle: true,
          font: { family: 'DM Sans, sans-serif', size: 12 },
        },
      },
    },
    scales: {
      x: {
        ticks: { color: TICK_COLOR, font: { family: 'DM Sans, sans-serif' } },
        grid: { display: false },
      },
      y: {
        beginAtZero: true,
        max: 100,
        ticks: {
          color: TICK_COLOR,
          font: { family: 'JetBrains Mono, monospace' },
        },
        grid: { color: GRID_COLOR },
      },
    },
  };

  return (
    <div className="h-64">
      <Bar data={data} options={options} />
    </div>
  );
}

const CATEGORY_COLORS: Record<string, string> = {
  Excellent: 'rgba(16, 185, 129, 0.85)',
  Good: 'rgba(59, 130, 246, 0.85)',
  Average: 'rgba(245, 158, 11, 0.85)',
  Poor: 'rgba(244, 63, 94, 0.85)',
};

export function OverallStudentPerformanceChart({
  report,
}: {
  report: OverallSectionReport;
}) {
  if (report.students.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-400">
        No student evaluations yet to plot overall performance prediction.
      </div>
    );
  }

  const displayedStudents = report.students.slice(0, 40);
  const data = {
    labels: displayedStudents.map(
      (s) => `${s.studentName} (${s.section})`
    ),
    datasets: [
      {
        label: 'Predicted Academic Score',
        data: displayedStudents.map((s) => s.academicScore),
        backgroundColor: displayedStudents.map(
          (s) => CATEGORY_COLORS[s.performanceCategory] ?? 'rgba(59, 130, 246, 0.85)'
        ),
        borderRadius: 5,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          afterLabel: (ctx) => {
            const student = displayedStudents[ctx.dataIndex];
            if (!student) return '';
            return `ID: ${student.studentId} · Sec ${student.section} · ${student.performanceCategory} (${student.academicRisk})`;
          },
        },
      },
    },
    scales: {
      x: {
        ticks: {
          color: TICK_COLOR,
          maxRotation: 45,
          minRotation: 25,
          font: { family: 'DM Sans, sans-serif', size: 11 },
        },
        grid: { display: false },
      },
      y: {
        beginAtZero: true,
        max: 100,
        ticks: {
          color: TICK_COLOR,
          font: { family: 'JetBrains Mono, monospace' },
        },
        grid: { color: GRID_COLOR },
      },
    },
  };

  return (
    <div className="h-64">
      <Bar data={data} options={options} />
    </div>
  );
}
