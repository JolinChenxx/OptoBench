// Domestic-vendor equivalents keyed by Thorlabs part number.
//
// LBTEK (麓邦) numbers below were each read from lbtek.com product tables or LBTEK PDF
// drawings (research runs 2026-12-04 and 2026-12-05). Where only a product *series* matches (e.g. a lens
// whose focal length was not looked up) the text says "系列 … 按 … 选" instead of
// inventing a part number. Daheng: no browsable catalogue found -> left empty ("同类").

export interface VendorEq {
  lbtek?: string
  daheng?: string
}

const TABLE: Record<string, VendorEq> = {
  // ---- posts Ø12.7 (OP: M4 stud top, M6 tap bottom, 303 stainless)
  'TR20/M': { lbtek: '无 20 mm 规格 (最短 OP-25)' },
  'TR25/M': { lbtek: 'OP-25' },
  'TR30/M': { lbtek: 'OP-30' },
  'TR40/M': { lbtek: 'OP-40' },
  'TR50/M': { lbtek: 'OP-50' },
  'TR75/M': { lbtek: 'OP-75' },
  'TR100/M': { lbtek: 'OP-100' },
  'TR150/M': { lbtek: 'OP-150' },
  // ---- post holders (A = bolts onto a PB base; B = integral Ø32 pedestal foot, +4.7 mm)
  'PH30/M': { lbtek: 'PH-30A' },
  'PH40/M': { lbtek: 'PH-40A' },
  'PH50/M': { lbtek: 'PH-50A' },
  'PH75/M': { lbtek: 'PH-75A' },
  'PH100/M': { lbtek: 'PH-100A' },
  // ---- bases / forks
  'BA1S/M': { lbtek: 'PB-1 (开口槽，螺丝距接杆 19–47 mm)' },
  'BA1/M': { lbtek: 'PB-2' },
  'BA2/M': { lbtek: 'PB-3' },
  'CF125C/M': { lbtek: 'PHC-32SC (带不脱螺丝；或 PHC-32S)' },
  // ---- Ø25 pillars (plain, M6 both ends)
  'RS25/M': { lbtek: 'OP1-25B6' },
  'RS38/M': { lbtek: 'OP1-38B6' },
  'RS50/M': { lbtek: 'OP1-50B6' },
  'RS75/M': { lbtek: 'OP1-75B6' },
  'RS100/M': { lbtek: 'OP1-100B6' },
  'RS150/M': { lbtek: 'OP1-150B4 (顶部 M4)' },
  'RS300/M': { lbtek: 'OP1-300B6' },
  // ---- mounts
  'KM05/M': { lbtek: 'AMM-05A (镜片厚 ≤3.8 mm)' },
  KM100: { lbtek: 'AMM-1B (顶丝夹持，装麓邦 6 mm 厚反射镜) / AMM-1A (镜片 ≤3.9 mm)' },
  KM200: { lbtek: 'AMM-2A (镜片厚 ≤5.2 mm)' },
  'LMR1/M': { lbtek: 'FLF1A' },
  'LMR2/M': { lbtek: 'FLF2A' },
  'RSP1/M': { lbtek: 'CMRM1' },
  'KM100PM/M': { lbtek: 'APM-1 (压块 CA-1 另购)' },
  'KM100PM/M + PM3/M': { lbtek: 'APM-1 + CA-1' },
  'PM3/M': { lbtek: 'CA-1 (APM-1 用压块，另购)' },
  'ID25/M': { lbtek: 'DPP25 (含 OP-75 接杆)' },
  'AP90/M': { lbtek: 'RAP-90B' },
  // ---- 30 mm cage
  'CP33/M': { lbtek: 'OPM-9BS (SM1 内螺纹)' },
  'CM1-DCH/M': { lbtek: 'CM-3C (圆片) / CM-3R (36×25 矩形片)' },
  'ER-series': { lbtek: 'MOP 系列 Ø6 (M3 螺纹，与 ER 的 4-40 不同)' },
  // ---- stages
  'PT1/M': { lbtek: 'LS90-25C1' },
  'PT1/M + AP90/M': { lbtek: 'LS90-25C1 + RAP-90B' },
  'PT3/M': { lbtek: 'LS90-25C3' },
  'LTS150/M': { lbtek: 'EM-LSS90-150C1 (控制器另购)' },
  'LTS300/M': { lbtek: 'EM-LSS90-300C1 (控制器另购)' },
  'L490/M': { lbtek: 'LJ1710 (行程 50 mm，小于 L490)' },
  // ---- vertical breadboard supports
  'VB01/M': { lbtek: 'VB-300-P2 (一对)' },
  'VB01B/M': { lbtek: 'VB-450-P2 (一对)' },
  // ---- optics: exact matches
  'LA1131-A': { lbtek: 'CX10610-A' },
  'LA1131-B': { lbtek: 'CX10610-B' },
  'LA1131-C': { lbtek: 'CX10610-C' },
  'AC254-100-A': { lbtek: 'AD408-A' },
  'AC508-100-A': { lbtek: 'AD508-A' },
  'NB1-K14': { lbtek: 'NPM10-1064-HP (厚 6 mm)' },
  'BB1-E02': { lbtek: 'BDM1-A (厚 6 mm)' },
  'BB1-E03': { lbtek: 'BDM1-B (厚 6 mm)' },
  'PF10-03-P01': { lbtek: 'PM10-AG (厚 6 mm)' },
  BS010: { lbtek: 'BS1155-A' },
  BS011: { lbtek: 'BS1155-B' },
  BS013: { lbtek: 'BS1455-A' },
  BS014: { lbtek: 'BS1455-B' },
  'PBS25-1064': { lbtek: 'PBS24-1064' },
  'WPH10M-1064': { lbtek: 'HWP25-1064A-M (SM1 套筒) / HWP20-1064B (石英)' },
  'WPH10M-514': { lbtek: 'HWP25-515A-M (SM1 套筒)' },
  DMLP550: { lbtek: 'DM10-550LP' },
  DMSP550: { lbtek: 'DM10-550SP' },
  'FBH515-10': { lbtek: 'MBP25-520-20 (中心 520 nm，覆盖 515)' },
  NE10A: { lbtek: 'MNDFA10-10 (带 SM1 座)' },
  'BSF10-B': { lbtek: 'WBS10-45-B' },
  // ---- beam handling / detection
  'BT610/M': { lbtek: 'LBT1 (≤50 W)' },
  'BC207VIS/M': { lbtek: 'BP6.5' },
  PM100D: { lbtek: 'LYNX (主机，配光电探头；热电堆探头需 PMTC 主机)' },

  // ---- round 2 (2026-12-05)
  // NOTE: LBTEK "-C" AR is 1100–1650 nm and does NOT cover 1064 nm (Thorlabs -C is 1050–1700 nm).
  'LA1509-A': { lbtek: 'CX10613-A' },
  'LA1509-C': { lbtek: 'CX10613-C (麓邦 C 膜 1100–1650 nm 不含 1064 → 1064 nm 选同焦距 B 膜)' },
  'LA1433-C': { lbtek: 'CX10615-C (麓邦 C 膜不含 1064 → 1064 nm 选 B 膜)' },
  'LC1715-C': { lbtek: 'CC10610-C (麓邦 C 膜不含 1064 → 1064 nm 选 B 膜)' },
  'AC254-200-A': { lbtek: 'AD418-A' },
  'AC508-200-A': { lbtek: 'AD518-A' },
  DMLP650: { lbtek: 'DM10-650LP' },
  DMSP1000: { lbtek: 'DM10-1000SP' },
  FESH0750: { lbtek: 'MEFH10-750SP (带安装环)' },
  NE20A: { lbtek: 'MNDFA10-20 (带 SM1 座)' },
  'PF05-03-P01': { lbtek: 'PM05T-AG (厚 6 mm)' },
  'PF20-03-P01': { lbtek: 'PM20-AG (厚 12.7 mm)' },
  PBS251: { lbtek: 'PBS641 (420–680 nm)' },
  PBS253: { lbtek: 'PBS643 (900–1300 nm)' },
  'WPH10M-1030': { lbtek: 'HWP20-1030B (石英空气隙，无 SM1 外螺纹)' },
  'BSW series': { lbtek: 'BS2155-A / -B / -C (按波段选)' },
  'B4C/M': { lbtek: 'CCRM-1B + CM-3B1A (近似：同轴立方旋转台)' },
  'CM1-BS013 类空座 C4W': { lbtek: 'CM-3 (含压块) / CM-3T (空立方)' },
  'GBE02-A': { lbtek: 'FBE-2X-A' },
  'GBE02-C': { lbtek: 'BEF02-C (大口径，长 158 mm)' },
  'HRR203-P01': { lbtek: 'HR218-AG (SM1 后螺纹)' },
  'KM200 类': { lbtek: 'FLF1AM (SM1 固定架，装 HR218-AG)' },
  'DG10-1500': { lbtek: 'DW110-1500' },
  'MY5X-822': { lbtek: 'MPLNAPO5XVIR (三丰原厂)' },
  'MY20X-824': { lbtek: 'MPLNAPO20XVIR (三丰原厂)' },
  M1W26S: { lbtek: 'SM1-M26A' },
  SM1L10: { lbtek: 'SM1-25A (长 25 mm)' },
  SM1SMA: { lbtek: 'SM1E-SMA' },
  'SM1SMA + 透镜': { lbtek: 'SM1E-SMA + 透镜' },
  'PAF2-A / SM1SMA + 透镜': { lbtek: 'AFP5-F7AP-A (五轴光纤耦合器)' },
  'F220SMA 系列': { lbtek: 'AFC635-2.1-SMA / AFC1064-2.4-SMA (按波长选)' },
  'F220SMA 系列 (按波长选膜)': { lbtek: 'AFC635-2.1-SMA / AFC1064-2.4-SMA (按波长选)' },
  'M25 系列 (Ø200 µm, 0.22 NA)': { lbtek: 'MMC200L-0.22-SMA-2 (2 m)' },
  M28L02: { lbtek: 'MMC400L-0.37-SMA-2 (NA 0.37)' },
  MWWHLP1: { lbtek: 'LBHLED-4000K (控制器 LBLED-CT7V)' },
  DET10A2: { lbtek: 'DETS10-350M' },
  S425C: { lbtek: 'PMTC30-60W (需 PMTC 主机；LYNX 无热电堆探头)' },
  CPS635R: { lbtek: 'LM15-635 (约 5 mW，椭圆光斑)' },
  CS165MU: { lbtek: 'HS200RM-U (2 MP，近似)' },
  CS505MU: { lbtek: 'a2A2448-75umBAS (Basler 5 MP)' },
  'RS99/M': { lbtek: 'OBS-305 (镜片另购)' },
  'C1511/M 类': { lbtek: 'OP1.5AP' },
  'C1513/M 或 VC1/M': { lbtek: 'HM-V25' },
  'P-series + PB2/M': { lbtek: 'OP1.5 系列 Ø38 + PRB-2' },
  // ---- round 3 (2026-12-05): flip mounts and other mounts
  'TRF90/M': { lbtek: 'TMF-90 (侧翻，SM1)' },
  // ---- 532 nm probe (2026-12-14)
  'FLH532-10': { lbtek: 'MBF10-532-10 (532±2, FWHM 10)' },
  '谐波分离镜 R532/T1064 (同类)': { lbtek: 'HDM10-C2 (45°：R>99% @532，T>95% @1064)' },
  'WPH10M-532': { lbtek: 'HWP20-532B' },
  'FM90/M': { lbtek: 'TM90 / TS-01A (翻转底座，镜架另配)' },
  'MFF101/M': { lbtek: 'EM-TMF1 (控制器集成)' },
  'MFF102/M': { lbtek: 'EM-TMF2 (控制器集成)' },
  'LM1XY/M': { lbtek: 'TXY1-N' },
  KM100CP: { lbtek: 'AMM-1B + FCP1' },
  'GMB1/M': { lbtek: 'UAMM-2A (2"，附 1" 转接)' },
  KM100D: { lbtek: 'AMM-1DL / AMM-1DR (左 / 右手)' },
  'POLARIS-K1': { lbtek: 'MT-AM1F1 (低形变不锈钢)' },
  SM1Z: { lbtek: 'MFT' },
  'KC1-T/M': { lbtek: 'AMC-1A' },
  KC1: { lbtek: 'AMC-1B' },
  'RS-series /M': { lbtek: 'OP1 系列 Ø25 (按长度选，25–300 mm)' },
  'P-series (P14/M 等) + PB2/M': { lbtek: 'OP1.5 系列 Ø38 + PRB-2' },
}

/** Series-level equivalents where the exact LBTEK number depends on a value we did not look up. */
const RULES: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^LA1\d{3}-C$/, () => 'CX1 系列 (按焦距选；1064 nm 选 B 膜，麓邦 C 膜不含 1064)'],
  [/^LA1\d{3}-([AB])$/, (m) => `CX1 系列 -${m[1]} 膜 (按焦距选)`],
  [/^LA4\d{3}-([ABC])$/, (m) => `CX2 系列 石英 -${m[1]} 膜 (按焦距选)`],
  [/^AC254-\d+-A$/, () => 'AD 系列 Ø25.4 (按焦距选)'],
  [/^AC508-\d+-A$/, () => 'AD 系列 Ø50.8 (按焦距选)'],
  [/^PF05-03-P01$/, () => 'PM-AG 系列 Ø12.7'],
  [/^PF20-03-P01$/, () => 'PM-AG 系列 Ø50.8'],
  [/^DMLP\d+$/, () => 'DM-LP 系列 (按截止波长选)'],
  [/^DMSP\d+$/, () => 'DM-SP 系列 (按截止波长选)'],
  [/^NE\d0A$/, () => 'MNDFA 系列 (按 OD 选，带 SM1 座)'],
  [/^BSF10-A$/, () => 'WBS 系列 Ø25.4 (按膜层选)'],
  [/^BSF10-C$/, () => 'WBS10-45-B (麓邦 B 膜 700–1100 nm，覆盖 1064)'],
]

/** LBTEK MBB aluminium breadboards (12.7 mm, M6 / 25 mm) that exist, as "short×long" in cm. */
const MBB = ['1015', '1030', '1515', '1530', '1545', '1560', '2020', '3030', '3045', '3060', '3090', '4560', '6060', '6090', '60120']
/** LBTEK OP honeycomb breadboards (50 mm, stainless top, M6 / 25 mm), sizes in dm. */
const HONEY = ['0303', '0306', '0309', '0606', '0609', '0612', '0909', '0912', '0915', '1212']
export function honeyFor(a: number, b: number): string | undefined {
  const [s, l] = [Math.min(a, b), Math.max(a, b)].map((v) => String(v / 100).padStart(2, '0'))
  return Number.isInteger(a / 100) && Number.isInteger(b / 100) && HONEY.includes(s + l) ? `OP${s}${l}` : undefined
}

export function mbbFor(a: number, b: number): string | undefined {
  const [s, l] = [Math.min(a, b), Math.max(a, b)].map((v) => String(v / 10))
  const k = s + l
  return MBB.includes(k) ? `MBB-${k}` : undefined
}

export function vendorFor(thorlabsPn: string): VendorEq | undefined {
  if (TABLE[thorlabsPn]) return TABLE[thorlabsPn]
  // MB3015/M style breadboards
  const mb = thorlabsPn.match(/^MB(\d{2,3})(\d{2,3})\/M$/)
  if (mb) {
    const p = mbbFor(+mb[1] * 10, +mb[2] * 10)
    if (p) return { lbtek: p }
  }
  for (const [re, f] of RULES) {
    const m = thorlabsPn.match(re)
    if (m) return { lbtek: f(m) }
  }
  return undefined
}

export function registerVendors(rows: Record<string, VendorEq>) {
  Object.assign(TABLE, rows)
}
