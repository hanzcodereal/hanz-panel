import type { HostInfo } from './types';

export interface ResourceOption {
  value: number;
  label: string;
}

// Batas dibuat kecil supaya muat di hosting murah seperti Railway.
export const MIN_MEMORY_MB = 64;
export const MAX_SERVER_MEMORY_MB = 5120;
export const DEFAULT_MEMORY_MB = 512;
export const MIN_CPU_PERCENT = 10;
export const MIN_PREFERRED_CPU_PERCENT = 50;

// Ukuran maksimal satu file upload. Dikirim sebagai base64 lewat JSON,
// jadi jangan dinaikkan jauh tanpa memikirkan RAM host.
export const MAX_UPLOAD_MB = 50;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export const MEMORY_PRESETS_MB = [
  64, 128, 256, 384, 512, 768, 1024, 1536, 2048, 3072, 4096, 5120,
];

export const CPU_PRESETS_PERCENT = [
  10, 15, 25, 50, 75, 100,
];

export function formatMemoryLabel(mb: number): string {
  if (mb >= 1024 && mb % 1024 === 0) {
    return `${mb} MB (${mb / 1024} GB)`;
  }
  if (mb >= 1024) {
    return `${mb} MB (${Number((mb / 1024).toFixed(1))} GB)`;
  }
  return `${mb} MB`;
}

export function formatCpuLabel(percent: number): string {
  const cores = percent / 100;
  const coreStr = String(Number(cores.toFixed(2)));
  return `${percent}% (${coreStr} ${cores === 1 ? 'Core' : 'Cores'})`;
}

export function getHostMaxMemoryMb(
  host?: Pick<HostInfo, 'totalMemoryMb'> | null
): number {
  if (!host || !host.totalMemoryMb || host.totalMemoryMb <= 0) {
    return 512;
  }
  return Math.max(MIN_MEMORY_MB, Math.round(host.totalMemoryMb));
}

export function getHostMaxCpuPercent(
  host?: Pick<HostInfo, 'cpuCores'> | null
): number {
  if (!host || !host.cpuCores || host.cpuCores <= 0) {
    return 100;
  }
  return Math.max(100, Math.round(host.cpuCores * 100));
}

export function getPerServerMaxMemoryMb(
  host?: Pick<HostInfo, 'totalMemoryMb'> | null
): number {
  const totalMemoryMb = getHostMaxMemoryMb(host);
  // Satu server boleh memakai seluruh RAM host (sudah memperhitungkan batas container Railway).
  const cap = Math.floor(totalMemoryMb / 64) * 64;
  return Math.max(MIN_MEMORY_MB, Math.min(MAX_SERVER_MEMORY_MB, cap));
}

export function getPerServerMaxCpuPercent(
  host?: Pick<HostInfo, 'cpuCores'> | null
): number {
  const totalCpu = getHostMaxCpuPercent(host);
  const fairShare = Math.floor((totalCpu * 0.5) / 25) * 25;
  return Math.max(MIN_PREFERRED_CPU_PERCENT, Math.min(100, fairShare));
}

export function getEffectiveMinMemoryMb(_effectiveMaxMem?: number): number {
  return MIN_MEMORY_MB;
}

export function getEffectiveMinCpuPercent(_effectiveMaxCpu?: number): number {
  return MIN_CPU_PERCENT;
}

export function getAvailableMemoryMb(
  host?: Pick<HostInfo, 'totalMemoryMb' | 'availableMemoryMb'> | null,
  currentServerMemoryMb = 0
): number {
  if (!host) {
    return Math.max(DEFAULT_MEMORY_MB, currentServerMemoryMb);
  }
  const maxTotal = getHostMaxMemoryMb(host);
  const available = Math.max(0, Math.round(host.availableMemoryMb)) + currentServerMemoryMb;
  return Math.min(maxTotal, available);
}

export function getAvailableCpuPercent(
  host?: Pick<HostInfo, 'cpuCores' | 'availableCpuPercent'> | null,
  currentServerCpuPercent = 0
): number {
  if (!host) {
    return Math.max(100, currentServerCpuPercent);
  }
  const maxTotal = getHostMaxCpuPercent(host);
  const available = Math.max(0, Math.round(host.availableCpuPercent)) + currentServerCpuPercent;
  return Math.min(maxTotal, available);
}

export function getHostMemoryOptions(
  host?: Pick<HostInfo, 'totalMemoryMb' | 'availableMemoryMb'> | null,
  currentServerMemoryMb = 0
): ResourceOption[] {
  const maxAvail = getAvailableMemoryMb(host, currentServerMemoryMb);
  const perServerCap = getPerServerMaxMemoryMb(host);
  const effectiveMax = Math.min(maxAvail, perServerCap);
  const values = new Set<number>();

  for (const preset of MEMORY_PRESETS_MB) {
    if (preset <= effectiveMax) {
      values.add(preset);
    }
  }

  if (currentServerMemoryMb >= MIN_MEMORY_MB) {
    values.add(currentServerMemoryMb);
  }

  return Array.from(values)
    .sort((a, b) => a - b)
    .map((val) => ({
      value: val,
      label: formatMemoryLabel(val),
    }));
}

export function getHostCpuOptions(
  host?: Pick<HostInfo, 'cpuCores' | 'availableCpuPercent'> | null,
  currentServerCpuPercent = 0
): ResourceOption[] {
  const maxAvail = getAvailableCpuPercent(host, currentServerCpuPercent);
  const perServerCap = getPerServerMaxCpuPercent(host);
  const effectiveMax = Math.min(maxAvail, perServerCap);
  const values = new Set<number>();

  for (const preset of CPU_PRESETS_PERCENT) {
    if (preset <= effectiveMax) {
      values.add(preset);
    }
  }

  if (currentServerCpuPercent >= MIN_CPU_PERCENT) {
    values.add(currentServerCpuPercent);
  }

  return Array.from(values)
    .sort((a, b) => a - b)
    .map((val) => ({
      value: val,
      label: formatCpuLabel(val),
    }));
}

export function getDefaultMemoryMb(
  host?: Pick<HostInfo, 'totalMemoryMb' | 'availableMemoryMb'> | null
): number {
  const options = getHostMemoryOptions(host, 0);
  const preferred = options.find((o) => o.value >= DEFAULT_MEMORY_MB);
  return preferred?.value ?? options[options.length - 1]?.value ?? MIN_MEMORY_MB;
}

export function getDefaultCpuPercent(
  host?: Pick<HostInfo, 'cpuCores' | 'availableCpuPercent'> | null
): number {
  const options = getHostCpuOptions(host, 0);
  return options[0]?.value ?? MIN_CPU_PERCENT;
}
