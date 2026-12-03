export type ProfitPieMode = 'omzet' | 'gross';

export interface ProfitPieSlice {
  key: 'labaBersih' | 'biayaOperasional' | 'hpp';
  name: string;
  value: number;
  percentage: number;
  color: string;
}

export interface DashboardProfitPieInput {
  periodRevenue: number;
  periodHpp: number;
  periodOperationalExpense: number;
}

export interface DashboardProfitPieSummary {
  mode: ProfitPieMode;
  hasAnyActivity: boolean;
  canRenderPie: boolean;
  isNetLoss: boolean;
  isGrossLoss: boolean;
  omzet: number;
  hpp: number;
  labaKotor: number;
  biayaOperasional: number;
  labaBersih: number;
  marginKotorPct: number;
  marginBersihPct: number;
  netShareOfGrossPct: number;
  centerLabel: string;
  centerValue: number;
  slices: ProfitPieSlice[];
  emptyReason?: string;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function pctOf(part: number, whole: number): number {
  if (!whole || whole <= 0) return 0;
  return round1((part / whole) * 100);
}

export function buildDashboardProfitPieData(
  input: DashboardProfitPieInput,
  mode: ProfitPieMode = 'omzet'
): DashboardProfitPieSummary {
  const omzet = Math.round(Number.isFinite(input.periodRevenue) ? input.periodRevenue : 0);
  const hpp = Math.round(Number.isFinite(input.periodHpp) ? input.periodHpp : 0);
  const biayaOperasional = Math.round(
    Number.isFinite(input.periodOperationalExpense) ? input.periodOperationalExpense : 0
  );

  const labaKotor = omzet - hpp;
  const labaBersih = labaKotor - biayaOperasional;
  const marginKotorPct = pctOf(labaKotor, omzet);
  const marginBersihPct = pctOf(labaBersih, omzet);
  const netShareOfGrossPct =
    labaKotor > 0 ? pctOf(Math.max(0, labaBersih), labaKotor) : 0;

  const hasAnyActivity = omzet > 0 || hpp > 0 || biayaOperasional > 0;
  const isNetLoss = labaBersih < 0;
  const isGrossLoss = labaKotor < 0;

  if (!hasAnyActivity) {
    return {
      mode,
      hasAnyActivity: false,
      canRenderPie: false,
      isNetLoss: false,
      isGrossLoss: false,
      omzet,
      hpp,
      labaKotor,
      biayaOperasional,
      labaBersih,
      marginKotorPct,
      marginBersihPct,
      netShareOfGrossPct,
      centerLabel: mode === 'gross' ? 'Laba Kotor' : 'Total Omzet',
      centerValue: 0,
      slices: [],
      emptyReason:
        'Belum ada data omzet, HPP, atau biaya operasional pada periode ini.',
    };
  }

  if (mode === 'gross') {
    if (labaKotor <= 0) {
      return {
        mode,
        hasAnyActivity: true,
        canRenderPie: false,
        isNetLoss,
        isGrossLoss,
        omzet,
        hpp,
        labaKotor,
        biayaOperasional,
        labaBersih,
        marginKotorPct,
        marginBersihPct,
        netShareOfGrossPct,
        centerLabel: 'Laba Kotor',
        centerValue: labaKotor,
        slices: [],
        emptyReason:
          'Laba Kotor belum bernilai positif pada periode ini sehingga belum dapat dipecah menjadi Laba Bersih dan Biaya Operasional.',
      };
    }

    if (labaBersih < 0) {
      return {
        mode,
        hasAnyActivity: true,
        canRenderPie: false,
        isNetLoss: true,
        isGrossLoss: false,
        omzet,
        hpp,
        labaKotor,
        biayaOperasional,
        labaBersih,
        marginKotorPct,
        marginBersihPct,
        netShareOfGrossPct: 0,
        centerLabel: 'Laba Kotor',
        centerValue: labaKotor,
        slices: [],
        emptyReason:
          'Biaya operasional melampaui Laba Kotor pada periode ini (Rugi Bersih). Gunakan tampilan Komposisi Omzet untuk melihat proporsi HPP dan Biaya Operasional.',
      };
    }

    const slices: ProfitPieSlice[] = [];
    if (labaBersih > 0) {
      slices.push({
        key: 'labaBersih',
        name: 'Laba Bersih',
        value: labaBersih,
        percentage: pctOf(labaBersih, labaKotor),
        color: '#16A34A',
      });
    }
    if (biayaOperasional > 0) {
      slices.push({
        key: 'biayaOperasional',
        name: 'Biaya Operasional',
        value: biayaOperasional,
        percentage: pctOf(biayaOperasional, labaKotor),
        color: '#FFB81C',
      });
    }

    return {
      mode,
      hasAnyActivity: true,
      canRenderPie: slices.length > 0,
      isNetLoss: false,
      isGrossLoss: false,
      omzet,
      hpp,
      labaKotor,
      biayaOperasional,
      labaBersih,
      marginKotorPct,
      marginBersihPct,
      netShareOfGrossPct,
      centerLabel: 'Laba Kotor',
      centerValue: labaKotor,
      slices,
    };
  }

  // mode === 'omzet'
  if (labaBersih >= 0) {
    const slices: ProfitPieSlice[] = [];
    if (labaBersih > 0) {
      slices.push({
        key: 'labaBersih',
        name: 'Laba Bersih',
        value: labaBersih,
        percentage: pctOf(labaBersih, omzet),
        color: '#16A34A',
      });
    }
    if (biayaOperasional > 0) {
      slices.push({
        key: 'biayaOperasional',
        name: 'Biaya Operasional',
        value: biayaOperasional,
        percentage: pctOf(biayaOperasional, omzet),
        color: '#FFB81C',
      });
    }
    if (hpp > 0) {
      slices.push({
        key: 'hpp',
        name: 'HPP (Bahan Baku)',
        value: hpp,
        percentage: pctOf(hpp, omzet),
        color: '#DD3010',
      });
    }

    return {
      mode,
      hasAnyActivity: true,
      canRenderPie: slices.length > 0,
      isNetLoss: false,
      isGrossLoss: false,
      omzet,
      hpp,
      labaKotor,
      biayaOperasional,
      labaBersih,
      marginKotorPct,
      marginBersihPct,
      netShareOfGrossPct,
      centerLabel: 'Total Omzet',
      centerValue: omzet,
      slices,
    };
  }

  // Net loss: render non-negative cost breakdown so SVG Pie never receives negative values
  const totalCost = Math.max(0, hpp) + Math.max(0, biayaOperasional);
  const slices: ProfitPieSlice[] = [];
  if (biayaOperasional > 0) {
    slices.push({
      key: 'biayaOperasional',
      name: 'Biaya Operasional',
      value: biayaOperasional,
      percentage: pctOf(biayaOperasional, totalCost),
      color: '#FFB81C',
    });
  }
  if (hpp > 0) {
    slices.push({
      key: 'hpp',
      name: 'HPP (Bahan Baku)',
      value: hpp,
      percentage: pctOf(hpp, totalCost),
      color: '#DD3010',
    });
  }

  return {
    mode,
    hasAnyActivity: true,
    canRenderPie: slices.length > 0,
    isNetLoss: true,
    isGrossLoss,
    omzet,
    hpp,
    labaKotor,
    biayaOperasional,
    labaBersih,
    marginKotorPct,
    marginBersihPct,
    netShareOfGrossPct,
    centerLabel: 'Total Beban',
    centerValue: totalCost,
    slices,
  };
}
